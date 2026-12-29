---
title: "Chain of Responsibility: pasa peticiones por una cadena de filtros desacoplados"
description: "Aprende el patrón de comportamiento Chain of Responsibility desde cero construyendo un pipeline HTTP (Auth → Rate Limit → Validación) en TypeScript, Python, Go y Java."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: behavioral
order: 13
difficulty: beginner
tags: [design-patterns, behavioral, chain-of-responsibility, middleware, backend]
image: /images/design-patterns/behavioral/chain-of-responsibility.svg
---

**Chain of Responsibility** (Cadena de Responsabilidad) permite pasar una petición a lo largo de una secuencia de manejadores (*handlers*). Cada manejador decide si **corta el flujo** devolviendo una respuesta inmediata o si **delega la petición** al siguiente eslabón de la cadena.

::content-image{alt="Diagrama del patrón Chain of Responsibility pasando una petición por Auth, RateLimit, SchemaGuard y OrderHandler" src="/images/design-patterns/behavioral/chain-of-responsibility.svg"}
::

## El problema real

Tienes un endpoint `POST /orders` que antes de crear una orden necesita ejecutar varias verificaciones en orden estricto:
1. Comprobar que el header `Authorization` contenga un token válido.
2. Verificar que la IP no haya superado el límite de peticiones por minuto.
3. Validar que el payload tenga al menos un ítem con monto positivo.

### El enfoque ingenuo (el dolor)

Meter todas las comprobaciones en un bloque gigante dentro del controlador:

```ts
function createOrderEndpoint(req: HttpRequest): HttpResponse {
  if (!req.headers.authorization?.startsWith("Bearer ")) {
    return { status: 401, body: "Missing or invalid token" };
  }
  if (req.ipRequestsLastMinute > 60) {
    return { status: 429, body: "Rate limit exceeded" };
  }
  if (!req.body.items || req.body.items.length === 0) {
    return { status: 400, body: "Order must contain items" };
  }
  // Y si mañana agregas CORS, sanitización, auditoría o feature flags...
  return { status: 201, body: "Order created" };
}
```

El controlador termina conociendo reglas de seguridad, infraestructura y validación que se repiten en otros 30 endpoints. Reordenar pasos o activar un filtro solo para ciertas rutas obliga a duplicar condicionales.

## La idea del patrón desde cero

1. Defines una interfaz común **`Handler`** con un método `handle(req)`.
2. Cada eslabón conoce únicamente una referencia opcional al **`next` handler** (no sabe qué hay después ni cuántos eslabones existen).
3. Al llegar una petición, cada eslabón:
   - Hace su verificación puntual.
   - Si falla, corta la cadena (*short-circuit*) y devuelve el error.
   - Si pasa, invoca `next.handle(req)`.

El resultado es exactamente la arquitectura de **middlewares** que usas todos los días en backend.

## Implementación en varios lenguajes

::code-group
```ts [TypeScript]
interface HttpRequest {
  token?: string;
  requestsPerMinute: number;
  itemsCount: number;
}

interface HttpResponse {
  status: number;
  message: string;
}

interface Handler {
  setNext(handler: Handler): Handler;
  handle(req: HttpRequest): HttpResponse;
}

abstract class BaseHandler implements Handler {
  private next?: Handler;

  setNext(handler: Handler): Handler {
    this.next = handler;
    return handler; // Permite encadenar: a.setNext(b).setNext(c)
  }

  handle(req: HttpRequest): HttpResponse {
    if (this.next) {
      return this.next.handle(req);
    }
    return { status: 200, message: "OK" };
  }
}

class AuthHandler extends BaseHandler {
  override handle(req: HttpRequest): HttpResponse {
    if (!req.token || !req.token.startsWith("Bearer ")) {
      return { status: 401, message: "Unauthorized: invalid token" };
    }
    return super.handle(req);
  }
}

class RateLimitHandler extends BaseHandler {
  constructor(private readonly maxRpm: number) {
    super();
  }

  override handle(req: HttpRequest): HttpResponse {
    if (req.requestsPerMinute > this.maxRpm) {
      return { status: 429, message: "Too Many Requests" };
    }
    return super.handle(req);
  }
}

class ValidationHandler extends BaseHandler {
  override handle(req: HttpRequest): HttpResponse {
    if (req.itemsCount <= 0) {
      return { status: 400, message: "Bad Request: items required" };
    }
    return super.handle(req);
  }
}

class CreateOrderHandler extends BaseHandler {
  override handle(_req: HttpRequest): HttpResponse {
    return { status: 201, message: "Order created" };
  }
}

// Ensamblado de la cadena
const auth = new AuthHandler();
auth
  .setNext(new RateLimitHandler(60))
  .setNext(new ValidationHandler())
  .setNext(new CreateOrderHandler());

console.log(auth.handle({ token: "Bearer xyz", requestsPerMinute: 12, itemsCount: 3 }));
// { status: 201, message: "Order created" }
console.log(auth.handle({ token: "Bearer xyz", requestsPerMinute: 95, itemsCount: 3 }));
// { status: 429, message: "Too Many Requests" }
```

```python [Python]
from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass
class HttpRequest:
    token: str | None
    requests_per_minute: int
    items_count: int


@dataclass
class HttpResponse:
    status: int
    message: str


class Handler(ABC):
    def __init__(self) -> None:
        self._next: Handler | None = None

    def set_next(self, handler: "Handler") -> "Handler":
        self._next = handler
        return handler

    def handle(self, req: HttpRequest) -> HttpResponse:
        if self._next is not None:
            return self._next.handle(req)
        return HttpResponse(200, "OK")


class AuthHandler(Handler):
    def handle(self, req: HttpRequest) -> HttpResponse:
        if not req.token or not req.token.startswith("Bearer "):
            return HttpResponse(401, "Unauthorized: invalid token")
        return super().handle(req)


class RateLimitHandler(Handler):
    def __init__(self, max_rpm: int) -> None:
        super().__init__()
        self._max_rpm = max_rpm

    def handle(self, req: HttpRequest) -> HttpResponse:
        if req.requests_per_minute > self._max_rpm:
            return HttpResponse(429, "Too Many Requests")
        return super().handle(req)


class ValidationHandler(Handler):
    def handle(self, req: HttpRequest) -> HttpResponse:
        if req.items_count <= 0:
            return HttpResponse(400, "Bad Request: items required")
        return super().handle(req)


class CreateOrderHandler(Handler):
    def handle(self, req: HttpRequest) -> HttpResponse:
        return HttpResponse(201, "Order created")


pipeline = AuthHandler()
pipeline.set_next(RateLimitHandler(60)).set_next(ValidationHandler()).set_next(CreateOrderHandler())

print(pipeline.handle(HttpRequest("Bearer ok", 10, 2)))
print(pipeline.handle(HttpRequest(None, 10, 2)))
```

```go [Go]
package main

import (
	"fmt"
	"strings"
)

type HttpRequest struct {
	Token             string
	RequestsPerMinute int
	ItemsCount        int
}

type HttpResponse struct {
	Status  int
	Message string
}

// En Go, el patrón suele ser aún más limpio usando funciones HandlerFunc + Middleware
type HandlerFunc func(HttpRequest) HttpResponse
type Middleware func(HandlerFunc) HandlerFunc

func WithAuth(next HandlerFunc) HandlerFunc {
	return func(req HttpRequest) HttpResponse {
		if !strings.HasPrefix(req.Token, "Bearer ") {
			return HttpResponse{Status: 401, Message: "Unauthorized"}
		}
		return next(req)
	}
}

func WithRateLimit(maxRPM int) Middleware {
	return func(next HandlerFunc) HandlerFunc {
		return func(req HttpRequest) HttpResponse {
			if req.RequestsPerMinute > maxRPM {
				return HttpResponse{Status: 429, Message: "Too Many Requests"}
			}
			return next(req)
		}
	}
}

func WithValidation(next HandlerFunc) HandlerFunc {
	return func(req HttpRequest) HttpResponse {
		if req.ItemsCount <= 0 {
			return HttpResponse{Status: 400, Message: "Bad Request: items required"}
		}
		return next(req)
	}
}

func Chain(final HandlerFunc, middlewares ...Middleware) HandlerFunc {
	h := final
	for i := len(middlewares) - 1; i >= 0; i-- {
		h = middlewares[i](h)
	}
	return h
}

func main() {
	createOrder := func(_ HttpRequest) HttpResponse {
		return HttpResponse{Status: 201, Message: "Order created"}
	}

	pipeline := Chain(createOrder, WithAuth, WithRateLimit(60), WithValidation)
	fmt.Println(pipeline(HttpRequest{Token: "Bearer abc", RequestsPerMinute: 20, ItemsCount: 2}))
	fmt.Println(pipeline(HttpRequest{Token: "Bearer abc", RequestsPerMinute: 20, ItemsCount: 0}))
}
```

```java [Java]
record HttpRequest(String token, int requestsPerMinute, int itemsCount) {}
record HttpResponse(int status, String message) {}

abstract class Handler {
    private Handler next;

    public Handler setNext(Handler next) {
        this.next = next;
        return next;
    }

    public HttpResponse handle(HttpRequest req) {
        return next != null ? next.handle(req) : new HttpResponse(200, "OK");
    }
}

class AuthHandler extends Handler {
    @Override
    public HttpResponse handle(HttpRequest req) {
        if (req.token() == null || !req.token().startsWith("Bearer ")) {
            return new HttpResponse(401, "Unauthorized");
        }
        return super.handle(req);
    }
}

class RateLimitHandler extends Handler {
    private final int maxRpm;
    RateLimitHandler(int maxRpm) { this.maxRpm = maxRpm; }

    @Override
    public HttpResponse handle(HttpRequest req) {
        if (req.requestsPerMinute() > maxRpm) {
            return new HttpResponse(429, "Too Many Requests");
        }
        return super.handle(req);
    }
}

class ValidationHandler extends Handler {
    @Override
    public HttpResponse handle(HttpRequest req) {
        if (req.itemsCount() <= 0) {
            return new HttpResponse(400, "Bad Request: items required");
        }
        return super.handle(req);
    }
}

class CreateOrderHandler extends Handler {
    @Override
    public HttpResponse handle(HttpRequest req) {
        return new HttpResponse(201, "Order created");
    }
}
```
::

> **Nota idiomática:** en Go (`net/http`), Express, Koa y Fastify rara vez creas jerarquías de clases con `setNext()`. El mismo patrón se expresa componiendo funciones `(req, next) => res` o middlewares que envuelven al siguiente handler.

## Dónde aparece en el mundo real

- **Express / NestJS / AdonisJS / FastAPI:** middlewares, Guards, Pipes e Interceptors forman cadenas ejecutadas en orden determinista.
- **Go `net/http` (Chi, Echo, Gin):** cada middleware recibe `http.Handler` y devuelve otro `http.Handler`.
- **Spring Security (Java):** `SecurityFilterChain` encadena filtros de CORS, CSRF, JWT y autorización.
- **Eventos en el DOM del navegador:** *event bubbling* propaga un clic desde el elemento hijo hacia sus ancestros hasta que alguien llama `stopPropagation()`.

## Criterio Senior: cuándo usarlo y cuándo NO

::callout{color="warning" icon="i-lucide-alert-triangle"}
**Ojo con las cadenas largas e invisibles:** cuando encadenas 15 middlewares implícitos, depurar por qué una petición fue rechazada o mutada se vuelve un dolor de cabeza. Mantén el ensamblado de la cadena visible en un único punto de configuración y registra en logs qué eslabón detuvo la petición.
::

**Úsalo cuando:**
- Varios pasos independientes pueden validar, enriquecer o rechazar una petición en un orden configurable.
- Quieres reutilizar pasos (como `AuthHandler` o `RateLimitHandler`) en distintos endpoints o pipelines.

**Evítalo cuando:**
- Solo tienes 2 validaciones fijas que nunca cambian de orden ni se reutilizan: un simple guard clause (`if (...) return`) es más claro.
- **Diferencia con Decorator:** un Decorator suele añadir comportamiento *antes y después* manteniendo siempre la ejecución del objeto envuelto; en Chain of Responsibility cualquier eslabón puede **cortar** la ejecución y resolver la petición por sí mismo.

## Mini-reto práctico

Agrega un eslabón **`AuditLogHandler`** al inicio de la cadena que mida cuánto tardó el resto del pipeline en responder e imprima el código de estado final (`status`) junto con la duración en milisegundos, sin modificar ninguno de los handlers existentes.
