---
title: "Decorator: Stack Behaviors Dynamically Without Inheritance Explosion"
description: "Learn the structural Decorator pattern from scratch by layering caching and logging around a repository without modifying it, in TypeScript, Python, Go, and Java."
date: 2026-12-29
locale: en
category: design-patterns
subcategory: structural
order: 9
difficulty: intermediate
tags: [design-patterns, structural, decorator, caching]
image: /images/design-patterns/structural/decorator.svg
---

**Decorator** lets you wrap an object inside other objects that implement the **exact same interface**, adding cross-cutting behaviors (caching, logging, retries, metrics, compression) **at runtime** without touching the original class.

::content-image{alt="Decorator pattern diagram stacking logging and caching around a repository" src="/images/design-patterns/structural/decorator.svg"}
::

## The Real Problem

You have a `PostgresProductRepository` querying products from PostgreSQL. Over time the team needs:
1. Caching hot lookups (Redis / in-memory).
2. Timing and structured logging on every lookup.
3. The ability to enable **logging without caching** in batch jobs or tests.

## The Naive Approach

Inheritance forces rigid combinations (`CachedProductRepo`, `LoggedProductRepo`, `CachedAndLoggedProductRepo`), while cramming cache + logging directly into `PostgresProductRepository` violates Single Responsibility.

## How Decorator Works

Think of Russian nesting dolls:
1. `PostgresProductRepository` implements `ProductRepository`.
2. `CachingProductRepository` **also implements `ProductRepository`** and wraps another `ProductRepository`.
3. `LoggingProductRepository` **also implements `ProductRepository`** and wraps another `ProductRepository`.
4. At startup, you compose the exact stack you need:
   `new LoggingProductRepository(new CachingProductRepository(new PostgresProductRepository()))`.

## Multi-Language Implementation

::code-group
```ts [TypeScript]
interface Product {
  id: string;
  name: string;
}

interface ProductRepository {
  findById(id: string): Product | null;
}

// Core implementation (DB only)
class PostgresProductRepository implements ProductRepository {
  findById(id: string): Product | null {
    console.log(`[DB] SELECT * FROM products WHERE id = ${id}`);
    return { id, name: "Mechanical Keyboard" };
  }
}

// Decorator 1: In-memory cache
class CachingProductRepository implements ProductRepository {
  private readonly cache = new Map<string, Product | null>();

  constructor(private readonly inner: ProductRepository) {}

  findById(id: string): Product | null {
    if (this.cache.has(id)) {
      console.log(`[CACHE] HIT for ${id}`);
      return this.cache.get(id) ?? null;
    }
    const product = this.inner.findById(id);
    this.cache.set(id, product);
    return product;
  }
}

// Decorator 2: Timing & logging
class LoggingProductRepository implements ProductRepository {
  constructor(private readonly inner: ProductRepository) {}

  findById(id: string): Product | null {
    const start = performance.now();
    const result = this.inner.findById(id);
    const ms = (performance.now() - start).toFixed(2);
    console.log(`[LOG] findById(${id}) finished in ${ms}ms`);
    return result;
  }
}

// Dynamic composition at startup
const repo: ProductRepository = new LoggingProductRepository(
  new CachingProductRepository(new PostgresProductRepository())
);

repo.findById("p-1"); // DB + CACHE MISS + LOG
repo.findById("p-1"); // CACHE HIT + LOG (no DB call)
```

```python [Python]
import time
from dataclasses import dataclass
from typing import Optional, Protocol


@dataclass(frozen=True)
class Product:
    id: str
    name: str


class ProductRepository(Protocol):
    def find_by_id(self, product_id: str) -> Optional[Product]: ...


class PostgresProductRepository:
    def find_by_id(self, product_id: str) -> Optional[Product]:
        print(f"[DB] SELECT * FROM products WHERE id = {product_id}")
        return Product(id=product_id, name="Mechanical Keyboard")


class CachingProductRepository:
    def __init__(self, inner: ProductRepository) -> None:
        self._inner = inner
        self._cache: dict[str, Optional[Product]] = {}

    def find_by_id(self, product_id: str) -> Optional[Product]:
        if product_id in self._cache:
            print(f"[CACHE] HIT for {product_id}")
            return self._cache[product_id]
        product = self._inner.find_by_id(product_id)
        self._cache[product_id] = product
        return product


class LoggingProductRepository:
    def __init__(self, inner: ProductRepository) -> None:
        self._inner = inner

    def find_by_id(self, product_id: str) -> Optional[Product]:
        start = time.perf_counter()
        result = self._inner.find_by_id(product_id)
        elapsed_ms = (time.perf_counter() - start) * 1000
        print(f"[LOG] find_by_id({product_id}) finished in {elapsed_ms:.2f}ms")
        return result
```

```go [Go]
package catalog

import (
	"fmt"
	"time"
)

type Product struct {
	ID   string
	Name string
}

type ProductRepository interface {
	FindByID(id string) *Product
}

type PostgresProductRepo struct{}

func (PostgresProductRepo) FindByID(id string) *Product {
	fmt.Printf("[DB] SELECT * FROM products WHERE id = %s\n", id)
	return &Product{ID: id, Name: "Mechanical Keyboard"}
}

type CachingRepo struct {
	inner ProductRepository
	cache map[string]*Product
}

func NewCachingRepo(inner ProductRepository) *CachingRepo {
	return &CachingRepo{inner: inner, cache: map[string]*Product{}}
}

func (c *CachingRepo) FindByID(id string) *Product {
	if p, ok := c.cache[id]; ok {
		fmt.Printf("[CACHE] HIT for %s\n", id)
		return p
	}
	p := c.inner.FindByID(id)
	c.cache[id] = p
	return p
}

type LoggingRepo struct {
	inner ProductRepository
}

func NewLoggingRepo(inner ProductRepository) *LoggingRepo {
	return &LoggingRepo{inner: inner}
}

func (l *LoggingRepo) FindByID(id string) *Product {
	start := time.Now()
	p := l.inner.FindByID(id)
	fmt.Printf("[LOG] FindByID(%s) took %v\n", id, time.Since(start))
	return p
}
```

```java [Java]
import java.util.HashMap;
import java.util.Map;

record Product(String id, String name) {}

interface ProductRepository {
    Product findById(String id);
}

class PostgresProductRepository implements ProductRepository {
    @Override
    public Product findById(String id) {
        System.out.println("[DB] SELECT * FROM products WHERE id = " + id);
        return new Product(id, "Mechanical Keyboard");
    }
}

class CachingProductRepository implements ProductRepository {
    private final ProductRepository inner;
    private final Map<String, Product> cache = new HashMap<>();

    CachingProductRepository(ProductRepository inner) {
        this.inner = inner;
    }

    @Override
    public Product findById(String id) {
        if (cache.containsKey(id)) {
            System.out.println("[CACHE] HIT for " + id);
            return cache.get(id);
        }
        Product product = inner.findById(id);
        cache.put(id, product);
        return product;
    }
}

class LoggingProductRepository implements ProductRepository {
    private final ProductRepository inner;

    LoggingProductRepository(ProductRepository inner) {
        this.inner = inner;
    }

    @Override
    public Product findById(String id) {
        long start = System.nanoTime();
        Product result = inner.findById(id);
        double ms = (System.nanoTime() - start) / 1_000_000.0;
        System.out.printf("[LOG] findById(%s) finished in %.2fms%n", id, ms);
        return result;
    }
}
```
::

::callout{icon="i-lucide-info" color="primary"}
**Naming note:** Syntactic `@Decorators` in TypeScript/NestJS or Python are a language metaprogramming feature. The GoF **Decorator** pattern is runtime object composition implementing the same interface—even though both share the idea of wrapping behavior.
::

## Where You See It in the Real World

- **Java I/O Streams:** `new BufferedReader(new InputStreamReader(new FileInputStream("file.txt")))`.
- **Go `io.Reader` & `http.Handler`:** `gzip.NewReader(io.LimitReader(resp.Body, maxBytes))` or logging/metrics wrappers around `http.Handler`.
- **HTTP Clients & Repositories:** Layering caching, exponential-backoff retries, and circuit breakers without touching the base client.

## When to Use It (and When Not To)

- **Use it** for **cross-cutting concerns** (caching, logging, retries, metrics, encryption) that you want to combine dynamically.
- **Skip it** if stacking 5–6 wrappers makes call order hard to trace or if you need to remove a middle layer dynamically.

## Practice Challenge

Add a third decorator **`RetryingProductRepository`** that retries up to 3 times on transient errors, and wire it right beneath `CachingProductRepository`.
