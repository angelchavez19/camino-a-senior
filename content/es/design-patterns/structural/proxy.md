---
title: "Proxy: controla el acceso a un servicio real con permisos, lazy loading o caché"
description: "Aprende el patrón estructural Proxy desde cero protegiendo descargas de archivos con control de acceso RBAC y caché en TypeScript, Python, Go y Java."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: structural
order: 12
difficulty: intermediate
tags: [design-patterns, structural, proxy, security, rbac]
image: /images/design-patterns/structural/proxy.svg
---

**Proxy** coloca un objeto sustituto delante de un servicio real, implementando **exactamente la misma interfaz**, para **controlar el acceso** al objeto real: validar permisos (Protection Proxy), retrasar una inicialización pesada (Virtual / Lazy Proxy), cachear respuestas o aplicar rate limiting.

::content-image{alt="Diagrama del patrón Proxy protegiendo el acceso a S3FileVault" src="/images/design-patterns/structural/proxy.svg"}
::

## El problema real

Tienes un `S3FileVault` que descarga archivos privados desde Amazon S3. Antes de permitir que cualquier consumidor dispare una lectura costosa en S3, necesitas:
1. Verificar que el usuario tenga permisos (`admin` o `editor`) sobre el archivo.
2. Evitar descargas repetidas del mismo archivo en la misma ventana de tiempo.
3. No contaminar `S3FileVault` (que solo debería saber hablar con S3) con reglas de autorización.

## La idea del patrón Proxy

1. `S3FileVault` y `ProtectedFileVaultProxy` implementan la misma interfaz **`FileVault`**.
2. El cliente recibe `ProtectedFileVaultProxy` creyendo que habla directamente con `FileVault`.
3. El Proxy evalúa las reglas de acceso y caché **antes** de decidir si delega o no al servicio real (`S3FileVault`). Si el usuario no tiene permiso, el servicio real **ni siquiera se ejecuta**.

## Implementación en varios lenguajes

::code-group
```ts [TypeScript]
interface UserContext {
  id: string;
  role: "admin" | "editor" | "guest";
}

interface FileVault {
  download(user: UserContext, fileId: string): string;
}

// Servicio real (I/O costoso a S3)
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

## Proxy vs. Decorator vs. Adapter (la pregunta clásica de entrevista)

Aunque en código **Proxy** y **Decorator** se ven casi idénticos, su **intención** es distinta:

| Patrón | Interfaz que expone | Intención principal |
| --- | --- | --- |
| **Adapter** | **Distinta** (traduce) | Hacer compatibles dos interfaces que no encajan |
| **Decorator** | **La misma** | **Añadir/apilar** comportamientos dinámicamente decididos por el cliente |
| **Proxy** | **La misma** | **Controlar acceso o ciclo de vida** del servicio real (permisos, lazy-init, rate limit, remoto) |

## Dónde lo ves en el mundo real

- **Vue 3 Reactivity (`new Proxy()`):** JavaScript tiene `Proxy` nativo en el lenguaje; Vue 3 intercepta lecturas y escrituras de propiedades para disparar re-renders reactivos.
- **ORMs (Hibernate, TypeORM, SQLAlchemy):** *Lazy loading proxies* que cargan relaciones (`user.orders`) solo cuando realmente accedes a ellas.
- **Infraestructura:** Nginx, Cloudflare o API Gateways son literalmente proxies de red (TLS, caché, rate limit, autenticación).

## Cuándo usarlo y cuándo NO

- **Úsalo** para **lazy initialization** de objetos costosos, control de acceso transparente, caché o clientes remotos (RPC/HTTP).
- **Evítalo** si solo necesitas pasar llamadas de largo sin control real: añade una capa innecesaria que complica los stack traces.

## Mini-reto práctico

Agrega un límite de peticiones (*rate limit*) dentro de `ProtectedFileVaultProxy`: si un mismo `user.id` intenta descargar más de 5 archivos, bloquea la petición antes de llegar a `S3FileVault`.
