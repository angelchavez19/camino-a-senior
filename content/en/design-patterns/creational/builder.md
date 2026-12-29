---
title: "Builder: Construct Complex Objects Step by Step Without Unreadable Constructors"
description: "Learn the Builder pattern from scratch by crafting an immutable HTTP request builder in TypeScript, Python, Go (Functional Options), and Java."
date: 2026-12-29
locale: en
category: design-patterns
subcategory: creational
order: 4
difficulty: beginner
tags: [design-patterns, creational, builder, clean-code]
image: /images/design-patterns/creational/builder.svg
---

Have you ever encountered a constructor with 8 arguments where half of them are `null`, `undefined`, or `true`, and nobody remembers what the fifth parameter does? **Builder** solves this by separating **step-by-step construction** of a complex object from its final immutable representation.

::content-image{alt="Builder pattern diagram compared to a telescoping constructor" src="/images/design-patterns/creational/builder.svg"}
::

## The Real Problem

Suppose you are writing a reusable HTTP client for external integrations (payments, webhooks, LMS connectors). An `HttpRequest` requires a URL, plus many optional knobs: HTTP method, headers, JSON body, timeout, retry count, and redirect behavior.

## The Naive Approach (Telescoping Constructor)

```ts
// What do `5000`, `3`, and `true` mean? Impossible to tell at the call site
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

Even worse, if someone swaps `timeout` and `retries` (both are numbers), the compiler stays silent and your app waits 3 milliseconds with 5,000 retries.

## How Builder Works

1. Move construction logic into a dedicated **`Builder`** with self-documenting fluent methods (`.method()`, `.header()`, `.timeout()`, `.retries()`).
2. Each step returns `this` (*method chaining*) so callers configure only what they need.
3. Calling **`.build()`** validates invariants (valid URL, positive timeout) and returns a ready-to-use **immutable** `HttpRequest`.

## Multi-Language Implementation

Notice **Go**: while you can write a classic chaining builder, idiomatic Go often uses **Functional Options** (`WithTimeout(5000)`), which solves the exact same problem cleanly.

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
  .jsonBody({ amount: 5000, currency: "USD" })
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
    .json_body({"amount": 5000, "currency": "USD"})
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

// Idiomatic Go: Functional Options (clean Builder equivalent)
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

## Where You See It in the Real World

- **Query Builders:** TypeORM (`createQueryBuilder().select().where()`), Knex, SQLAlchemy.
- **Java Standard Library:** `StringBuilder`, `HttpRequest.newBuilder()`, `Stream.builder()`.
- **Testing (Test Data Builders):** creating valid test fixtures while overriding just one field (`new UserBuilder().asAdmin().build()`).
- **Go SDKs (gRPC, AWS, OpenTelemetry):** functional options like `WithTimeout()` and `WithCredentials()`.

## When to Use It (and When Not To)

::callout{icon="i-lucide-lightbulb" color="primary"}
**Senior Judgment:** In **TypeScript** or **Python**, if an object has only 3–4 optional fields with no cross-field validation, a typed **options object (`{ timeoutMs?: number; retries?: number }`)** or keyword arguments is cleaner than writing a full `Builder` class.
::

- **Use it** when construction involves multiple optional steps, cross-field validation, immutable output, or expressive test fixtures.
- **Skip it** for plain 2–3 field DTOs.

## Practice Challenge

Add `.bearerAuth(token)` and `.queryParam(key, value)` methods to `HttpRequestBuilder`, and reject `GET` requests that accidentally include a request `body` inside `.build()`.
