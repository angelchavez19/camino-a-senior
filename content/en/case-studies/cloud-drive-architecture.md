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

**CloudDrive** ([GitHub repository](https://github.com/angelchavez19/cloud-drive)) is the project I built to put those decisions into practice on **AWS CDK**, a near-zero-dependency **Go** backend, and a **Next.js 16 + React 19** frontend. This case study walks through the core decisions documented across its 10 Architecture Decision Records (ADRs), its cost-tiered AWS deployment profiles from `$0/month` idle to multi-AZ HA, and the trade-offs behind each layer.

::content-image{alt="CloudDrive event-driven AWS architecture: direct S3 uploads, DynamoDB Single-Table with TTL, Cognito PKCE auth, and SQS + DLQ async pipelines" src="/images/case-studies/cloud-drive-architecture.svg"}
::

---

## 1. Why This Stack (and What I Rejected)

Picking a stack on a real system isn't about chasing hype or using personal favorites — it's about **aligning tools with real constraints** (idle cost, security boundaries, deploy footprint, and maintainability) while owning the trade-offs of each choice.

| Layer | Choice | Alternative Evaluated | Why It Won | Accepted Trade-Off |
| --- | --- | --- | --- | --- |
| **Backend + Workers** | **Go (`net/http`)** | Node.js (NestJS) / Python (FastAPI) | Tiny static binary (~10 MB), fast **ARM64 Lambda** cold starts, predictable memory decoding 25 MB images without blocking a single-threaded event loop. | More HTTP boilerplate and fewer built-in abstractions than NestJS or FastAPI. |
| **AWS Clients** | **Pure-Go SigV4** | `aws-sdk-go-v2` | Only ~20 focused AWS operations are needed; keeps `go.mod` at 1 direct dependency (`go-mail`), instant offline builds, and deterministic HTTP-level unit tests. | On larger teams or broad AWS footprints, `aws-sdk-go-v2` is the pragmatic choice to avoid maintaining wire contracts manually. |
| **Database** | **DynamoDB On-Demand** | PostgreSQL (RDS / Aurora) | **`$0/mo` idle cost**, HTTPS access with zero TCP connection-pool headaches (ideal for VPC-less Lambdas), and native `TTL` for rate limits and step-up tokens. | Clumsier ad-hoc filtering and full-text search than SQL; viable here because Drive access patterns are tightly bounded. |
| **Frontend** | **Next.js 16 (App Router)** | Pure SPA (Vite/React) | SSR `proxy.ts` refreshes and rotates **`HttpOnly`** cookies server-to-server — keeping JWTs out of `localStorage` and preventing reload logout flashes. | Extra SSR hydration and cookie-forwarding complexity compared to a plain SPA. |
| **IaC** | **AWS CDK (TypeScript)** | Terraform / Raw CloudFormation | Static typing, high-level IAM grants (`grantReadWrite`), **Jest unit tests** asserting infrastructure invariants, and synthesis guardrails in the same monorepo. | AWS lock-in (for multi-cloud requirements, Terraform/OpenTofu is the clear standard). |

::callout{color="info" icon="i-lucide-scale"}
**Pragmatism over dogma:** avoiding dependencies out of pride is just as flawed as installing 40 packages blindly. CloudDrive signs AWS SigV4 with Go's stdlib because the surface area is small and stable, yet **explicitly adopts `wneessen/go-mail`** for SMTP because hand-rolling `STARTTLS`, implicit TLS, UTF-8 headers, and MIME boundaries over `net/smtp` adds real fragility with zero upside.
::

---

## 2. Direct-to-S3 Uploads: Keeping Raw Bytes Off the API Server

The classic bottleneck in cloud storage apps is proxying file uploads through the backend (`Browser → API → S3`). Twenty concurrent 500 MB uploads will saturate server RAM, network throughput, and open connections just shuffling bytes around.

In CloudDrive, the Go API **only handles metadata and SigV4 signing**:

- **Files `< 20 MB`:** the browser requests a 5-minute presigned `PUT` URL and uploads straight to a private **Amazon S3** bucket (`BLOCK_ALL`, `S3_MANAGED` encryption, `enforceSSL: true`), isolated under `users/<userSub>/<itemId>/<sanitizedFilename>`.
- **Large files (up to `2 GB`):** the client switches to **S3 Multipart Upload** (`8 MB` parts, up to 3 concurrent parts, per-part retries, and `AbortMultipartUpload` cancellation). An S3 lifecycle rule automatically aborts incomplete multipart uploads after 24 hours so orphaned parts never accumulate storage costs.

### Never Trust Client-Reported File Sizes (or Non-Atomic Quota Reads)

On upload completion, a malicious client could claim it uploaded `1 KB` while actually pushing `1.5 GB` to bypass quota limits. Before activating any file or updating storage usage, the backend executes an **authoritative S3 `HeadObject` call** to verify the real stored byte size.

However, `HeadObject` alone does not prevent concurrency races: two simultaneous uploads could validate against the same remaining balance (TOCTOU), or duplicate completion requests for the same file could double-bill quota. CloudDrive closes both gaps inside the same DynamoDB single table:

- `ActivatePendingUpload` transitions `PENDING → ACTIVE` via a conditional `UpdateItem` (`attribute_exists(PK) AND #status = :pending`), guaranteeing idempotent single-activation while leaving `thumbnailKey` and `thumbnailStatus` untouched if the async thumbnail worker finished first.
- `ConsumeQuota` enforces the limit atomically via `UpdateItem` (`ADD usedBytes :deltaBytes, fileCount :deltaFiles` conditioned on `attribute_not_exists(usedBytes) OR usedBytes <= :maxAllowed`); if the condition fails, the S3 object and DynamoDB item are cleaned up and the API returns `413`. Permanent deletes similarly use atomic `ADD` decrements (`ReleaseQuota`, with conditional zero-clamping fallback) so they never clobber concurrent uploads.

---

## 3. DynamoDB Single-Table + TTL: Metadata, Grants, and Stateless Auth Without Redis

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

- **Step-up tokens:** raw tokens are hashed with **SHA-256** before storage so read access to DynamoDB cannot hijack active tokens. Consumption uses a conditional `DeleteItem` (`attribute_exists(PK) AND expiresAt >= :now AND #sub = :sub AND email = :email`), enforcing exact expiry and strict single-use semantics even under concurrent requests across replicas.
- **Rate limiter:** uses a fixed-window atomic conditional `UpdateItem` (`attribute_not_exists(#count) OR #count < :limit`) and gracefully falls back to a local in-memory limiter if DynamoDB is transiently unreachable (*fail-safe*).

In both cases, DynamoDB's `ttl` attribute acts **strictly as asynchronous garbage collection** (never as an authoritative clock): real expiration is always enforced by the conditional check (`expiresAt >= :now`) and per-window sort keys (`W#<windowBucket>`), verified under concurrent expiration tests before TTL cleanup runs.

---

## 4. Hybrid Authentication Without Account Pre-Hijacking

Supporting both **Google OAuth2** (`Authorization Code + PKCE S256`) and **email/password** on **Amazon Cognito** introduces a well-known attack class: an attacker registers an unconfirmed native account with a victim's email before they sign in via Google, or attempts to attach a password to an existing OAuth account.

CloudDrive blocks both vectors explicitly:

1. **Controlled `PreSignUp` Lambda linking:** when a user signs in via Google (`email_verified = true`), a `PreSignUp` Lambda checks for an existing confirmed native account to link via `AdminLinkProviderForUser` and **deletes any `UNCONFIRMED` native squatter account** before allowing sign-in.
2. **OAuth-first password setup:** if an email already exists via OAuth and someone submits a password through regular signup, the backend **discards the password immediately** and requires a fresh OAuth login to mint a single-use, 5-minute step-up token bound to `(sub, email)` before `POST /auth/password/setup` is accepted.

Sessions use **`HttpOnly`** cookies verified against **JWKS**, and Next.js 16 `proxy.ts` inspects `cd_id_token` expiry on SSR requests, refreshes tokens server-to-server via `/auth/refresh`, and forwards rotated cookies to both Server Components and the browser (eliminating unexpected 1-hour reload logouts).

---

## 5. Redis-Free Async Pipelines (`S3 → SQS + DLQ → Go Worker`)

In Grid View, rendering 30 raw smartphone photos (`4000×3000` px, 5–10 MB each) forces the browser to download hundreds of megabytes and decode ~360 megapixels into RAM/GPU. Resized `400×400` JPEG thumbnails (~15 KB) are 100×–500× smaller.

I evaluated four asynchronous architectures for thumbnail generation:

| Criterion | Redis + Worker | Direct S3 → Lambda | S3 → SQS (+ DLQ) → Go *(Chosen)* | On-Demand (CloudFront) |
| --- | --- | --- | --- | --- |
| **Idle AWS cost** | ~$15–$50/mo | `$0` | **`$0`** | `$0` |
| **Burst handling (100+ uploads)** | Good | Throttling spikes | **Excellent** (SQS buffering + controlled concurrency) | Cold latency on first view |
| **Failure isolation** | Library retries | Limited async visibility | **Visibility Timeout + DLQ + Alarm** | Errors hit user requests |
| **LocalStack parity** | Extra Redis container | Flaky (DinD) | **Full** (native `S3 → SQS` + Go poller) | Not cleanly supported |

### Four Production Safeguards in the Pipeline

1. **Full API resource isolation (`ADR-010`):** while local LocalStack dev can run the poller embedded inside the Go server, AWS deploys a dedicated pure-Go binary (`backend/cmd/thumbnail-worker`) as an **ARM64 AWS Lambda (`provided.al2023`, `1024 MiB`, `60s` timeout)** wired to SQS with **Partial Batch Response** (`reportBatchItemFailures: true`) and `maxConcurrency: 5`. In CDK, `ENABLE_EMBEDDED_THUMBNAIL_WORKER=false` disables the embedded poller and strips thumbnail queue permissions from the API IAM role — bursts of 25 MB images never degrade HTTP latency.
2. **Zero infinite recursion:** S3 event notifications filter strictly on the `users/` prefix, while generated thumbnails are written under `thumbnails/<userSub>/<itemId>.jpg`. Writing a thumbnail can never re-trigger the pipeline.
3. **3-layer file detection (never trust extensions or client MIME alone):**
   - *Layer 1 (pre-download gate):* normalized MIME/extension allowlist skips `.zip`, `.mp4`, and `.exe` before spending an S3 `GetObject` call.
   - *Layer 2 (magic-byte & container sniffing):* after downloading (capped at `25 MB` via `io.LimitReader`), actual bytes are verified (`FF D8 FF`, `89 50 4E 47`, `%PDF-`, or `PK 03 04` plus required OOXML entries like `word/document.xml` so generic ZIPs cannot masquerade as `.docx`).
   - *Layer 3 (decompression-bomb guard):* `image.DecodeConfig` checks dimensions before pixel decoding and rejects anything above `40 megapixels` or `10000×10000` px.
4. **No N+1 thumbnail fetches:** `GET /api/items` embeds a 15-minute presigned `thumbnailUrl` directly on every `READY` item so Grid View renders thumbnails in parallel immediately.

The exact same **`SQS + DLQ + CloudWatch Alarm`** pattern powers optional share invitation emails: the collaborator grant is committed to DynamoDB first, the notification is enqueued asynchronously (`< 30 ms` API latency), and the Go email worker delivers via **Amazon SES v2** (using the native IAM Task Role) or SMTP via `wneessen/go-mail`, automatically falling back to a bounded in-memory worker pool with graceful shutdown in local dev.

---

## 6. Subtree Folder Sharing, Native S3 Versioning, and Pure-Go SigV4

Three additional design choices round out the architecture:

- **Inherited folder permissions without row duplication:** instead of cloning grant rows for every child file when sharing a folder, `resolveSharedAccess` walks up the parent chain (capped at 64 levels with cycle detection), selects the highest role (`editor > viewer`), immediately revokes subtree access if any ancestor is trashed, and returns **scoped breadcrumbs** rooted at the shared folder so outer folder names never leak.
- **Password-protected public shares:** passwords are hashed with **PBKDF2-HMAC-SHA256** (120,000 iterations, random 16-byte salt, constant-time verification) and submitted via `POST` JSON bodies so secrets never appear in URLs or access logs.
- **Native S3 versioning:** `CloudDriveFilesBucket` enables `versioned: true` (retaining up to 10 noncurrent versions for 90 days). Restoring an older version uses non-destructive `CopyObjectVersion`, while permanent delete / empty trash purges all versions and delete markers via `DeleteAllObjectVersions`.
- **Pure-Go SigV4 AWS clients & Lambda runtimes (`backend/internal/awsclient`, `backend/internal/lambdahttp`):** Cognito, DynamoDB, S3, SQS, and SES v2 calls are signed directly over Go's `net/http` and `crypto/hmac`, with a `DefaultCredentialsProvider` supporting LocalStack static keys, ECS container credentials, and EC2 IMDSv2 with thread-safe caching and pre-expiry refresh — plus a pure-Go **Lambda Function URL v2** adapter. The result is a `go.mod` with **a single direct dependency** (`github.com/wneessen/go-mail` for reliable SMTP TLS/STARTTLS and MIME framing).

---

## 7. Cost-Tiered AWS CDK Profiles, LocalStack CI, and Next Horizons

The entire AWS stack lives in **AWS CDK** (`aws/cloud-drive/lib/cloud-drive-stack.ts`) with production guardrails: `RETAIN_DATA=true` to switch S3/DynamoDB/Cognito to `RETAIN` with Point-in-Time Recovery, DNS-validated ACM certificates, Google OAuth2 secrets resolved dynamically from **AWS Secrets Manager** (`GOOGLE_CLIENT_SECRET_NAME`, with a hard synth and preflight guardrail rejecting plaintext secrets whenever `RETAIN_DATA=true`), CloudWatch alarms (DLQ depth, `PreSignUp` & Thumbnail Lambda errors, DynamoDB throttles, ALB 5xx) wired to a TLS-enforced **SNS topic**, and `pnpm cdk:preflight` before deploys.

### Budget-Aware Compute Topologies (`ADR-010`)

In the initial stack, enabling `DEPLOY_BACKEND=true` always provisioned a NAT Gateway, up to 2 ALBs, and 4 Fargate tasks (~$90–$100/mo fixed) — overkill for public demos or staging. With **ADR-010**, the stack adapts to four deployment profiles via environment flags alone:

| Profile | CDK Flags | Compute Topology | Est. Idle Cost |
| --- | --- | --- | --- |
| **Data & Events Only** | `DEPLOY_BACKEND=false` | Cognito, S3, DynamoDB, SQS (+ DLQs), `PreSignUp` & Thumbnail Lambdas | **`$0 / mo`** |
| **Serverless Demo** | `DEPLOY_BACKEND=true`<br/>`BACKEND_COMPUTE=lambda` | ARM64 Go API on **AWS Lambda Function URL** (no VPC/NAT/ALB) + Next.js on Vercel/Cloudflare | **`$0 / mo`** |
| **Budget ECS** | `BACKEND_COMPUTE=fargate`<br/>`DEPLOYMENT_PROFILE=budget` | Public subnets (`0` NAT Gateways), 1 task/service, and a **single shared ALB** | **~$25–$35 / mo** |
| **Production HA ECS** | `BACKEND_COMPUTE=fargate`<br/>`DEPLOYMENT_PROFILE=ha` + `RETAIN_DATA=true` | Multi-AZ private subnets, NAT Gateway, dedicated ALBs, 2 tasks/service, and PITR | **~$90–$100 / mo** |

On every push, **GitHub Actions** runs:
1. `go vet`, `go test -race`, and Go binary builds (`cmd/server` and `cmd/thumbnail-worker`).
2. Biome lint, TypeScript checks, CDK Jest tests, and Next.js production build.
3. An **`e2e-localstack`** job spinning up `localstack/localstack:3.8` (`s3,dynamodb,sqs`), running an 11-suite live AWS API E2E suite plus real **Chromium Playwright E2E** tests covering signup, SSR session reload, direct S3 upload, version upload/restore, folder sharing, and password-protected links.

::callout{color="info" icon="i-lucide-compass"}
**Next natural steps if traffic scales further:**
1. **Edge thumbnail caching with CloudFront:** serving thumbnails via CloudFront Signed Cookies would cut direct S3 egress costs and improve Grid View latency globally.
2. **Full document & video rasterization:** thanks to the clean `thumbnail` package abstraction, upgrading from pure-Go preview cards to a containerized Lambda running `poppler`/`libreoffice` or `ffmpeg` requires zero changes to the `S3 → SQS (+ DLQ)` pipeline or DynamoDB schema.
3. **Distributed tracing (OpenTelemetry):** propagating `traceparent` from the Go API into SQS messages and Lambdas to trace slow uploads end-to-end in AWS X-Ray.
::

---

## Wrapping Up

The real payoff of building **CloudDrive** wasn't shipping another Drive UI — it was forcing myself to tackle the edge cases tutorials skip: authoritative S3 quotas, multi-replica consistency without Redis, account-linking security, isolated ARM64 Lambda thumbnail workers, `$0/month`-to-HA deployment profiles, and real AWS-backed CI E2E testing.

You can browse the full source code, quickstart guide, and all 10 original ADRs at [github.com/angelchavez19/cloud-drive](https://github.com/angelchavez19/cloud-drive).
