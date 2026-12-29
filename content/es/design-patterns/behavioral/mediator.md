---
title: "Mediator: centraliza la comunicación muchos-a-muchos en un coordinador"
description: "Aprende el patrón Mediator desde cero eliminando el acoplamiento cruzado entre módulos de un formulario de checkout en TypeScript, Python, Go y Java."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: behavioral
order: 16
difficulty: intermediate
tags: [design-patterns, behavioral, mediator, decoupling, frontend, architecture]
image: /images/design-patterns/behavioral/mediator.svg
---

**Mediator** reduce el acoplamiento caótico muchos-a-muchos haciendo que varios componentes dejen de hablarse directamente entre sí y se comuniquen únicamente a través de un **objeto mediador** central.

::content-image{alt="Diagrama comparando acoplamiento muchos-a-muchos sin Mediator frente a comunicación centralizada con CheckoutMediator" src="/images/design-patterns/behavioral/mediator.svg"}
::

## El problema real

Estás construyendo una pantalla de Checkout con cuatro componentes:
- `CouponInput` (código de descuento),
- `ShippingSelector` (envío estándar o express),
- `SummaryPanel` (muestra el total),
- `PayButton` (se habilita solo si el total es válido y hay método de envío).

Cada vez que cambia el cupón, hay que recalcular `SummaryPanel` y revisar `PayButton`. Si el usuario elige recogida en tienda, `ShippingSelector` deja de cobrar envío y desactiva ciertos cupones.

### El enfoque ingenuo (el dolor)

Cada componente guarda referencias directas a los otros tres. Con 4 componentes ya tienes hasta 6 conexiones cruzadas; con 8 componentes tienes 28. Además, intentar reutilizar `CouponInput` en otra pantalla es imposible porque trae arrastrado `ShippingSelector`, `SummaryPanel` y `PayButton`.

## La idea del patrón desde cero

1. Ningún componente (*Colleague*) conoce a sus hermanos: cada uno solo recibe una referencia al **`Mediator`**.
2. Cuando algo ocurre en un componente, simplemente avisa: `mediator.notify(this, "COUPON_APPLIED")`.
3. Toda la lógica de coordinación vive en un único lugar: **`CheckoutMediator`**, que decide cómo reaccionan los demás componentes.

## Implementación en varios lenguajes

::code-group
```ts [TypeScript]
type CheckoutEvent = "COUPON_APPLIED" | "SHIPPING_CHANGED";

interface Mediator {
  notify(sender: string, event: CheckoutEvent): void;
}

class CouponInput {
  code = "";
  constructor(private readonly mediator: Mediator) {}

  apply(code: string): void {
    this.code = code.trim().toUpperCase();
    this.mediator.notify("coupon", "COUPON_APPLIED");
  }
}

class ShippingSelector {
  method: "standard" | "pickup" = "standard";
  constructor(private readonly mediator: Mediator) {}

  select(method: "standard" | "pickup"): void {
    this.method = method;
    this.mediator.notify("shipping", "SHIPPING_CHANGED");
  }
}

class PayButton {
  enabled = false;
  label = "Pay";
}

// Coordinador central: único lugar que conoce las reglas entre componentes
class CheckoutMediator implements Mediator {
  coupon!: CouponInput;
  shipping!: ShippingSelector;
  payButton = new PayButton();
  private subtotal = 100;

  notify(_sender: string, _event: CheckoutEvent): void {
    const shippingCost = this.shipping.method === "pickup" ? 0 : 10;
    const discount = this.coupon.code === "SENIOR20" ? 20 : 0;
    const total = Math.max(0, this.subtotal + shippingCost - discount);

    this.payButton.enabled = total > 0;
    this.payButton.label = `Pay $${total}`;
  }
}

const mediator = new CheckoutMediator();
mediator.coupon = new CouponInput(mediator);
mediator.shipping = new ShippingSelector(mediator);

mediator.coupon.apply("SENIOR20");
console.log(mediator.payButton.label); // Pay $90
mediator.shipping.select("pickup");
console.log(mediator.payButton.label); // Pay $80
```

```python [Python]
from typing import Protocol


class Mediator(Protocol):
    def notify(self, sender: str, event: str) -> None: ...


class CouponInput:
    def __init__(self, mediator: Mediator) -> None:
        self._mediator = mediator
        self.code = ""

    def apply(self, code: str) -> None:
        self.code = code.strip().upper()
        self._mediator.notify("coupon", "COUPON_APPLIED")


class ShippingSelector:
    def __init__(self, mediator: Mediator) -> None:
        self._mediator = mediator
        self.method = "standard"

    def select(self, method: str) -> None:
        self.method = method
        self._mediator.notify("shipping", "SHIPPING_CHANGED")


class CheckoutMediator:
    def __init__(self, subtotal: int = 100) -> None:
        self.subtotal = subtotal
        self.coupon = CouponInput(self)
        self.shipping = ShippingSelector(self)
        self.pay_label = f"Pay ${subtotal + 10}"

    def notify(self, sender: str, event: str) -> None:
        shipping_cost = 0 if self.shipping.method == "pickup" else 10
        discount = 20 if self.coupon.code == "SENIOR20" else 0
        total = max(0, self.subtotal + shipping_cost - discount)
        self.pay_label = f"Pay ${total}"


checkout = CheckoutMediator()
checkout.coupon.apply("SENIOR20")
print(checkout.pay_label)  # Pay $90
checkout.shipping.select("pickup")
print(checkout.pay_label)  # Pay $80
```

```go [Go]
package main

import (
	"fmt"
	"strings"
)

type Mediator interface {
	Notify(sender, event string)
}

type CouponInput struct {
	mediator Mediator
	Code     string
}

func (c *CouponInput) Apply(code string) {
	c.Code = strings.ToUpper(strings.TrimSpace(code))
	c.mediator.Notify("coupon", "COUPON_APPLIED")
}

type ShippingSelector struct {
	mediator Mediator
	Method   string
}

func (s *ShippingSelector) Select(method string) {
	s.Method = method
	s.mediator.Notify("shipping", "SHIPPING_CHANGED")
}

type CheckoutMediator struct {
	Subtotal int
	Coupon   *CouponInput
	Shipping *ShippingSelector
	PayLabel string
}

func NewCheckoutMediator(subtotal int) *CheckoutMediator {
	m := &CheckoutMediator{Subtotal: subtotal}
	m.Coupon = &CouponInput{mediator: m}
	m.Shipping = &ShippingSelector{mediator: m, Method: "standard"}
	m.Notify("init", "INIT")
	return m
}

func (m *CheckoutMediator) Notify(_, _ string) {
	shippingCost := 10
	if m.Shipping.Method == "pickup" {
		shippingCost = 0
	}
	discount := 0
	if m.Coupon.Code == "SENIOR20" {
		discount = 20
	}
	total := max(0, m.Subtotal+shippingCost-discount)
	m.PayLabel = fmt.Sprintf("Pay $%d", total)
}

func main() {
	m := NewCheckoutMediator(100)
	m.Coupon.Apply("SENIOR20")
	fmt.Println(m.PayLabel) // Pay $90
	m.Shipping.Select("pickup")
	fmt.Println(m.PayLabel) // Pay $80
}
```

```java [Java]
interface Mediator {
    void notify(String sender, String event);
}

class CouponInput {
    private final Mediator mediator;
    private String code = "";

    CouponInput(Mediator mediator) { this.mediator = mediator; }
    public String code() { return code; }

    public void apply(String code) {
        this.code = code.trim().toUpperCase();
        mediator.notify("coupon", "COUPON_APPLIED");
    }
}

class ShippingSelector {
    private final Mediator mediator;
    private String method = "standard";

    ShippingSelector(Mediator mediator) { this.mediator = mediator; }
    public String method() { return method; }

    public void select(String method) {
        this.method = method;
        mediator.notify("shipping", "SHIPPING_CHANGED");
    }
}

class CheckoutMediator implements Mediator {
    final CouponInput coupon = new CouponInput(this);
    final ShippingSelector shipping = new ShippingSelector(this);
    private final int subtotal = 100;
    private String payLabel = "Pay $110";

    @Override
    public void notify(String sender, String event) {
        int shippingCost = "pickup".equals(shipping.method()) ? 0 : 10;
        int discount = "SENIOR20".equals(coupon.code()) ? 20 : 0;
        payLabel = "Pay $" + Math.max(0, subtotal + shippingCost - discount);
    }

    public String payLabel() { return payLabel; }
}
```
::

## Dónde aparece en el mundo real

- **Frontend (Vue / React / Angular):** un componente padre (o store Pinia/NgRx) que coordina varios inputs hijos recibiendo eventos (`@update`) y devolviendo `props` en lugar de que los hijos muten el estado de sus hermanos.
- **Controladores y Casos de Uso en Backend:** un `OrderCheckoutUseCase` coordina `InventoryService`, `PaymentPort` y `Mailer` sin que inventario conozca a pagos.
- **MediatR (.NET) / Message Brokers / Salas de Chat:** una sala de chat actúa como mediador entre usuarios conectados; ninguno mantiene sockets directos con los demás.

## Criterio Senior: cuándo usarlo y cuándo NO

::callout{color="warning" icon="i-lucide-alert-triangle"}
**El gran riesgo del Mediator — el God Object:** si no pones límites, el Mediator termina acumulando toda la lógica de negocio de la aplicación en una clase monstruosa de 1,500 líneas. Mantén el Mediator enfocado en *orquestación* y delega las reglas de cálculo a servicios o entidades de dominio.
::

**Úsalo cuando:**
- Tienes un grupo de componentes altamente interdependientes que quieres desacoplar para reutilizarlos por separado.
- La regla de colaboración pertenece al *flujo completo* (el checkout) y no a un botón o input individual.

**Evítalo cuando:**
- Solo hay una relación simple 1-a-1 entre dos objetos: meter un mediador en medio es indirección innecesaria.
- **Mediator vs. Observer:** en Observer el emisor solo difunde un evento sin saber quién escucha ni qué harán; en Mediator el coordinador conoce explícitamente a sus colegas y orquesta un flujo bidireccional concreto.

## Mini-reto práctico

Agrega una regla al `CheckoutMediator`: si el usuario elige `shipping.select("pickup")` y tenía aplicado un cupón exclusivo de envío (`FREESHIP`), el mediador debe limpiar `coupon.code` y mostrar un mensaje de aviso en el estado del checkout sin modificar la clase `ShippingSelector`.
