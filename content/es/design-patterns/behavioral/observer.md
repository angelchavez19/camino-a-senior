---
title: "Observer: notifica cambios a múltiples suscriptores sin acoplar el emisor"
description: "Aprende el patrón Observer desde cero construyendo un bus de eventos de dominio (PaymentSucceeded) en TypeScript, Python, Go y Java."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: behavioral
order: 18
difficulty: beginner
tags: [design-patterns, behavioral, observer, events, reactivity]
image: /images/design-patterns/behavioral/observer.svg
---

**Observer** define una relación de suscripción **1-a-muchos**: cuando un objeto (*Subject* o *Publisher*) cambia de estado o emite un evento, todos los suscriptores registrados (*Observers* / *Listeners*) reciben la notificación automáticamente, sin que el emisor necesite conocer sus clases concretas.

::content-image{alt="Diagrama del patrón Observer emitiendo PaymentSucceeded desde PaymentEventBus hacia Email, Invoice y Analytics" src="/images/design-patterns/behavioral/observer.svg"}
::

## El problema real

En tu backend, cuando `PaymentService.confirmPayment()` marca un pago como aprobado, deben ocurrir varias reacciones secundarias:
1. Enviar el recibo PDF por correo al cliente.
2. Emitir la factura electrónica en el módulo fiscal.
3. Registrar el ingreso en el panel de métricas.

### El enfoque ingenuo (el dolor)

Inyectar `Mailer`, `InvoiceService`, `AnalyticsService`, `SlackNotifier` y `LoyaltyPointsService` directamente en `PaymentService`:

```ts
class PaymentService {
  confirmPayment(orderId: string, amount: number) {
    // lógica crítica de pago...
    this.mailer.sendReceipt(orderId);
    this.invoiceService.issue(orderId, amount);
    this.analytics.trackRevenue(amount);
    // cada nuevo requerimiento obliga a editar y retestear PaymentService
  }
}
```

`PaymentService` viola el principio Abierto/Cerrado (*OCP*) y acumula dependencias que no tienen nada que ver con cobrar. Además, si quieres hacer tests unitarios del cobro, tienes que mockear 5 servicios periféricos.

## La idea del patrón desde cero

1. `PaymentService` solo publica un evento de dominio **`PaymentSucceeded`** en un `PaymentEventBus` (el *Subject*).
2. Cada reacción (`EmailReceiptListener`, `InvoiceGenerator`, `AnalyticsTracker`) se suscribe de forma independiente (`subscribe(...)`) y puede darse de baja (`unsubscribe(...)`).
3. Añadir una nueva reacción (por ejemplo, enviar un webhook a un cliente) no toca ni una línea de `PaymentService`.

## Implementación en varios lenguajes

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
    // Devolver una función de limpieza evita fugas de memoria (muy común en Vue/React)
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

stopAnalytics(); // Desuscripción limpia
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

## Dónde aparece en el mundo real

- **Vue 3 Reactivity (`ref`, `computed`, `watch`):** un sistema de Observers automático donde los efectos se suscriben a las propiedades reactivas que leen y se re-ejecutan al mutarlas.
- **RxJS / Signals (Angular):** `Observable.subscribe()` es Observer llevado al paradigma reactivo.
- **Node.js `EventEmitter` y NestJS `@nestjs/event-emitter`:** arquitectura orientada a eventos dentro de un monolito modular.
- **Sistemas distribuidos (Pub/Sub):** Kafka, RabbitMQ, AWS SNS/SQS son la versión distribuida y persistente de este mismo patrón.

## Criterio Senior: cuándo usarlo y cuándo NO

::callout{color="warning" icon="i-lucide-alert-triangle"}
**Tres trampas clásicas de Observer en producción:**
1. **Fugas de memoria (*memory leaks*):** si un componente se destruye sin llamar a `unsubscribe()`, queda retenido en el Subject para siempre.
2. **Fallos en cascada:** si el segundo suscriptor lanza una excepción dentro del bucle `publish()`, el tercero nunca se ejecuta a menos que aísles errores con `try/catch` o colas asíncronas.
3. **Flujo difícil de rastrear:** abusar de eventos para todo vuelve imposible seguir el código con "Go to Definition". Úsalo para **efectos secundarios desacoplados**, no para el flujo principal crítico.
::

**Úsalo cuando:**
- Un cambio de dominio debe disparar múltiples reacciones independientes que cambiarán o crecerán con el tiempo.

**Evítalo cuando:**
- Necesitas un orden estricto, transacción atómica garantizada o respuesta de retorno inmediata de un solo colaborador: ahí una llamada directa (o interfaz inyectada) es mucho más clara y segura.

## Mini-reto práctico

Modifica `EventBus.publish()` para capturar cualquier error lanzado por un suscriptor individual, registrarlo sin romper el bucle y garantizar que el resto de suscriptores sigan recibiendo el evento.
