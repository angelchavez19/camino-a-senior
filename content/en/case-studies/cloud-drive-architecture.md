---
title: "CloudDrive Architecture: Designing a Google Drive Clone on AWS, Go, and Next.js"
description: "CloudDrive engineering case study: direct-to-S3 presigned and multipart uploads, DynamoDB Single-Table with TTL, anti pre-hijacking Cognito auth, and Redis-free SQS + DLQ pipelines."
date: 2026-12-30
locale: en
category: case-studies
subcategory: cloud-architecture
order: 1
difficulty: advanced
tags: [aws, go, nextjs, dynamodb, s3, sqs, cognito, cdk, architecture, case-study]
image: /images/case-studies/cloud-drive-architecture.svg
---

Building a "Google Drive clone" is straightforward if you proxy `multipart/form-data` uploads through your API and store file paths in PostgreSQL. The real engineering begins when you design it for production constraints: **multi-gigabyte uploads without blowing up API memory**, tamper-proof storage quotas, hybrid authentication protected against account pre-hijacking, asynchronous thumbnails without paying for an idle Redis cluster, native file versioning, and reproducible CI E2E tests.

**CloudDrive** ([GitHub repository](https://github.com/angelchavez19/cloud-drive)) is the project I built to put those decisions into practice on **AWS CDK**, a near-zero-dependency **Go** backend, and a **Next.js 16 + React 19** frontend. This case study walks through the core decisions documented across its 9 Architecture Decision Records (ADRs), the trade-offs behind them, and what I would improve next.

::content-image{alt="CloudDrive event-driven AWS architecture: direct S3 uploads, DynamoDB Single-Table with TTL, Cognito PKCE auth, and SQS + DLQ async pipelines" src="/images/case-studies/cloud-drive-architecture.svg"}
::

---

## 1. Direct-to-S3 Uploads: Keeping Raw Bytes Off the API Server

The classic bottleneck in cloud storage apps is proxying file uploads through the backend (`Browser → API → S3`). Twenty concurrent 500 MB uploads will saturate server RAM, network throughput, and open connections just shuffling bytes around.

In CloudDrive, the Go API **only handles metadata and SigV4 signing**:

- **Files `< 20 MB`:** the browser requests a 5-minute presigned `PUT` URL and uploads straight to a private **Amazon S3** bucket (`BLOCK_ALL`, `S3_MANAGED` encryption, `enforceSSL: true`), isolated under `users/<userSub>/<itemId>/<sanitizedFilename>`.
- **Large files (up to `2 GB`):** the client switches to **S3 Multipart Upload** (`8 MB` parts, up to 3 concurrent parts, per-part retries, and `AbortMultipartUpload` cancellation). An S3 lifecycle rule automatically aborts incomplete multipart uploads after 24 hours so orphaned parts never accumulate storage costs.

### Never Trust Client-Reported File Sizes

On upload completion, a malicious client could claim it uploaded `1 KB` while actually pushing `1.5 GB` to bypass quota limits. Before activating any file or updating storage usage, the backend executes an **authoritative S3 `HeadObject` call** to verify the real stored byte size.

One subtle concurrency edge case surfaced during testing: because `S3 ObjectCreated` triggers thumbnail generation asynchronously, the thumbnail worker can finish *before* the browser hits the upload-confirmation endpoint. To prevent race conditions, `ActivateUpload` performs a targeted atomic `UpdateItem` on `status`, `size`, and index keys without clobbering `thumbnailKey` or `thumbnailStatus`.

---

## 2. DynamoDB Single-Table + TTL: Metadata, Grants, and Stateless Auth Without Redis

It is tempting to add a new managed service for every concern (PostgreSQL for metadata, Redis for rate limits, another store for grants). To keep the data layer at **`$0` idle cost** and minimize operational surface area, CloudDrive stores everything in a single On-Demand **Amazon DynamoDB** table (`cloud-drive-items`) with **`timeToLiveAttribute: "ttl"`** and two GSIs (`GSI1` and `GSI2`):

| Entity | `PK` | `SK` | Index / Primary Access Pattern |
| --- | --- | --- | --- |
| **Files & folders** | `USER#<sub>` | `ITEM#<itemId>` | `GSI1` (`USER#<sub>#PARENT#<parentId>`) sorts folders before files (`0_FOLDER` / `1_FILE`); `GSI2` powers recent items and trash. |
| **Collaborator grants** | `GRANT#<ownerSub>#<itemId>` | `EMAIL#<recipient>` | `GSI1PK = SHARED_WITH#<recipient>` lists all items shared with a user. |
| **OAuth step-up tokens** | `PWSETUP#<sha256(token)>` | `META` | 5-minute `ttl`; strict single-use consumption via conditional `DeleteItem`. |
| **Distributed rate limiter** | `RATELIMIT#<action>:<ip>` | `W#<windowBucket>` | Atomic conditional `UpdateItem` (`ADD #count :one`) with automatic `ttl` cleanup. |

### Horizontal Scaling Without ElastiCache

Early on, OAuth password-setup tokens and authentication rate limits lived in Go process memory. That breaks as soon as you run two replicas behind a load balancer: the OAuth callback might land on Instance A while `POST /auth/password/setup` hits Instance B.

Moving both into the same DynamoDB table with `ttl` made every backend replica **100% stateless**:

- **Step-up tokens:** raw tokens are hashed with **SHA-256** before storage so read access to DynamoDB cannot hijack active tokens. Consumption uses a conditional `DeleteItem` (`attribute_exists(PK) AND expiresAt >= :now AND #sub = :sub AND email = :email`), enforcing strict single-use semantics even under concurrent requests across replicas.
- **Rate limiter:** uses a fixed-window atomic conditional `UpdateItem` (`attribute_not_exists(#count) OR #count < :limit`) and gracefully falls back to a local in-memory limiter if DynamoDB is transiently unreachable (*fail-safe*).

---

## 3. Hybrid Authentication Without Account Pre-Hijacking

Supporting both **Google OAuth2** (`Authorization Code + PKCE S256`) and **email/password** on **Amazon Cognito** introduces a well-known attack class: an attacker registers an unconfirmed native account with a victim's email before they sign in via Google, or attempts to attach a password to an existing OAuth account.

CloudDrive blocks both vectors explicitly:

1. **Controlled `PreSignUp` Lambda linking:** when a user signs in via Google (`email_verified = true`), a `PreSignUp` Lambda checks for an existing confirmed native account to link via `AdminLinkProviderForUser` and **deletes any `UNCONFIRMED` native squatter account** before allowing sign-in.
2. **OAuth-first password setup:** if an email already exists via OAuth and someone submits a password through regular signup, the backend **discards the password immediately** and requires a fresh OAuth login to mint a single-use, 5-minute step-up token bound to `(sub, email)` before `POST /auth/password/setup` is accepted.

Sessions use **`HttpOnly`** cookies verified against **JWKS**, and Next.js 16 `proxy.ts` inspects `cd_id_token` expiry on SSR requests, refreshes tokens server-to-server via `/auth/refresh`, and forwards rotated cookies to both Server Components and the browser (eliminating unexpected 1-hour reload logouts).

---

## 4. Redis-Free Async Pipelines (`S3 → SQS + DLQ → Go Worker`)

In Grid View, rendering 30 raw smartphone photos (`4000×3000` px, 5–10 MB each) forces the browser to download hundreds of megabytes and decode ~360 megapixels into RAM/GPU. Resized `400×400` JPEG thumbnails (~15 KB) are 100×–500× smaller.

I evaluated four asynchronous architectures for thumbnail generation:

| Criterion | Redis + Worker | Direct S3 → Lambda | S3 → SQS (+ DLQ) → Go *(Chosen)* | On-Demand (CloudFront) |
| --- | --- | --- | --- | --- |
| **Idle AWS cost** | ~$15–$50/mo | `$0` | **`$0`** | `$0` |
| **Burst handling (100+ uploads)** | Good | Throttling spikes | **Excellent** (SQS buffering + controlled concurrency) | Cold latency on first view |
| **Failure isolation** | Library retries | Limited async visibility | **Visibility Timeout + DLQ + Alarm** | Errors hit user requests |
| **LocalStack parity** | Extra Redis container | Flaky (DinD) | **Full** (native `S3 → SQS` + Go poller) | Not cleanly supported |

### Three Production Safeguards in the Pipeline

1. **Zero infinite recursion:** S3 event notifications filter strictly on the `users/` prefix, while generated thumbnails are written under `thumbnails/<userSub>/<itemId>.jpg`. Writing a thumbnail can never re-trigger the pipeline.
2. **3-layer file detection (never trust extensions or client MIME alone):**
   - *Layer 1 (pre-download gate):* normalized MIME/extension allowlist skips `.zip`, `.mp4`, and `.exe` before spending an S3 `GetObject` call.
   - *Layer 2 (magic-byte & container sniffing):* after downloading (capped at `25 MB` via `io.LimitReader`), actual bytes are verified (`FF D8 FF`, `89 50 4E 47`, `%PDF-`, or `PK 03 04` plus required OOXML entries like `word/document.xml` so generic ZIPs cannot masquerade as `.docx`).
   - *Layer 3 (decompression-bomb guard):* `image.DecodeConfig` checks dimensions before pixel decoding and rejects anything above `40 megapixels` or `10000×10000` px.
3. **No N+1 thumbnail fetches:** `GET /api/items` embeds a 15-minute presigned `thumbnailUrl` directly on every `READY` item so Grid View renders thumbnails in parallel immediately.

The exact same **`SQS + DLQ + CloudWatch Alarm`** pattern powers optional share invitation emails: the collaborator grant is committed to DynamoDB first, the notification is enqueued asynchronously (`< 30 ms` API latency), and the Go email worker delivers via **Amazon SES v2** (using the native IAM Task Role) or SMTP via `wneessen/go-mail`, automatically falling back to a bounded in-memory worker pool with graceful shutdown in local dev.

---

## 5. Subtree Folder Sharing, Native S3 Versioning, and Pure-Go SigV4

Three additional design choices round out the architecture:

- **Inherited folder permissions without row duplication:** instead of cloning grant rows for every child file when sharing a folder, `resolveSharedAccess` walks up the parent chain (capped at 64 levels with cycle detection), selects the highest role (`editor > viewer`), immediately revokes subtree access if any ancestor is trashed, and returns **scoped breadcrumbs** rooted at the shared folder so outer folder names never leak.
- **Password-protected public shares:** passwords are hashed with **PBKDF2-HMAC-SHA256** (120,000 iterations, random 16-byte salt, constant-time verification) and submitted via `POST` JSON bodies so secrets never appear in URLs or access logs.
- **Native S3 versioning:** `CloudDriveFilesBucket` enables `versioned: true` (retaining up to 10 noncurrent versions for 90 days). Restoring an older version uses non-destructive `CopyObjectVersion`, while permanent delete / empty trash purges all versions and delete markers via `DeleteAllObjectVersions`.
- **Pure-Go SigV4 AWS clients (`backend/internal/awsclient`):** Cognito, DynamoDB, S3, SQS, and SES v2 calls are signed directly over Go's `net/http` and `crypto/hmac`, with a `DefaultCredentialsProvider` supporting LocalStack static keys, ECS container credentials, and EC2 IMDSv2 with thread-safe caching and pre-expiry refresh. The result is a `go.mod` with **a single direct dependency** (`github.com/wneessen/go-mail` for reliable SMTP TLS/STARTTLS and MIME framing).

---

## 6. IaC Guardrails, LocalStack CI, and Honest Trade-Offs (What to Improve Next)

The entire AWS stack lives in **AWS CDK** (`aws/cloud-drive/lib/cloud-drive-stack.ts`) with production guardrails: `RETAIN_DATA=true` to switch S3/DynamoDB/Cognito to `RETAIN` with Point-in-Time Recovery, DNS-validated ACM certificates, CloudWatch alarms (thumbnail & email DLQ depth, `PreSignUp` errors, DynamoDB throttles, ALB 5xx) wired to a TLS-enforced **SNS topic**, and a `pnpm cdk:preflight` verification script before deploys.

On every push, **GitHub Actions** runs:
1. `go vet`, `go test -race`, and backend build.
2. Biome lint, TypeScript checks, CDK Jest tests, and Next.js production build.
3. An **`e2e-localstack`** job spinning up `localstack/localstack:3.8` (`s3,dynamodb,sqs`), running an 11-suite live AWS API E2E suite plus real **Chromium Playwright E2E** tests covering signup, SSR session reload, direct S3 upload, version upload/restore, folder sharing, and password-protected links.

::callout{color="warning" icon="i-lucide-wrench"}
**Honest critique — what I would improve in v2:** no architecture is free of trade-offs, and calling out rough edges is part of senior engineering judgment:
1. **Fixed compute cost on ECS Fargate:** the data and event layers cost `$0` at idle, but enabling `deployBackend=true` + `deployFrontend=true` provisions 1 NAT Gateway, 2 ALBs, and 4 Fargate tasks (~$90–$100/mo fixed). For a low-cost public demo, hosting the frontend on Vercel/Cloudflare and running the API on **AWS App Runner** or **Lambda Web Adapter** (or public subnets without NAT + a single path-routed ALB for staging) cuts idle cost drastically.
2. **Isolating thumbnail workers from HTTP traffic:** today the SQS pollers run as goroutines inside the API container (`256 CPU / 512 MiB`). Under heavy image bursts (up to 25 MB each), image decoding competes with API latency; extracting a dedicated worker binary or deploying it as an **AWS Lambda** with an SQS event source mapping eliminates that contention.
3. **CDK secret handling:** the Google OAuth `clientSecret` currently uses `cdk.SecretValue.unsafePlainText(...)`. In real production deployments, it should be pulled from **AWS Secrets Manager** (`SecretValue.secretsManager`) so secrets never touch CloudFormation templates.
::

---

## Wrapping Up

The real payoff of building **CloudDrive** wasn't shipping another Drive UI — it was forcing myself to tackle the edge cases tutorials skip: authoritative S3 quotas, multi-replica consistency without Redis, account-linking security, decompression-bomb protection, and real AWS-backed CI E2E testing.

You can browse the full source code and all 9 original ADRs at [github.com/angelchavez19/cloud-drive](https://github.com/angelchavez19/cloud-drive).
