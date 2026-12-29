---
title: "Proxy: Control Access to a Real Service with Permissions, Lazy Loading, or Caching"
description: "Learn the structural Proxy pattern from scratch by guarding private S3 file downloads with RBAC access checks and caching in TypeScript, Python, Go, and Java."
date: 2026-12-29
locale: en
category: design-patterns
subcategory: structural
order: 12
difficulty: intermediate
tags: [design-patterns, structural, proxy, security, rbac]
image: /images/design-patterns/structural/proxy.svg
---

**Proxy** places a stand-in object in front of a real service—implementing the **exact same interface**—to **control access** to it: enforcing permissions (Protection Proxy), deferring expensive initialization (Virtual / Lazy Proxy), caching responses, or applying rate limits.

::content-image{alt="Proxy pattern diagram guarding access to S3FileVault" src="/images/design-patterns/structural/proxy.svg"}
::

## The Real Problem

You have an `S3FileVault` that downloads private objects from Amazon S3. Before allowing any caller to trigger expensive S3 I/O, you need to:
1. Verify the user has permission (`admin` or `editor`).
2. Avoid redundant downloads of the same file within a short window.
3. Keep `S3FileVault` focused strictly on S3 I/O without mixing in authorization rules.

## How Proxy Works

1. Both `S3FileVault` and `ProtectedFileVaultProxy` implement the same **`FileVault`** interface.
2. Callers interact with `ProtectedFileVaultProxy` transparently.
3. The Proxy checks permissions and cache **before** deciding whether to invoke `S3FileVault`. Unauthorized requests never touch S3.

## Multi-Language Implementation

::code-group
```ts [TypeScript]
interface UserContext {
  id: string;
  role: "admin" | "editor" | "guest";
}

interface FileVault {
  download(user: UserContext, fileId: string): string;
}

// Real Subject (expensive S3 I/O)
class S3FileVault implements FileVault {
  download(_user: UserContext, fileId: string): string {
    console.log(`[S3] Downloading private object: ${fileId}`);
    return `binary-content-of-${fileId}`;
  }
}

// Protection + Caching Proxy
class ProtectedFileVaultProxy implements FileVault {
  private readonly cache = new Map<string, string>();

  constructor(private readonly realVault: FileVault) {}

  download(user: UserContext, fileId: string): string {
    if (user.role === "guest") {
      throw new Error(`Access denied for user ${user.id}`);
    }

    const cached = this.cache.get(fileId);
    if (cached !== undefined) {
      console.log(`[PROXY] Returning cached ${fileId}`);
      return cached;
    }

    const content = this.realVault.download(user, fileId);
    this.cache.set(fileId, content);
    return content;
  }
}

const vault: FileVault = new ProtectedFileVaultProxy(new S3FileVault());

vault.download({ id: "u-1", role: "admin" }, "contract.pdf"); // S3 + cache
vault.download({ id: "u-2", role: "editor" }, "contract.pdf"); // Cache hit
// vault.download({ id: "u-3", role: "guest" }, "contract.pdf"); // Error: Access denied
```

```python [Python]
from dataclasses import dataclass
from typing import Literal, Protocol


@dataclass(frozen=True)
class UserContext:
    id: str
    role: Literal["admin", "editor", "guest"]


class FileVault(Protocol):
    def download(self, user: UserContext, file_id: str) -> str: ...


class S3FileVault:
    def download(self, user: UserContext, file_id: str) -> str:
        print(f"[S3] Downloading private object: {file_id}")
        return f"binary-content-of-{file_id}"


class ProtectedFileVaultProxy:
    def __init__(self, real_vault: FileVault) -> None:
        self._real_vault = real_vault
        self._cache: dict[str, str] = {}

    def download(self, user: UserContext, file_id: str) -> str:
        if user.role == "guest":
            raise PermissionError(f"Access denied for user {user.id}")

        if file_id in self._cache:
            print(f"[PROXY] Returning cached {file_id}")
            return self._cache[file_id]

        content = self._real_vault.download(user, file_id)
        self._cache[file_id] = content
        return content
```

```go [Go]
package vault

import (
	"errors"
	"fmt"
)

type UserContext struct {
	ID   string
	Role string // "admin" | "editor" | "guest"
}

type FileVault interface {
	Download(user UserContext, fileID string) (string, error)
}

type S3FileVault struct{}

func (S3FileVault) Download(_ UserContext, fileID string) (string, error) {
	fmt.Printf("[S3] Downloading private object: %s\n", fileID)
	return "binary-content-of-" + fileID, nil
}

type ProtectedProxy struct {
	real  FileVault
	cache map[string]string
}

func NewProtectedProxy(real FileVault) *ProtectedProxy {
	return &ProtectedProxy{real: real, cache: map[string]string{}}
}

func (p *ProtectedProxy) Download(user UserContext, fileID string) (string, error) {
	if user.Role == "guest" {
		return "", errors.New("access denied")
	}
	if data, ok := p.cache[fileID]; ok {
		fmt.Printf("[PROXY] Returning cached %s\n", fileID)
		return data, nil
	}
	data, err := p.real.Download(user, fileID)
	if err != nil {
		return "", err
	}
	p.cache[fileID] = data
	return data, nil
}
```

```java [Java]
import java.util.HashMap;
import java.util.Map;

record UserContext(String id, String role) {}

interface FileVault {
    String download(UserContext user, String fileId);
}

class S3FileVault implements FileVault {
    @Override
    public String download(UserContext user, String fileId) {
        System.out.println("[S3] Downloading private object: " + fileId);
        return "binary-content-of-" + fileId;
    }
}

class ProtectedFileVaultProxy implements FileVault {
    private final FileVault realVault;
    private final Map<String, String> cache = new HashMap<>();

    ProtectedFileVaultProxy(FileVault realVault) {
        this.realVault = realVault;
    }

    @Override
    public String download(UserContext user, String fileId) {
        if ("guest".equals(user.role())) {
            throw new SecurityException("Access denied for user " + user.id());
        }
        return cache.computeIfAbsent(fileId, id -> realVault.download(user, id));
    }
}
```
::

## Proxy vs. Decorator vs. Adapter (Classic Interview Question)

Although **Proxy** and **Decorator** look almost identical structurally, their **intent** differs:

| Pattern | Exposed Interface | Primary Intent |
| --- | --- | --- |
| **Adapter** | **Different** (translates) | Make two incompatible interfaces work together |
| **Decorator** | **Same** | Dynamically **stack** client-chosen extra behaviors |
| **Proxy** | **Same** | **Control access or lifecycle** of the real service (auth, lazy-init, rate limit, remote) |

## Where You See It in the Real World

- **Vue 3 Reactivity (`new Proxy()`):** JavaScript ships a native `Proxy`; Vue 3 intercepts property reads and writes to trigger reactive updates.
- **ORMs (Hibernate, TypeORM, SQLAlchemy):** Lazy-loading proxies fetch relations (`user.orders`) only when accessed.
- **Infrastructure:** Nginx, Cloudflare, and API Gateways are network proxies handling TLS, caching, auth, and rate limiting.

## When to Use It (and When Not To)

- **Use it** for lazy initialization of heavy resources, transparent access control, caching, or remote stubs (RPC/HTTP).
- **Skip it** if it merely forwards calls without enforcing any real policy—it only adds noise to stack traces.

## Practice Challenge

Add a per-user rate limit inside `ProtectedFileVaultProxy`: if a given `user.id` attempts more than 5 downloads, reject the call before reaching `S3FileVault`.
