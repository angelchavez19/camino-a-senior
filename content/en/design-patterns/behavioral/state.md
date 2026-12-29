---
title: "State: Eliminate Giant Switch Blocks by Encapsulating States and Transitions"
description: "Learn the State behavioral pattern from scratch by modeling an order lifecycle (Draft → Pending → Paid → Cancelled) in TypeScript, Python, Go, and Java."
date: 2026-12-29
locale: en
category: design-patterns
subcategory: behavioral
order: 19
difficulty: intermediate
tags: [design-patterns, behavioral, state, finite-state-machine, domain-modeling]
image: /images/design-patterns/behavioral/state.svg
---

**State** lets an object alter its behavior whenever its internal state changes—almost as if it changed its class. Instead of scattering `if/switch (this.status)` checks across every method, each state becomes a self-contained class responsible for its **valid behavior and allowed transitions**.

::content-image{alt="State pattern diagram modeling Draft, Pending, Paid, and Cancelled transitions on an Order" src="/images/design-patterns/behavioral/state.svg"}
::

## The Real Problem

You are modeling an `Order` (or CRM lead) with four lifecycle states: `Draft`, `Pending`, `Paid`, and `Cancelled`:
- Only a `Draft` order can be submitted (`submit()` → `Pending`).
- Only a `Pending` order can be paid (`pay()` → `Paid`) or cancelled (`cancel()` → `Cancelled`).
- A `Paid` order **cannot** be cancelled directly (it needs a refund workflow) nor paid twice.
- A `Cancelled` order is terminal: every transition fails.

### The Naive Approach (the Pain)

Repeating `switch (this.status)` inside `submit()`, `pay()`, `cancel()`, `addItem()`, `ship()`...:

```ts
class Order {
  status: "draft" | "pending" | "paid" | "cancelled" = "draft";

  pay() {
    if (this.status === "draft") throw new Error("Submit order first");
    if (this.status === "paid") throw new Error("Already paid");
    if (this.status === "cancelled") throw new Error("Cannot pay cancelled order");
    this.status = "paid";
  }

  cancel() {
    if (this.status === "paid") throw new Error("Use refund flow");
    if (this.status === "cancelled") throw new Error("Already cancelled");
    this.status = "cancelled";
  }
}
```

Adding a fifth state (`Shipped` or `Disputed`) forces you to hunt down every conditional across the class; missing one creates silent production bugs.

## The Pattern from Scratch

1. Define an **`OrderState`** interface declaring all lifecycle actions (`submit`, `pay`, `cancel`).
2. Implement one concrete class per state (`DraftState`, `PendingState`, `PaidState`, `CancelledState`). Each allows valid transitions and explicitly rejects invalid ones.
3. **`Order`** (the *Context*) delegates calls to `this.state.pay(this)`, and the active state transitions the context via `order.transitionTo(new PaidState())`.

## Multi-Language Implementation

::code-group
```ts [TypeScript]
interface OrderState {
  readonly name: string;
  submit(order: Order): void;
  pay(order: Order): void;
  cancel(order: Order): void;
}

class Order {
  private state: OrderState = new DraftState();

  transitionTo(next: OrderState): void {
    this.state = next;
  }

  get status(): string {
    return this.state.name;
  }

  submit(): void { this.state.submit(this); }
  pay(): void { this.state.pay(this); }
  cancel(): void { this.state.cancel(this); }
}

class DraftState implements OrderState {
  readonly name = "DRAFT";
  submit(order: Order): void { order.transitionTo(new PendingState()); }
  pay(): void { throw new Error("Cannot pay a draft order. Submit it first."); }
  cancel(order: Order): void { order.transitionTo(new CancelledState()); }
}

class PendingState implements OrderState {
  readonly name = "PENDING";
  submit(): void { throw new Error("Order is already submitted."); }
  pay(order: Order): void { order.transitionTo(new PaidState()); }
  cancel(order: Order): void { order.transitionTo(new CancelledState()); }
}

class PaidState implements OrderState {
  readonly name = "PAID";
  submit(): void { throw new Error("Order is already paid."); }
  pay(): void { throw new Error("Order was already paid."); }
  cancel(): void { throw new Error("Paid orders require the refund flow."); }
}

class CancelledState implements OrderState {
  readonly name = "CANCELLED";
  submit(): void { throw new Error("Cancelled order cannot be submitted."); }
  pay(): void { throw new Error("Cancelled order cannot be paid."); }
  cancel(): void { throw new Error("Order is already cancelled."); }
}

const order = new Order();
order.submit();
order.pay();
console.log(order.status); // PAID
// order.cancel(); -> Error: Paid orders require the refund flow.
```

```python [Python]
from abc import ABC, abstractmethod


class OrderState(ABC):
    name: str

    @abstractmethod
    def submit(self, order: "Order") -> None: ...
    @abstractmethod
    def pay(self, order: "Order") -> None: ...
    @abstractmethod
    def cancel(self, order: "Order") -> None: ...


class DraftState(OrderState):
    name = "DRAFT"

    def submit(self, order: "Order") -> None:
        order.transition_to(PendingState())

    def pay(self, order: "Order") -> None:
        raise ValueError("Submit order before paying.")

    def cancel(self, order: "Order") -> None:
        order.transition_to(CancelledState())


class PendingState(OrderState):
    name = "PENDING"

    def submit(self, order: "Order") -> None:
        raise ValueError("Order already submitted.")

    def pay(self, order: "Order") -> None:
        order.transition_to(PaidState())

    def cancel(self, order: "Order") -> None:
        order.transition_to(CancelledState())


class PaidState(OrderState):
    name = "PAID"

    def submit(self, order: "Order") -> None:
        raise ValueError("Order already paid.")

    def pay(self, order: "Order") -> None:
        raise ValueError("Order already paid.")

    def cancel(self, order: "Order") -> None:
        raise ValueError("Use refund flow for paid orders.")


class CancelledState(OrderState):
    name = "CANCELLED"

    def submit(self, order: "Order") -> None:
        raise ValueError("Order is cancelled.")

    def pay(self, order: "Order") -> None:
        raise ValueError("Order is cancelled.")

    def cancel(self, order: "Order") -> None:
        raise ValueError("Order is already cancelled.")


class Order:
    def __init__(self) -> None:
        self._state: OrderState = DraftState()

    def transition_to(self, state: OrderState) -> None:
        self._state = state

    @property
    def status(self) -> str:
        return self._state.name

    def submit(self) -> None: self._state.submit(self)
    def pay(self) -> None: self._state.pay(self)
    def cancel(self) -> None: self._state.cancel(self)


order = Order()
order.submit()
order.pay()
print(order.status)  # PAID
```

```go [Go]
package main

import (
	"errors"
	"fmt"
)

type OrderState interface {
	Name() string
	Submit(o *Order) error
	Pay(o *Order) error
	Cancel(o *Order) error
}

type Order struct {
	state OrderState
}

func NewOrder() *Order { return &Order{state: DraftState{}} }
func (o *Order) Status() string { return o.state.Name() }
func (o *Order) Submit() error  { return o.state.Submit(o) }
func (o *Order) Pay() error     { return o.state.Pay(o) }
func (o *Order) Cancel() error  { return o.state.Cancel(o) }

type DraftState struct{}
func (DraftState) Name() string { return "DRAFT" }
func (DraftState) Submit(o *Order) error { o.state = PendingState{}; return nil }
func (DraftState) Pay(*Order) error      { return errors.New("submit order before paying") }
func (DraftState) Cancel(o *Order) error { o.state = CancelledState{}; return nil }

type PendingState struct{}
func (PendingState) Name() string { return "PENDING" }
func (PendingState) Submit(*Order) error { return errors.New("already submitted") }
func (PendingState) Pay(o *Order) error    { o.state = PaidState{}; return nil }
func (PendingState) Cancel(o *Order) error { o.state = CancelledState{}; return nil }

type PaidState struct{}
func (PaidState) Name() string { return "PAID" }
func (PaidState) Submit(*Order) error { return errors.New("already paid") }
func (PaidState) Pay(*Order) error    { return errors.New("already paid") }
func (PaidState) Cancel(*Order) error { return errors.New("paid orders require refund flow") }

type CancelledState struct{}
func (CancelledState) Name() string { return "CANCELLED" }
func (CancelledState) Submit(*Order) error { return errors.New("order cancelled") }
func (CancelledState) Pay(*Order) error    { return errors.New("order cancelled") }
func (CancelledState) Cancel(*Order) error { return errors.New("already cancelled") }

func main() {
	order := NewOrder()
	_ = order.Submit()
	_ = order.Pay()
	fmt.Println("Status:", order.Status())
	fmt.Println("Cancel attempt:", order.Cancel())
}
```

```java [Java]
interface OrderState {
    String name();
    void submit(Order order);
    void pay(Order order);
    void cancel(Order order);
}

class Order {
    private OrderState state = new DraftState();
    void transitionTo(OrderState next) { this.state = next; }
    public String status() { return state.name(); }
    public void submit() { state.submit(this); }
    public void pay() { state.pay(this); }
    public void cancel() { state.cancel(this); }
}

class DraftState implements OrderState {
    public String name() { return "DRAFT"; }
    public void submit(Order o) { o.transitionTo(new PendingState()); }
    public void pay(Order o) { throw new IllegalStateException("Submit before paying"); }
    public void cancel(Order o) { o.transitionTo(new CancelledState()); }
}

class PendingState implements OrderState {
    public String name() { return "PENDING"; }
    public void submit(Order o) { throw new IllegalStateException("Already submitted"); }
    public void pay(Order o) { o.transitionTo(new PaidState()); }
    public void cancel(Order o) { o.transitionTo(new CancelledState()); }
}

class PaidState implements OrderState {
    public String name() { return "PAID"; }
    public void submit(Order o) { throw new IllegalStateException("Already paid"); }
    public void pay(Order o) { throw new IllegalStateException("Already paid"); }
    public void cancel(Order o) { throw new IllegalStateException("Use refund flow"); }
}

class CancelledState implements OrderState {
    public String name() { return "CANCELLED"; }
    public void submit(Order o) { throw new IllegalStateException("Cancelled"); }
    public void pay(Order o) { throw new IllegalStateException("Cancelled"); }
    public void cancel(Order o) { throw new IllegalStateException("Already cancelled"); }
}
```
::

## Where It Shows Up in Real Life

- **Stripe PaymentIntent lifecycles:** `requires_payment_method → requires_confirmation → processing → succeeded / canceled`.
- **Circuit Breakers & TCP Connections:** a Circuit Breaker cycles between `Closed`, `Open`, and `HalfOpen`, completely altering how incoming calls behave.
- **XState (JavaScript/TypeScript):** formal state machines for complex UI flows (multi-step wizards, MFA auth, video players).

## Senior Judgment: When to Use It (and When Not To)

::callout{color="info" icon="i-lucide-lightbulb"}
**State vs. Strategy (the classic interview question):** Structurally they look identical (a Context delegating to an interface). The difference is **intent and transitions**: in **Strategy**, the *caller* picks an independent algorithm and strategies know nothing about each other; in **State**, the object **transitions itself** between related lifecycle states.
::

**Use it when:**
- An entity has 3+ lifecycle states with distinct rules and transition constraints.
- You want invalid transitions to fail loudly by design.

**Skip it when:**
- You just have a boolean flag (`isActive: true/false`) or two trivial states—state classes would be pure over-engineering.

## Practice Challenge

Add a fifth **`RefundedState`** reachable only via a new `refund()` method on `PaidState`, ensuring every other state rejects refunds explicitly.
