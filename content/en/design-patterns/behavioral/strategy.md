---
title: "Strategy: Swap Algorithms at Runtime Without Rigid Conditionals"
description: "Learn the Strategy behavioral pattern from scratch by building interchangeable shipping calculators (idiomatic functions and classes) in TypeScript, Python, Go, and Java."
date: 2026-12-29
locale: en
category: design-patterns
subcategory: behavioral
order: 20
difficulty: beginner
tags: [design-patterns, behavioral, strategy, open-closed, clean-code]
image: /images/design-patterns/behavioral/strategy.svg
---

**Strategy** defines a family of interchangeable algorithms, encapsulates each one independently, and lets you select or swap them at runtime **without modifying the code that uses them**.

::content-image{alt="Strategy pattern diagram showing ShippingCheckout delegating pricing to StandardGround, ExpressAir, or LocalPickup" src="/images/design-patterns/behavioral/strategy.svg"}
::

## The Real Problem

Your e-commerce backend calculates shipping fees based on the user's chosen tier:
- **Standard ground:** `$4.00 + $1.20/kg`.
- **Express air:** `$12.00 + $3.50/kg` (+ remote zone surcharge).
- **Local store pickup:** `$0.00`.

Next quarter, product wants same-day courier, international customs rates, and VIP free shipping.

### The Naive Approach (the Pain)

Growing an endless `if/else` block inside `ShippingCheckout`:

```ts
function calculateShipping(type: string, weightKg: number, remoteZone: boolean): number {
  if (type === "standard") return 4 + weightKg * 1.2;
  if (type === "express") return 12 + weightKg * 3.5 + (remoteZone ? 8 : 0);
  if (type === "pickup") return 0;
  throw new Error("Unknown shipping method");
}
```

Every carrier change touches the central function, mixes unrelated dependencies (e.g., an external DHL HTTP client), and makes isolated unit tests messy.

## The Pattern from Scratch

1. Define a single **`ShippingStrategy`** contract (`calculate(pkg): number`).
2. Isolate each pricing rule (`StandardGround`, `ExpressAir`, `LocalPickup`) so it can evolve and be tested independently.
3. Inject the chosen strategy into **`ShippingCheckout`** (the *Context*), which simply executes `this.strategy(pkg)`.

## Multi-Language Implementation

::code-group
```ts [TypeScript]
interface Package {
  weightKg: number;
  remoteZone: boolean;
}

// In TS/JS, a single-method Strategy is cleanest as a plain function type
type ShippingStrategy = (pkg: Package) => number;

const standardGround: ShippingStrategy = (pkg) => 4 + pkg.weightKg * 1.2;

const expressAir: ShippingStrategy = (pkg) =>
  12 + pkg.weightKg * 3.5 + (pkg.remoteZone ? 8 : 0);

const localPickup: ShippingStrategy = () => 0;

class ShippingCheckout {
  constructor(private strategy: ShippingStrategy) {}

  setStrategy(strategy: ShippingStrategy): void {
    this.strategy = strategy;
  }

  quote(pkg: Package): number {
    return Number(this.strategy(pkg).toFixed(2));
  }
}

const pkg: Package = { weightKg: 3, remoteZone: true };
const checkout = new ShippingCheckout(standardGround);
console.log("Standard:", checkout.quote(pkg)); // 7.6

checkout.setStrategy(expressAir);
console.log("Express:", checkout.quote(pkg)); // 30.5

checkout.setStrategy(localPickup);
console.log("Pickup:", checkout.quote(pkg)); // 0
```

```python [Python]
from collections.abc import Callable
from dataclasses import dataclass


@dataclass(frozen=True)
class Package:
    weight_kg: float
    remote_zone: bool


ShippingStrategy = Callable[[Package], float]


def standard_ground(pkg: Package) -> float:
    return 4.0 + pkg.weight_kg * 1.2


def express_air(pkg: Package) -> float:
    surcharge = 8.0 if pkg.remote_zone else 0.0
    return 12.0 + pkg.weight_kg * 3.5 + surcharge


def local_pickup(_pkg: Package) -> float:
    return 0.0


class ShippingCheckout:
    def __init__(self, strategy: ShippingStrategy) -> None:
        self._strategy = strategy

    def set_strategy(self, strategy: ShippingStrategy) -> None:
        self._strategy = strategy

    def quote(self, pkg: Package) -> float:
        return round(self._strategy(pkg), 2)


pkg = Package(weight_kg=3.0, remote_zone=True)
checkout = ShippingCheckout(standard_ground)
print("Standard:", checkout.quote(pkg))  # 7.6
checkout.set_strategy(express_air)
print("Express:", checkout.quote(pkg))   # 30.5
```

```go [Go]
package main

import (
	"fmt"
	"math"
)

type Package struct {
	WeightKg   float64
	RemoteZone bool
}

// Function type as idiomatic Strategy in Go (just like sort.Slice)
type ShippingStrategy func(Package) float64

func StandardGround(p Package) float64 {
	return 4.0 + p.WeightKg*1.2
}

func ExpressAir(p Package) float64 {
	cost := 12.0 + p.WeightKg*3.5
	if p.RemoteZone {
		cost += 8.0
	}
	return cost
}

func LocalPickup(_ Package) float64 { return 0 }

type ShippingCheckout struct {
	strategy ShippingStrategy
}

func (c *ShippingCheckout) Quote(p Package) float64 {
	return math.Round(c.strategy(p)*100) / 100
}

func main() {
	pkg := Package{WeightKg: 3, RemoteZone: true}
	checkout := &ShippingCheckout{strategy: StandardGround}
	fmt.Println("Standard:", checkout.Quote(pkg))

	checkout.strategy = ExpressAir
	fmt.Println("Express:", checkout.Quote(pkg))
}
```

```java [Java]
record Package(double weightKg, boolean remoteZone) {}

@FunctionalInterface
interface ShippingStrategy {
    double calculate(Package pkg);
}

class StandardGroundStrategy implements ShippingStrategy {
    @Override
    public double calculate(Package pkg) {
        return 4.0 + pkg.weightKg() * 1.2;
    }
}

class ExpressAirStrategy implements ShippingStrategy {
    @Override
    public double calculate(Package pkg) {
        return 12.0 + pkg.weightKg() * 3.5 + (pkg.remoteZone() ? 8.0 : 0.0);
    }
}

class ShippingCheckout {
    private ShippingStrategy strategy;

    ShippingCheckout(ShippingStrategy strategy) { this.strategy = strategy; }
    public void setStrategy(ShippingStrategy strategy) { this.strategy = strategy; }

    public double quote(Package pkg) {
        return Math.round(strategy.calculate(pkg) * 100.0) / 100.0;
    }
}
```
::

> **Idiomatic note:** Strategy benefits enormously from first-class functions. If a strategy holds no state or external clients, pass a pure function `(pkg) => number`. Reach for classes only when each strategy needs dependency injection (e.g., an HTTP client for FedEx or DHL).

## Where It Shows Up in Real Life

- **Passport.js / NestJS Auth (`PassportStrategy`):** swap `JwtStrategy`, `GoogleOAuthStrategy`, and `LocalStrategy` cleanly.
- **Sorting & compression:** `Array.prototype.sort(compareFn)`, Java's `Comparator<T>`, Go's `sort.Slice`, HTTP compression (`gzip`, `brotli`, `zstd`).
- **Retry & pricing policies:** exponential backoff vs. fixed delay vs. jitter in HTTP clients.

## Senior Judgment: When to Use It (and When Not To)

::callout{color="success" icon="i-lucide-check-circle"}
**Strategy + Registry Map:** In REST APIs where the payload sends `"shippingMethod": "express"`, eliminate the last `if/else` by resolving the strategy from a `Map<string, ShippingStrategy>` wired at startup.
::

**Use it when:**
- Multiple variants of a rule or algorithm grow with business requirements or carry distinct external dependencies.
- You want isolated unit tests and Open/Closed extensibility.

**Skip it when:**
- Only one algorithm exists with no concrete sign of changing anytime soon (*YAGNI*).

## Practice Challenge

Build a `Map<string, ShippingStrategy>` registry that adds a **`vipFreeShipping`** strategy (free above `$50` order value, standard rate otherwise) and resolves strategies by string key with a clean error on unknown keys.
