---
title: "Iterator: Traverse Complex Collections Without Exposing Internal Storage"
description: "Learn the Iterator behavioral pattern from scratch by lazily traversing a cursor-paginated API in TypeScript, Python, Go, and Java."
date: 2026-12-29
locale: en
category: design-patterns
subcategory: behavioral
order: 15
difficulty: beginner
tags: [design-patterns, behavioral, iterator, pagination, generators]
image: /images/design-patterns/behavioral/iterator.svg
---

**Iterator** gives clients a uniform way to walk through elements of a collection—a tree, a graph, a paginated API, or a database cursor—**without exposing its internal storage or pagination mechanics**.

::content-image{alt="Iterator pattern diagram hiding cursor-based API pagination behind hasNext and next" src="/images/design-patterns/behavioral/iterator.svg"}
::

## The Real Problem

You are writing a service that exports all users from an external API into a CSV file. The API returns 100 users per page along with an opaque `nextCursor` (`cur_2`, `cur_3`, `null`).

### The Naive Approach (the Pain)

Putting the `cursor` loop, page buffering, and stop condition directly inside `ExportService`:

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

When a second service needs to sync users to a CRM and a third needs to scan for duplicate emails, every caller duplicates the exact same pagination boilerplate.

## The Pattern from Scratch

1. Move traversal state (`cursor`, current page index) into a dedicated **Iterator**.
2. Callers consume one item at a time (`for ... of`, `for ... in`, `while (it.hasNext())`) without caring whether records come from RAM, an HTTP API, or a database stream.
3. Multiple iterators can traverse the same source concurrently without interfering with each other.

## Multi-Language Implementation

::code-group
```ts [TypeScript]
interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

class PaginatedUserApi {
  private readonly pages: Record<string, Page<string>> = {
    p1: { items: ["ana@dev.io", "luis@dev.io"], nextCursor: "p2" },
    p2: { items: ["maria@dev.io", "carlos@dev.io"], nextCursor: "p3" },
    p3: { items: ["sofia@dev.io"], nextCursor: null },
  };

  fetchPage(cursor: string): Page<string> {
    return this.pages[cursor] ?? { items: [], nextCursor: null };
  }

  // TypeScript/JS integrates Iterator natively via Symbol.iterator and generators
  *[Symbol.iterator](): IterableIterator<string> {
    let cursor: string | null = "p1";
    while (cursor !== null) {
      const page = this.fetchPage(cursor);
      for (const user of page.items) {
        yield user; // Lazy: only fetches the next page when needed
      }
      cursor = page.nextCursor;
    }
  }
}

const usersApi = new PaginatedUserApi();

// Consumer knows nothing about cursors or pages
for (const email of usersApi) {
  console.log("Exporting:", email);
  if (email === "maria@dev.io") break; // Page p3 is never fetched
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

    # Idiomatic Python implements Iterator via __iter__ + yield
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
        break  # Lazy: p3 is never requested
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

// Idiomatic Go iterator (same shape as bufio.Scanner and sql.Rows)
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

> **Idiomatic note:** Modern languages build Iterator straight into the standard library (`Symbol.iterator` / `Symbol.asyncIterator` in JS/TS, `__iter__` + `yield` in Python, `iter.Seq` in Go 1.23+ or `sql.Rows.Next()`, and `Iterable<T>` in Java). Lean on language protocols instead of inventing custom parallel interfaces.

## Where It Shows Up in Real Life

- **Stripe / AWS SDKs:** async iterators (`for await (const invoice of stripe.invoices.list())`) stream thousands of paginated records with constant memory.
- **Database drivers (`sql.Rows` in Go, `pg-cursor` in Node, JDBC `ResultSet`):** stream rows lazily to avoid Out-Of-Memory crashes.
- **Trees and graphs:** DFS and BFS iterators walking the same node structure in different orders.

## Senior Judgment: When to Use It (and When Not To)

::callout{color="success" icon="i-lucide-check-circle"}
**Real production win:** A lazy iterator lets you stop at item #50 out of 10 million records without wasting bandwidth or RAM loading the remaining pages.
::

**Use it when:**
- You want to hide cursor pagination, tree traversal, or streaming I/O behind a clean loop.
- You need multiple traversal orders (forward, reverse, DFS, BFS) without bloating the collection class.

**Skip it when:**
- You just have an in-memory array of 50 items—arrays and slices are already iterable; wrapping them in a custom iterator adds noise.

## Practice Challenge

Build a lazy filtering iterator on top of `PaginatedUserApi` that yields only emails matching a target domain (e.g., `@dev.io`) without allocating an intermediate array.
