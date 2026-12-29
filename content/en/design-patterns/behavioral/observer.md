---
title: "Observer: Broadcast Changes to Multiple Subscribers Without Coupling the Publisher"
description: "Learn the Observer behavioral pattern from scratch by building a decoupled PaymentSucceeded domain event bus in TypeScript, Python, Go, and Java."
date: 2026-12-29
locale: en
category: design-patterns
subcategory: behavioral
order: 18
difficulty: beginner
tags: [design-patterns, behavioral, observer, events, reactivity]
image: /images/design-patterns/behavioral/observer.svg
---

**Observer** defines a **1-to-many subscription** mechanism: when one object (*Subject* / *Publisher*) changes state or emits an event, all registered subscribers (*Observers* / *Listeners*) are notified automatically without the publisher knowing their concrete classes.

::content-image{alt="Observer pattern diagram broadcasting PaymentSucceeded from PaymentEventBus to Email, Invoice, and Analytics listeners" src="/images/design-patterns/behavioral/observer.svg"}
::

## The Real Problem

In your backend, when `PaymentService.confirmPayment()` marks a payment as settled, several side effects must happen:
1. Send a PDF receipt email to the customer.
2. Issue a fiscal invoice.
3. Record revenue metrics in analytics.

### The Naive Approach (the Pain)

Injecting `Mailer`, `InvoiceService`, `AnalyticsService`, `SlackNotifier`, and `LoyaltyService` straight into `PaymentService`:

```ts
class PaymentService {
  confirmPayment(orderId: string, amount: number) {
    // core payment settlement...
    this.mailer.sendReceipt(orderId);
    this.invoiceService.issue(orderId, amount);
    this.analytics.trackRevenue(amount);
    // every new side effect forces editing and retesting PaymentService
  }
}
```

`PaymentService` violates Open/Closed and accumulates unrelated dependencies—unit testing a payment now requires mocking five side-effect services.

## The Pattern from Scratch

1. `PaymentService` simply emits a **`PaymentSucceeded`** domain event onto a `PaymentEventBus` (the *Subject*).
2. Each reaction (`EmailReceiptListener`, `InvoiceGenerator`, `AnalyticsTracker`) subscribes independently (`subscribe(...)`) and can unsubscribe cleanly.
3. Adding a new reaction (e.g., customer webhooks) never touches `PaymentService`.

## Multi-Language Implementation

::code-group
```ts [TypeScript]
interface PaymentSucceededEvent {
  orderId: string;
  amountCents: number;
  customerEmail: string;
}

type Listener<T> = (event: T) => void;

class EventBus<T> {
  private readonly listeners = new Set<Listener<T>>();

  subscribe(listener: Listener<T>): () => void {
    this.listeners.add(listener);
    // Returning an unsubscribe disposer prevents memory leaks (common in Vue/React)
    return () => this.listeners.delete(listener);
  }

  publish(event: T): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }
}

const paymentBus = new EventBus<PaymentSucceededEvent>();

const stopAnalytics = paymentBus.subscribe((e) => {
  console.log(`[Analytics] +$${(e.amountCents / 100).toFixed(2)} (order ${e.orderId})`);
});

paymentBus.subscribe((e) => {
  console.log(`[Email] Sending receipt to ${e.customerEmail}`);
});

paymentBus.publish({
  orderId: "ord_104",
  amountCents: 4900,
  customerEmail: "dev@example.com",
});

stopAnalytics(); // Clean teardown
```

```python [Python]
from collections.abc import Callable
from dataclasses import dataclass


@dataclass(frozen=True)
class PaymentSucceededEvent:
    order_id: str
    amount_cents: int
    customer_email: str


Listener = Callable[[PaymentSucceededEvent], None]


class PaymentEventBus:
    def __init__(self) -> None:
        self._listeners: list[Listener] = []

    def subscribe(self, listener: Listener) -> Callable[[], None]:
        self._listeners.append(listener)

        def unsubscribe() -> None:
            if listener in self._listeners:
                self._listeners.remove(listener)

        return unsubscribe

    def publish(self, event: PaymentSucceededEvent) -> None:
        for listener in list(self._listeners):
            listener(event)


bus = PaymentEventBus()
unsubscribe_email = bus.subscribe(
    lambda e: print(f"[Email] Receipt sent to {e.customer_email}")
)
bus.subscribe(
    lambda e: print(f"[Invoice] Issued for {e.order_id} (${e.amount_cents / 100:.2f})")
)

bus.publish(PaymentSucceededEvent("ord_104", 4900, "dev@example.com"))
unsubscribe_email()
```

```go [Go]
package main

import "fmt"

type PaymentSucceededEvent struct {
	OrderID       string
	AmountCents   int
	CustomerEmail string
}

type Listener func(PaymentSucceededEvent)

type PaymentEventBus struct {
	nextID    int
	listeners map[int]Listener
}

func NewPaymentEventBus() *PaymentEventBus {
	return &PaymentEventBus{listeners: make(map[int]Listener)}
}

func (b *PaymentEventBus) Subscribe(fn Listener) func() {
	id := b.nextID
	b.nextID++
	b.listeners[id] = fn
	return func() { delete(b.listeners, id) }
}

func (b *PaymentEventBus) Publish(event PaymentSucceededEvent) {
	for _, fn := range b.listeners {
		fn(event)
	}
}

func main() {
	bus := NewPaymentEventBus()

	unsub := bus.Subscribe(func(e PaymentSucceededEvent) {
		fmt.Printf("[Email] Sending receipt to %s\n", e.CustomerEmail)
	})
	bus.Subscribe(func(e PaymentSucceededEvent) {
		fmt.Printf("[Invoice] Generating invoice for %s\n", e.OrderID)
	})

	bus.Publish(PaymentSucceededEvent{OrderID: "ord_104", AmountCents: 4900, CustomerEmail: "dev@example.com"})
	unsub()
}
```

```java [Java]
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

record PaymentSucceededEvent(String orderId, int amountCents, String customerEmail) {}

@FunctionalInterface
interface PaymentObserver {
    void onPaymentSucceeded(PaymentSucceededEvent event);
}

class PaymentEventBus {
    private final List<PaymentObserver> observers = new CopyOnWriteArrayList<>();

    public Runnable subscribe(PaymentObserver observer) {
        observers.add(observer);
        return () -> observers.remove(observer);
    }

    public void publish(PaymentSucceededEvent event) {
        for (PaymentObserver observer : observers) {
            observer.onPaymentSucceeded(event);
        }
    }
}
```
::

## Where It Shows Up in Real Life

- **Vue 3 Reactivity (`ref`, `computed`, `watch`):** effects automatically subscribe to the reactive properties they read and re-run on mutation.
- **RxJS / Angular Signals:** `Observable.subscribe()` scales Observer into reactive streams.
- **Node.js `EventEmitter` & NestJS `@nestjs/event-emitter`:** decoupled in-process domain events inside modular monoliths.
- **Distributed Pub/Sub (Kafka, RabbitMQ, AWS SNS/SQS):** the durable, cross-service evolution of the same pattern.

## Senior Judgment: When to Use It (and When Not To)

::callout{color="warning" icon="i-lucide-alert-triangle"}
**Three classic Observer pitfalls in production:**
1. **Memory leaks:** forgetting to `unsubscribe()` when a component or worker shuts down keeps dead objects alive forever.
2. **Cascading failures:** if subscriber #2 throws inside `publish()`, subscriber #3 never runs unless you isolate errors with `try/catch` or async queues.
3. **Hidden control flow:** overusing events makes tracing execution via "Go to Definition" miserable. Use it for **decoupled side effects**, not core synchronous workflows.
::

**Use it when:**
- A domain milestone triggers multiple independent reactions that will evolve over time.

**Skip it when:**
- You need strict ordering, an atomic transaction, or an immediate return value from a single collaborator—use a direct injected interface instead.

## Practice Challenge

Update `EventBus.publish()` so that if one listener throws an error, it catches and logs the failure without stopping the remaining subscribers from receiving the event.
