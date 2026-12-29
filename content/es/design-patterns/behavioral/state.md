---
title: "State: elimina switches gigantes encapsulando cada estado y sus transiciones"
description: "Aprende el patrón State desde cero modelando el ciclo de vida de una orden (Draft → Pending → Paid → Cancelled) en TypeScript, Python, Go y Java."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: behavioral
order: 19
difficulty: intermediate
tags: [design-patterns, behavioral, state, finite-state-machine, domain-modeling]
image: /images/design-patterns/behavioral/state.svg
---

**State** permite que un objeto cambie su comportamiento cuando cambia su estado interno, como si cambiara de clase. En lugar de repetir `if/switch (this.status)` en todos los métodos, cada estado vive en su propia clase encargada de sus **reglas válidas y transiciones permitidas**.

::content-image{alt="Diagrama del patrón State mostrando transiciones Draft, Pending, Paid y Cancelled en una orden" src="/images/design-patterns/behavioral/state.svg"}
::

## El problema real

Modelas el ciclo de vida de una orden (`Order`) o un lead de CRM con cuatro estados: `Draft`, `Pending`, `Paid` y `Cancelled`:
- Solo una orden en `Draft` puede enviarse (`submit()` → `Pending`).
- Solo una orden en `Pending` puede pagarse (`pay()` → `Paid`) o cancelarse (`cancel()` → `Cancelled`).
- Una orden `Paid` **no** puede cancelarse directamente (requiere flujo de reembolso) ni pagarse dos veces.
- Una orden `Cancelled` es terminal: rechaza cualquier transición.

### El enfoque ingenuo (el dolor)

Repetir un `switch (this.status)` en `submit()`, `pay()`, `cancel()`, `addItem()`, `ship()`...:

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

Cuando agregas un quinto estado (`Shipped` o `Disputed`), tienes que buscar y actualizar todos los `switch` dispersos por la clase; olvidar uno introduce bugs silenciosos en producción (como cancelar un pedido que ya fue cobrado).

## La idea del patrón desde cero

1. Extraes una interfaz **`OrderState`** con todas las operaciones del ciclo de vida (`submit`, `pay`, `cancel`).
2. Creas una clase concreta por cada estado (`DraftState`, `PendingState`, `PaidState`, `CancelledState`). Cada una implementa únicamente lo que es válido en ese estado y lanza un error explícito en las transiciones prohibidas.
3. **`Order`** (el *Context*) delega cada operación a `this.state.pay(this)`, y el propio estado se encarga de invocar `order.transitionTo(new PaidState())`.

## Implementación en varios lenguajes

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

## Dónde aparece en el mundo real

- **Pasarelas de pago y órdenes (Stripe PaymentIntent):** `requires_payment_method → requires_confirmation → processing → succeeded / canceled`.
- **Conexiones TCP / WebSockets / Circuit Breakers:** un Circuit Breaker alterna entre `Closed`, `Open` y `HalfOpen`, cambiando totalmente cómo maneja cada petición entrante.
- **XState (JavaScript/TypeScript):** máquinas de estados finitos formales para flujos complejos de UI (wizards, autenticación MFA, reproductores de video).

## Criterio Senior: cuándo usarlo y cuándo NO

::callout{color="info" icon="i-lucide-lightbulb"}
**State vs. Strategy (la confusión clásica):** estructuralmente son casi idénticos (un Contexto delegando a una interfaz). La diferencia es la **intención y las transiciones**: en **Strategy**, el *cliente* elige un algoritmo independiente y las estrategias no se conocen entre sí; en **State**, el objeto **cambia de estado a sí mismo** siguiendo reglas de transición entre estados relacionados.
::

**Úsalo cuando:**
- Una entidad tiene 3 o más estados con comportamientos y reglas de transición claramente distintas.
- Quieres hacer imposible ejecutar una operación en un estado inválido.

**Evítalo cuando:**
- Solo tienes un booleano (`isActive: true/false`) o 2 estados triviales: crear clases de estado para un flag es sobre-ingeniería pura.

## Mini-reto práctico

Agrega un quinto estado **`RefundedState`** accesible únicamente mediante un método `refund()` desde `PaidState`, asegurando que ningún otro estado permita reembolsar.
