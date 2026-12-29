---
title: "Chain of Responsibility: Pass Requests Through a Decoupled Handler Pipeline"
description: "Learn the Chain of Responsibility behavioral pattern from scratch by building an HTTP request pipeline (Auth → Rate Limit → Validation) in TypeScript, Python, Go, and Java."
date: 2026-12-29
locale: en
category: design-patterns
subcategory: behavioral
order: 13
difficulty: beginner
tags: [design-patterns, behavioral, chain-of-responsibility, middleware, backend]
image: /images/design-patterns/behavioral/chain-of-responsibility.svg
---

**Chain of Responsibility** passes a request along a sequence of handlers. Each handler decides either to **short-circuit** the request and return a response immediately, or to **forward** it to the next handler in the chain.

::content-image{alt="Chain of Responsibility diagram showing a request moving through Auth, RateLimit, SchemaGuard, and OrderHandler" src="/images/design-patterns/behavioral/chain-of-responsibility.svg"}
::

## The Real Problem

Suppose you have a `POST /orders` endpoint that must run several checks in a strict order before creating an order:
1. Verify that the `Authorization` header carries a valid bearer token.
2. Check that the client IP has not exceeded its per-minute quota.
3. Validate that the payload contains at least one item.

### The Naive Approach (the Pain)

Stuffing every check directly inside the endpoint handler:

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
  // Tomorrow you add CORS, audit logging, feature flags...
  return { status: 201, body: "Order created" };
}
```

The endpoint now mixes security, throttling, validation, and business logic—and you end up copy-pasting the same checks across 30 other routes.

## The Pattern from Scratch

1. Define a shared **`Handler`** interface with `handle(req)`.
2. Each link stores only an optional reference to the **`next` handler**—it has zero knowledge of the rest of the chain.
3. When a request arrives, each handler:
   - Performs its single check.
   - Short-circuits with an error response if the check fails.
   - Delegates to `next.handle(req)` if it passes.

This is the exact mechanism behind modern HTTP **middleware pipelines**.

## Multi-Language Implementation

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
    return handler; // Enables fluent wiring: a.setNext(b).setNext(c)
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

// Assemble the chain in one explicit place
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
from abc import ABC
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

// Idiomatic Go expresses the chain using composable HandlerFunc middlewares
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

> **Idiomatic note:** In Go (`net/http`), Express, Koa, and Fastify, you rarely build `setNext()` class hierarchies. Composing middleware functions `(req, next) => res` implements the exact same pattern with far less boilerplate.

## Where It Shows Up in Real Life

- **Express / NestJS / AdonisJS / FastAPI:** middlewares, Guards, Pipes, and Interceptors form ordered request pipelines.
- **Go `net/http` (Chi, Echo, Gin):** every middleware takes an `http.Handler` and returns a wrapped `http.Handler`.
- **Spring Security (Java):** `SecurityFilterChain` chains CORS, CSRF, JWT, and RBAC filters.
- **Browser DOM events:** event bubbling walks up the ancestor chain until a handler invokes `stopPropagation()`.

## Senior Judgment: When to Use It (and When Not To)

::callout{color="warning" icon="i-lucide-alert-triangle"}
**Beware long implicit chains:** Wiring 15 scattered middlewares makes debugging why a request was rejected or mutated painful. Keep chain composition visible in one place and log which handler stopped the request.
::

**Use it when:**
- Multiple independent steps validate, enrich, or short-circuit a request in a configurable order.
- You want to reuse individual guards across different routes or workflows.

**Skip it when:**
- You only have two fixed checks that never change order or get reused—plain early-return guard clauses are easier to read.
- **Decorator vs. Chain of Responsibility:** A Decorator augments behavior around a call that still executes; in Chain of Responsibility, any handler can **halt** propagation and produce the final response on its own.

## Practice Challenge

Add an **`AuditLogHandler`** at the front of the chain that measures how long the rest of the pipeline took and logs the final HTTP `status` plus latency in milliseconds—without touching any existing handler.
