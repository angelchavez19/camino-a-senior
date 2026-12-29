---
title: "Iterator: recorre colecciones complejas sin exponer su estructura interna"
description: "Aprende el patrón Iterator desde cero recorriendo una API con paginación por cursor de forma perezosa (lazy) en TypeScript, Python, Go y Java."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: behavioral
order: 15
difficulty: beginner
tags: [design-patterns, behavioral, iterator, pagination, generators]
image: /images/design-patterns/behavioral/iterator.svg
---

**Iterator** proporciona una forma estándar de recorrer los elementos de una colección (un árbol, un grafo, una API paginada o un cursor de base de datos) **sin exponer cómo están almacenados ni cómo se obtienen internamente**.

::content-image{alt="Diagrama del patrón Iterator ocultando la paginación por cursor de una API detrás de hasNext y next" src="/images/design-patterns/behavioral/iterator.svg"}
::

## El problema real

Tienes un servicio que exporta todos los usuarios de una API externa hacia un archivo CSV. La API devuelve los usuarios en páginas de 100 registros con un `nextCursor` opaco (`cur_2`, `cur_3`, `null`).

### El enfoque ingenuo (el dolor)

Meter el bucle de `cursor`, `while (cursor !== null)`, manejo del buffer de página y condición de parada directamente dentro del `ExportService`:

```ts
let cursor: string | null = "start";
while (cursor !== null) {
  const page = api.fetchUsers(cursor);
  for (const user of page.items) {
    writeCsvRow(user);
  }
  cursor = page.nextCursor;
}
```

Ahora imagina que otro servicio necesita sincronizar usuarios con un CRM y un tercero necesita auditar correos duplicados. Todos terminan duplicando la lógica de cursores, límites y carga perezosa (*lazy fetching*).

## La idea del patrón desde cero

1. Extraes la mecánica de recorrido y el estado actual (`cursor`, índice del buffer) a un objeto **Iterator**.
2. El consumidor solo recorre elementos uno por uno (`for ... of`, `for ... in`, `while (it.hasNext())`) sin saber si vienen de un array en memoria, de una API paginada o de un stream de base de datos.
3. Además, puedes tener **múltiples iteradores activos** sobre la misma fuente al mismo tiempo sin pisarse el estado.

## Implementación en varios lenguajes

::code-group
```ts [TypeScript]
interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

// Simulamos una API paginada por cursor
class PaginatedUserApi {
  private readonly pages: Record<string, Page<string>> = {
    p1: { items: ["ana@dev.io", "luis@dev.io"], nextCursor: "p2" },
    p2: { items: ["maria@dev.io", "carlos@dev.io"], nextCursor: "p3" },
    p3: { items: ["sofia@dev.io"], nextCursor: null },
  };

  fetchPage(cursor: string): Page<string> {
    return this.pages[cursor] ?? { items: [], nextCursor: null };
  }

  // TypeScript/JS integra Iterator de forma nativa mediante Symbol.iterator y generadores
  *[Symbol.iterator](): IterableIterator<string> {
    let cursor: string | null = "p1";
    while (cursor !== null) {
      const page = this.fetchPage(cursor);
      for (const user of page.items) {
        yield user; // Lazy: solo pide la siguiente página cuando el consumidor la necesita
      }
      cursor = page.nextCursor;
    }
  }
}

const usersApi = new PaginatedUserApi();

// El cliente no sabe nada de cursores ni páginas
for (const email of usersApi) {
  console.log("Exporting:", email);
  if (email === "maria@dev.io") break; // Ni siquiera descarga p3
}
```

```python [Python]
from collections.abc import Iterator
from dataclasses import dataclass


@dataclass
class Page:
    items: list[str]
    next_cursor: str | None


class PaginatedUserApi:
    def __init__(self) -> None:
        self._pages = {
            "p1": Page(["ana@dev.io", "luis@dev.io"], "p2"),
            "p2": Page(["maria@dev.io", "carlos@dev.io"], "p3"),
            "p3": Page(["sofia@dev.io"], None),
        }

    def fetch_page(self, cursor: str) -> Page:
        return self._pages[cursor]

    # En Python, __iter__ + yield implementa el protocolo Iterator idiomáticamente
    def __iter__(self) -> Iterator[str]:
        cursor: str | None = "p1"
        while cursor is not None:
            page = self.fetch_page(cursor)
            yield from page.items
            cursor = page.next_cursor


api = PaginatedUserApi()
for email in api:
    print("Exporting:", email)
    if email == "maria@dev.io":
        break  # Lazy: p3 nunca se solicita
```

```go [Go]
package main

import "fmt"

type Page struct {
	Items      []string
	NextCursor string
}

type PaginatedUserAPI struct {
	pages map[string]Page
}

func (api *PaginatedUserAPI) FetchPage(cursor string) Page {
	return api.pages[cursor]
}

// Iterator clásico en Go (mismo estilo que bufio.Scanner y sql.Rows)
type UserIterator struct {
	api    *PaginatedUserAPI
	cursor string
	buffer []string
	index  int
}

func NewUserIterator(api *PaginatedUserAPI) *UserIterator {
	return &UserIterator{api: api, cursor: "p1", index: -1}
}

func (it *UserIterator) Next() bool {
	it.index++
	for it.index >= len(it.buffer) {
		if it.cursor == "" {
			return false
		}
		page := it.api.FetchPage(it.cursor)
		it.buffer = page.Items
		it.cursor = page.NextCursor
		it.index = 0
	}
	return true
}

func (it *UserIterator) Value() string {
	return it.buffer[it.index]
}

func main() {
	api := &PaginatedUserAPI{
		pages: map[string]Page{
			"p1": {Items: []string{"ana@dev.io", "luis@dev.io"}, NextCursor: "p2"},
			"p2": {Items: []string{"maria@dev.io"}, NextCursor: ""},
		},
	}

	it := NewUserIterator(api)
	for it.Next() {
		fmt.Println("Exporting:", it.Value())
	}
}
```

```java [Java]
import java.util.*;

record Page(List<String> items, String nextCursor) {}

class PaginatedUserApi implements Iterable<String> {
    private final Map<String, Page> pages = Map.of(
        "p1", new Page(List.of("ana@dev.io", "luis@dev.io"), "p2"),
        "p2", new Page(List.of("maria@dev.io", "carlos@dev.io"), "p3"),
        "p3", new Page(List.of("sofia@dev.io"), null)
    );

    @Override
    public Iterator<String> iterator() {
        return new Iterator<>() {
            private String cursor = "p1";
            private Iterator<String> currentBatch = Collections.emptyIterator();

            @Override
            public boolean hasNext() {
                while (!currentBatch.hasNext() && cursor != null) {
                    Page page = pages.get(cursor);
                    currentBatch = page.items().iterator();
                    cursor = page.nextCursor();
                }
                return currentBatch.hasNext();
            }

            @Override
            public String next() {
                if (!hasNext()) throw new NoSuchElementException();
                return currentBatch.next();
            }
        };
    }
}
```
::

> **Nota idiomática:** Hoy casi todos los lenguajes integran Iterator en su núcleo (`Symbol.iterator` / `Symbol.asyncIterator` en JS/TS, `__iter__` + `yield` en Python, `iter.Seq` en Go 1.23+ o el patrón `Next()/Scan()` de `sql.Rows`, e `Iterable<T>` en Java). Aprovéchalos en lugar de inventar interfaces manuales paralelas.

## Dónde aparece en el mundo real

- **AWS SDK / Stripe SDK (Node & Python):** `autoPagingEach()` y generadores asíncronos (`for await (const invoice of stripe.invoices.list())`) recorren miles de registros sin cargarlos todos en RAM.
- **Bases de datos (`sql.Rows` en Go, `pg-cursor` en Node, `ResultSet` en JDBC):** leen filas en streaming para evitar quedarse sin memoria (*OOM*).
- **Árboles y grafos:** iteradores DFS (*Depth-First*) y BFS (*Breadth-First*) sobre la misma estructura de nodos.

## Criterio Senior: cuándo usarlo y cuándo NO

::callout{color="success" icon="i-lucide-check-circle"}
**Ventaja real en producción:** un iterador perezoso (*lazy*) te permite detenerte en el elemento #50 de una fuente de 10 millones de registros sin desperdiciar ancho de banda ni RAM cargando las páginas restantes.
::

**Úsalo cuando:**
- Quieres ocultar paginación por cursor, árboles complejos o lectura en streaming detrás de un bucle limpio.
- Necesitas ofrecer distintas estrategias de recorrido (orden normal, inverso, DFS, BFS) sin inflar la clase de la colección.

**Evítalo cuando:**
- Tienes una lista simple en memoria de 50 elementos: un array o slice estándar ya es iterable; envolverlo en un iterador custom solo añade ruido.

## Mini-reto práctico

Implementa un segundo iterador sobre `PaginatedUserApi` que filtre únicamente los correos de un dominio específico (por ejemplo `@dev.io`) de forma perezosa, sin crear arrays intermedios en memoria.
