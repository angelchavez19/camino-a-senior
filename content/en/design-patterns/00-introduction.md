---
title: "Design Patterns from Zero: What They Are, Why They Matter, and How to Study Them"
description: "Introductory guide to Gang of Four design patterns: core OOP foundations, the three families (creational, structural, behavioral), and how to avoid over-engineering."
date: 2026-12-29
locale: en
category: design-patterns
subcategory: foundations
order: 0
difficulty: beginner
tags: [design-patterns, oop, fundamentals, gof]
image: /images/design-patterns/overview.svg
---

When you start programming, almost everything fits in a couple of files: a function reads input, an `if` decides what to do, and another function returns the result. The pain starts months later, when the project grows, more teammates join, and every small change breaks two unrelated modules.

**Design patterns** exist for that exact stage. They are not libraries you install or boilerplate you copy blindly; they are **battle-tested blueprints for recurring software design problems**.

::content-image{alt="Roadmap of the three Gang of Four design pattern families" src="/images/design-patterns/overview.svg"}
::

## Why Start Here in *Camino a Senior*

Before diving into **Hexagonal Architecture**, **Clean Architecture**, **CQRS**, or **DDD**, you need a shared vocabulary. When a senior engineer says:

> *"Wrap the payment SDK with an Adapter, layer a Decorator for caching, and emit an Observer event when the order closes."*

In a single sentence, they described an entire module design without writing a line of code. Once you master foundational design patterns, advanced architectures stop feeling mysterious—they become clean combinations of familiar building blocks.

## The 4 Prerequisites Before You Begin

You do not need years of experience to follow this series, just four core object-oriented ideas (and how modern languages like Go or TypeScript express them):

1. **Encapsulation:** Hide internal state and expose only a clear surface. If external code can mutate internal fields arbitrarily, you cannot enforce invariants.
2. **Abstraction & Interfaces:** Separate *what* a component does (its contract) from *how* it does it (its implementation).
3. **Polymorphism:** Interact with multiple concrete implementations uniformly through a shared contract (`PaymentGateway.charge()`, regardless of whether Stripe, Culqi, or a test stub sits underneath).
4. **Composition over Inheritance:** Instead of deep class trees (`Animal → Mammal → Dog → PoliceDog`), assemble small collaborating objects. Nearly every design pattern builds on composition.

::code-group
```ts [TypeScript]
// Depend on a contract (interface) instead of a concrete class
interface PaymentGateway {
  charge(amountCents: number): Promise<void>;
}

class CheckoutService {
  constructor(private readonly gateway: PaymentGateway) {}

  async pay(amountCents: number): Promise<void> {
    await this.gateway.charge(amountCents);
  }
}
```

```python [Python]
from typing import Protocol


class PaymentGateway(Protocol):
    def charge(self, amount_cents: int) -> None: ...


class CheckoutService:
    def __init__(self, gateway: PaymentGateway) -> None:
        self._gateway = gateway

    def pay(self, amount_cents: int) -> None:
        self._gateway.charge(amount_cents)
```

```go [Go]
package checkout

type PaymentGateway interface {
	Charge(amountCents int64) error
}

type Service struct {
	gateway PaymentGateway
}

func NewService(gateway PaymentGateway) *Service {
	return &Service{gateway: gateway}
}

func (s *Service) Pay(amountCents int64) error {
	return s.gateway.Charge(amountCents)
}
```

```java [Java]
interface PaymentGateway {
    void charge(long amountCents);
}

class CheckoutService {
    private final PaymentGateway gateway;

    CheckoutService(PaymentGateway gateway) {
        this.gateway = gateway;
    }

    void pay(long amountCents) {
        gateway.charge(amountCents);
    }
}
```
::

## The 3 Pattern Families (Gang of Four)

In 1994, Erich Gamma, Richard Helm, Ralph Johnson, and John Vlissides (*Gang of Four*) cataloged 23 classic patterns grouped by the kind of design problem they solve:

| Family | Problem Space | Patterns Included |
| --- | --- | --- |
| **Creational (5)** | Creating objects without coupling callers to concrete classes | Singleton, Factory Method, Abstract Factory, Builder, Prototype |
| **Structural (7)** | Composing objects and classes into flexible larger structures | Adapter, Bridge, Composite, Decorator, Facade, Flyweight, Proxy |
| **Behavioral (11)** | Distributing responsibilities and communication between objects | Chain of Responsibility, Command, Iterator, Mediator, Memento, Observer, State, Strategy, Template Method, Visitor, Interpreter |

## The Biggest Trap: Over-Engineering

::callout{icon="i-lucide-alert-triangle" color="warning"}
**Golden rule:** Never open a new file asking *"which pattern can I squeeze in here?"*. Write the simplest clear code first, and refactor toward a pattern **only when the friction is real** (growing branching logic, painful duplication, or a genuine extensibility requirement).
::

Introducing an `AbstractFactoryBuilderProxy` when you only have one concrete implementation does not make code "senior"—it doubles the cognitive load for the team.

Also remember that patterns **adapt to each language**:
- **Java** often needs explicit interfaces and helper classes.
- **TypeScript** and **Python** frequently simplify classic patterns with first-class functions, modules, or protocols.
- **Go** embraces implicit interfaces and struct embedding, making *Adapter*, *Decorator*, and *Strategy* feel native with minimal boilerplate.

Every article in this series shows the exact same real-world scenario implemented idiomatically in **TypeScript, Python, Go, and Java**, along with honest senior trade-offs.

## How to Follow This Track

Follow the articles in order using the **Previous / Next** links at the bottom of each page (or via **Reading Lists**):

1. **Block 1 — Creational Patterns:** starting with [Singleton](/articles/design-patterns/creational/singleton), followed by Factory Method, Abstract Factory, Builder, and Prototype.
2. **Block 2 — Structural Patterns:** Adapter, Bridge, Composite, Decorator, Facade, Flyweight, and Proxy.
3. **Block 3 — Behavioral Patterns:** from Chain of Responsibility, Observer, and Strategy through State, Command, and Visitor.
4. **Wrap-up:** A practical Decision Guide to tell similar patterns apart in real systems and interviews.
