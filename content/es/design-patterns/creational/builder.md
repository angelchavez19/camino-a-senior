---
title: "Builder: construye objetos complejos paso a paso sin constructores ilegibles"
description: "Aprende el patrón Builder desde cero con un constructor inmutable de peticiones HTTP en TypeScript, Python, Go (Functional Options) y Java."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: creational
order: 4
difficulty: beginner
tags: [design-patterns, creational, builder, clean-code]
image: /images/design-patterns/creational/builder.svg
---

¿Alguna vez viste un constructor con 8 parámetros donde la mitad son `null`, `undefined` o `true` y nadie recuerda qué significa el quinto argumento? **Builder** resuelve exactamente ese problema separando la **construcción paso a paso** de un objeto complejo de su representación final.

::content-image{alt="Diagrama del patrón Builder frente a un constructor telescópico" src="/images/design-patterns/creational/builder.svg"}
::

## El problema real

Estás construyendo un cliente HTTP reutilizable para integrar servicios externos (pagos, webhooks, LMS). Una petición `HttpRequest` tiene una URL obligatoria, pero muchas opciones opcionales: método HTTP, headers, cuerpo JSON, timeout, número de reintentos y si sigue redirecciones.

## El enfoque ingenuo (el constructor telescópico)

```ts
// ¿Qué hace `5000`, `3` y `true`? Imposible leerlo sin abrir la definición
const req = new HttpRequest(
  "https://api.payments.dev/charges",
  "POST",
  { Authorization: "Bearer secret" },
  JSON.stringify({ amount: 5000 }),
  5000,
  3,
  true
);
```

Además, si alguien intercambia `timeout` y `retries` (ambos son `number`), el compilador **no te avisa** y terminas esperando 3 milisegundos con 5000 reintentos.

## La idea del patrón Builder

1. Extraes la lógica de armado a un objeto **`Builder`** con métodos fluidos y auto-descriptivos (`.method()`, `.header()`, `.timeout()`, `.retries()`).
2. Cada paso devuelve `this` (*method chaining*) para encadenar solo las opciones que necesitas.
3. Al final llamas a **`.build()`**, que **valida las invariantes** (ej. URL válida, timeout > 0) y devuelve un objeto `HttpRequest` **inmutable** y listo para usar.

## Implementación en varios lenguajes

Fíjate en **Go**: aunque puedes escribir un Builder clásico con chaining, la comunidad Go suele preferir el patrón hermano **Functional Options** (`WithTimeout(5000)`), que cumple el mismo objetivo de forma idiomática. Aquí verás cómo se ve en los 4 lenguajes:

::code-group
```ts [TypeScript]
interface HttpRequest {
  readonly url: string;
  readonly method: "GET" | "POST" | "PUT" | "DELETE";
  readonly headers: Readonly<Record<string, string>>;
  readonly body?: string;
  readonly timeoutMs: number;
  readonly retries: number;
}

class HttpRequestBuilder {
  private _method: HttpRequest["method"] = "GET";
  private _headers: Record<string, string> = {};
  private _body?: string;
  private _timeoutMs = 3000;
  private _retries = 0;

  constructor(private readonly url: string) {}

  public method(method: HttpRequest["method"]): this {
    this._method = method;
    return this;
  }

  public header(key: string, value: string): this {
    this._headers[key] = value;
    return this;
  }

  public jsonBody(payload: unknown): this {
    this._headers["Content-Type"] = "application/json";
    this._body = JSON.stringify(payload);
    return this;
  }

  public timeout(ms: number): this {
    this._timeoutMs = ms;
    return this;
  }

  public retries(count: number): this {
    this._retries = count;
    return this;
  }

  public build(): HttpRequest {
    if (!this.url.startsWith("http")) {
      throw new Error("Invalid URL");
    }
    if (this._timeoutMs <= 0) {
      throw new Error("Timeout must be greater than 0");
    }
    return Object.freeze({
      url: this.url,
      method: this._method,
      headers: Object.freeze({ ...this._headers }),
      body: this._body,
      timeoutMs: this._timeoutMs,
      retries: this._retries,
    });
  }
}

const request = new HttpRequestBuilder("https://api.example.com/charges")
  .method("POST")
  .header("Authorization", "Bearer token")
  .jsonBody({ amount: 5000, currency: "PEN" })
  .timeout(5000)
  .retries(2)
  .build();
```

```python [Python]
import json
from dataclasses import dataclass
from typing import Any, Optional


@dataclass(frozen=True)
class HttpRequest:
    url: str
    method: str
    headers: dict[str, str]
    body: Optional[str]
    timeout_ms: int
    retries: int


class HttpRequestBuilder:
    def __init__(self, url: str) -> None:
        self._url = url
        self._method = "GET"
        self._headers: dict[str, str] = {}
        self._body: Optional[str] = None
        self._timeout_ms = 3000
        self._retries = 0

    def method(self, method: str) -> "HttpRequestBuilder":
        self._method = method
        return self

    def header(self, key: str, value: str) -> "HttpRequestBuilder":
        self._headers[key] = value
        return self

    def json_body(self, payload: Any) -> "HttpRequestBuilder":
        self._headers["Content-Type"] = "application/json"
        self._body = json.dumps(payload)
        return self

    def timeout(self, ms: int) -> "HttpRequestBuilder":
        self._timeout_ms = ms
        return self

    def retries(self, count: int) -> "HttpRequestBuilder":
        self._retries = count
        return self

    def build(self) -> HttpRequest:
        if not self._url.startswith("http"):
            raise ValueError("Invalid URL")
        if self._timeout_ms <= 0:
            raise ValueError("Timeout must be positive")
        return HttpRequest(
            url=self._url,
            method=self._method,
            headers=dict(self._headers),
            body=self._body,
            timeout_ms=self._timeout_ms,
            retries=self._retries,
        )


req = (
    HttpRequestBuilder("https://api.example.com/charges")
    .method("POST")
    .header("Authorization", "Bearer token")
    .json_body({"amount": 5000, "currency": "PEN"})
    .timeout(5000)
    .retries(2)
    .build()
)
```

```go [Go]
package httpclient

import (
	"encoding/json"
	"errors"
	"strings"
)

type Request struct {
	URL       string
	Method    string
	Headers   map[string]string
	Body      []byte
	TimeoutMs int
	Retries   int
}

// Forma idiomática en Go: Functional Options (equivalente limpio al Builder)
type Option func(*Request) error

func WithMethod(method string) Option {
	return func(r *Request) error {
		r.Method = method
		return nil
	}
}

func WithHeader(key, value string) Option {
	return func(r *Request) error {
		r.Headers[key] = value
		return nil
	}
}

func WithJSONBody(payload any) Option {
	return func(r *Request) error {
		raw, err := json.Marshal(payload)
		if err != nil {
			return err
		}
		r.Headers["Content-Type"] = "application/json"
		r.Body = raw
		return nil
	}
}

func WithTimeout(ms int) Option {
	return func(r *Request) error {
		if ms <= 0 {
			return errors.New("timeout must be positive")
		}
		r.TimeoutMs = ms
		return nil
	}
}

func WithRetries(count int) Option {
	return func(r *Request) error {
		r.Retries = count
		return nil
	}
}

func NewRequest(url string, opts ...Option) (*Request, error) {
	if !strings.HasPrefix(url, "http") {
		return nil, errors.New("invalid URL")
	}
	req := &Request{
		URL:       url,
		Method:    "GET",
		Headers:   map[string]string{},
		TimeoutMs: 3000,
	}
	for _, opt := range opts {
		if err := opt(req); err != nil {
			return nil, err
		}
	}
	return req, nil
}
```

```java [Java]
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

public final class HttpRequest {
    private final String url;
    private final String method;
    private final Map<String, String> headers;
    private final String body;
    private final int timeoutMs;
    private final int retries;

    private HttpRequest(Builder builder) {
        this.url = builder.url;
        this.method = builder.method;
        this.headers = Collections.unmodifiableMap(new HashMap<>(builder.headers));
        this.body = builder.body;
        this.timeoutMs = builder.timeoutMs;
        this.retries = builder.retries;
    }

    public static class Builder {
        private final String url;
        private String method = "GET";
        private final Map<String, String> headers = new HashMap<>();
        private String body;
        private int timeoutMs = 3000;
        private int retries = 0;

        public Builder(String url) {
            this.url = url;
        }

        public Builder method(String method) {
            this.method = method;
            return this;
        }

        public Builder header(String key, String value) {
            this.headers.put(key, value);
            return this;
        }

        public Builder body(String body) {
            this.body = body;
            return this;
        }

        public Builder timeout(int ms) {
            this.timeoutMs = ms;
            return this;
        }

        public Builder retries(int count) {
            this.retries = count;
            return this;
        }

        public HttpRequest build() {
            if (url == null || !url.startsWith("http")) {
                throw new IllegalArgumentException("Invalid URL");
            }
            if (timeoutMs <= 0) {
                throw new IllegalArgumentException("Timeout must be positive");
            }
            return new HttpRequest(this);
        }
    }
}
```
::

## Dónde lo ves en el mundo real

- **Query Builders:** TypeORM (`createQueryBuilder().select().where().orderBy()`), Drizzle, Knex, Prisma.
- **Java estándar:** `StringBuilder`, `HttpRequest.newBuilder()`, `Stream.builder()`.
- **Testing (Test Data Builders):** construir usuarios/órdenes válidos para tests modificando solo 1 campo (`new UserBuilder().asAdmin().build()`).
- **Go SDKs (gRPC, AWS, OpenTelemetry):** opciones funcionales `WithTimeout()`, `WithCredentials()`.

## Cuándo usarlo y cuándo NO

::callout{icon="i-lucide-lightbulb" color="primary"}
**Criterio Senior:** En **TypeScript** o **Python**, si un objeto tiene 3 o 4 campos opcionales sin validaciones cruzadas ni pasos ordenados, un **objeto de opciones tipado (`{ timeoutMs?: number; retries?: number }`)** o parámetros nombrados suele ser más limpio y directo que escribir una clase `Builder` completa.
::

- **Úsalo** cuando la construcción tiene varios pasos opcionales, validaciones que involucran múltiples campos, o quieres crear **objetos inmutables** legibles (o *Test Data Builders*).
- **Evítalo** en DTOs simples de 2 o 3 propiedades donde un objeto plano cumple perfectamente.

## Mini-reto práctico

Agrega al `HttpRequestBuilder` un método `.bearerAuth(token)` que inyecte el header `Authorization` y un método `.queryParam(key, value)` que arme la query string en `.build()`, validando que las peticiones `GET` no acepten `body`.
