---
title: "Decorator: apila comportamientos dinámicamente sin explotar la herencia"
description: "Aprende el patrón estructural Decorator desde cero añadiendo caché y logging a un repositorio sin modificarlo en TypeScript, Python, Go y Java."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: structural
order: 9
difficulty: intermediate
tags: [design-patterns, structural, decorator, caching]
image: /images/design-patterns/structural/decorator.svg
---

**Decorator** te permite envolver un objeto dentro de otros objetos que implementan **exactamente la misma interfaz**, añadiendo responsabilidades extra (caché, logging, reintentos, métricas, compresión) **en tiempo de ejecución** y sin tocar la clase original.

::content-image{alt="Diagrama del patrón Decorator apilando logging y caché sobre un repositorio" src="/images/design-patterns/structural/decorator.svg"}
::

## El problema real

Tienes un `PostgresProductRepository` que consulta productos en base de datos. Con el tiempo el equipo te pide:
1. Guardar resultados frecuentes en caché (Redis / memoria).
2. Medir cuánto tarda cada consulta y registrar logs.
3. En tests o jobs batch, poder activar **solo logging sin caché**, o **caché sin logging**.

## El enfoque ingenuo

Si usas herencia terminas creando combinaciones rígidas (`CachedProductRepo`, `LoggedProductRepo`, `CachedAndLoggedProductRepo`), o metes lógica de caché y logs directamente dentro de `PostgresProductRepository` violando el Principio de Responsabilidad Única.

## La idea del patrón Decorator

Como una muñeca rusa (*matrioshka*):
1. `PostgresProductRepository` implementa `ProductRepository`.
2. `CachingProductRepository` **también implementa `ProductRepository`** y envuelve a otro `ProductRepository`.
3. `LoggingProductRepository` **también implementa `ProductRepository`** y envuelve a otro `ProductRepository`.
4. En el arranque de la app decides el orden y las capas:
   `new LoggingProductRepository(new CachingProductRepository(new PostgresProductRepository()))`.

## Implementación en varios lenguajes

::code-group
```ts [TypeScript]
interface Product {
  id: string;
  name: string;
}

interface ProductRepository {
  findById(id: string): Product | null;
}

// Implementación base (solo DB)
class PostgresProductRepository implements ProductRepository {
  findById(id: string): Product | null {
    console.log(`[DB] SELECT * FROM products WHERE id = ${id}`);
    return { id, name: "Mechanical Keyboard" };
  }
}

// Decorator 1: Caché en memoria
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

// Decorator 2: Logging de tiempos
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

// Composición dinámica en el arranque
const repo: ProductRepository = new LoggingProductRepository(
  new CachingProductRepository(new PostgresProductRepository())
);

repo.findById("p-1"); // DB + CACHE MISS + LOG
repo.findById("p-1"); // CACHE HIT + LOG (sin tocar DB)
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
**Ojo con el nombre:** Los `@Decorators` sintácticos de TypeScript/NestJS o Python son una característica del lenguaje (metaprogramación en tiempo de definición). El patrón GoF **Decorator** es composición dinámica de objetos con la misma interfaz en tiempo de ejecución — aunque comparten la idea de envolver comportamiento.
::

## Dónde lo ves en el mundo real

- **Java I/O Streams:** `new BufferedReader(new InputStreamReader(new FileInputStream("file.txt")))`.
- **Go `io.Reader` / `http.Handler`:** `gzip.NewReader(io.LimitReader(resp.Body, maxBytes))` o wrappers de logging/métricas sobre `http.Handler`.
- **Clientes HTTP y Repositorios:** añadir caché, retry con backoff exponencial y circuit breakers sin ensuciar el cliente base.

## Cuándo usarlo y cuándo NO

- **Úsalo** para **concerns transversales** (caching, logging, retries, métricas, encriptación) que quieras combinar libremente.
- **Evítalo** si el orden de 5 o 6 decoradores apilados se vuelve difícil de depurar o si necesitas quitar una capa intermedia dinámicamente.

## Mini-reto práctico

Agrega un tercer decorador **`RetryingProductRepository`** que reintente hasta 3 veces si `inner.findById()` lanza una excepción transitoria, y pruébalo apilado debajo de `CachingProductRepository`.
