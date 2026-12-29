---
title: "Singleton: One Global Instance (and Why to Use It Carefully)"
description: "Learn the creational Singleton pattern from scratch with thread-safe TypeScript, Python, Go, and Java examples, testing pitfalls, and why Dependency Injection is often better."
date: 2026-12-29
locale: en
category: design-patterns
subcategory: creational
order: 1
difficulty: beginner
tags: [design-patterns, creational, singleton, di]
image: /images/design-patterns/creational/singleton.svg
---

**Singleton** is usually the very first design pattern developers learn—and also the most frequently overused. It solves two goals at once:

1. Ensure a class has **only one instance** across the entire process.
2. Provide a **global access point** to that instance.

::content-image{alt="Singleton pattern diagram" src="/images/design-patterns/creational/singleton.svg"}
::

## The Real Problem

Picture a backend with multiple services (`AuthService`, `BillingService`, `WorkerJob`) that all need to read runtime configuration or share a PostgreSQL connection pool.

If every service instantiates its own client or re-reads config files from disk:
- You waste memory and open dozens of separate database pools that exhaust connections.
- Different modules can end up seeing inconsistent runtime settings.

## The Naive Approach

```ts
// Each module instantiates its own copy: 3 separate pools for one app
const authConfig = new ConfigRegistry();
const billingConfig = new ConfigRegistry();
const workerConfig = new ConfigRegistry();
```

Nothing stops someone from accidentally calling `new ConfigRegistry()` twenty times across the codebase.

## How Singleton Works

To enforce a single instance:
1. Make the **constructor private** (or unexported) so external callers cannot instantiate it directly.
2. Store the unique instance in a private static (or package-level) variable.
3. Expose a static accessor (`getInstance()` / `GetInstance()`) that initializes the instance **once** (*lazy initialization*) and returns the exact same reference on every subsequent call.

## Multi-Language Implementation

Pay close attention to concurrency: in multi-threaded runtimes (**Go**, **Java**, **Python** with threads), a naive `if (instance == null)` check can create **two instances** if two threads enter at the exact same millisecond. Each language solves this idiomatically:

::code-group
```ts [TypeScript]
class ConfigRegistry {
  private static instance: ConfigRegistry | null = null;
  private readonly values = new Map<string, string>();

  // Private constructor prevents `new ConfigRegistry()` from outside
  private constructor() {
    this.values.set("APP_ENV", process.env.NODE_ENV ?? "development");
    this.values.set("DB_POOL_MAX", "10");
  }

  public static getInstance(): ConfigRegistry {
    if (!ConfigRegistry.instance) {
      ConfigRegistry.instance = new ConfigRegistry();
    }
    return ConfigRegistry.instance;
  }

  public get(key: string): string | undefined {
    return this.values.get(key);
  }
}

// Both references point to the exact same object in memory
const a = ConfigRegistry.getInstance();
const b = ConfigRegistry.getInstance();
console.log(a === b); // true
console.log(a.get("APP_ENV"));
```

```python [Python]
import os
import threading
from typing import Optional


class ConfigRegistry:
    _instance: Optional["ConfigRegistry"] = None
    _lock = threading.Lock()

    def __new__(cls) -> "ConfigRegistry":
        # Double-checked locking for thread safety
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    instance = super().__new__(cls)
                    instance._values = {
                        "APP_ENV": os.getenv("APP_ENV", "development"),
                        "DB_POOL_MAX": "10",
                    }
                    cls._instance = instance
        return cls._instance

    def get(self, key: str) -> Optional[str]:
        return self._values.get(key)


a = ConfigRegistry()
b = ConfigRegistry()
assert a is b  # Same instance in memory
```

```go [Go]
package config

import (
	"os"
	"sync"
)

type Registry struct {
	values map[string]string
}

var (
	instance *Registry
	once     sync.Once
)

// sync.Once guarantees thread-safe, exactly-once initialization
func GetInstance() *Registry {
	once.Do(func() {
		env := os.Getenv("APP_ENV")
		if env == "" {
			env = "development"
		}
		instance = &Registry{
			values: map[string]string{
				"APP_ENV":     env,
				"DB_POOL_MAX": "10",
			},
		}
	})
	return instance
}

func (r *Registry) Get(key string) string {
	return r.values[key]
}
```

```java [Java]
import java.util.Map;

public final class ConfigRegistry {
    private final Map<String, String> values;

    private ConfigRegistry() {
        String env = System.getenv().getOrDefault("APP_ENV", "development");
        this.values = Map.of(
            "APP_ENV", env,
            "DB_POOL_MAX", "10"
        );
    }

    // Initialization-on-demand holder: lazy and 100% thread-safe in the JVM
    private static class Holder {
        private static final ConfigRegistry INSTANCE = new ConfigRegistry();
    }

    public static ConfigRegistry getInstance() {
        return Holder.INSTANCE;
    }

    public String get(String key) {
        return values.get(key);
    }
}
```
::

## Where You See It in the Real World

- **Dependency Injection containers (NestJS, Spring, Angular):** Providers default to *singleton scope* managed by the container, without you hand-writing `getInstance()`.
- **ES Modules & Python modules:** Module top-level code executes once and is cached by the runtime, acting as a natural module-scoped singleton.
- **Infrastructure clients:** A PostgreSQL `Pool`, a Redis client, or a process-wide structured logger.

## Why Many Seniors Treat It as an Anti-Pattern

::callout{icon="i-lucide-alert-triangle" color="warning"}
**The hidden cost of Singleton:** it introduces **hidden global state**. When `BillingService` secretly calls `ConfigRegistry.getInstance()`, its constructor hides that dependency. Parallel unit tests can leak state into each other, and swapping in a test double becomes painful.
::

### When to Use It
- Truly process-wide, immutable or stateless infrastructure (startup configuration, process metrics).
- Small utilities without a DI container where one-time initialization matters (`sync.Once` in Go).

### When to Skip It (Better Alternative)
- For business services, repositories, and API clients: instantiate **one object in `main`** and pass it via constructor (**Dependency Injection**). You get the exact same single instance in production without hardcoding global static calls.

## Practice Challenge

Take `ConfigRegistry` in your language of choice and:
1. Refactor a `DatabaseService` to receive its configuration via constructor injection instead of calling `getInstance()` internally.
2. Write two isolated unit tests—one with `"production"` settings and one with `"test"` settings—verifying neither affects the other.
