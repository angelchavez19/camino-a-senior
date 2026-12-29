---
title: "Mediator: Centralize Many-to-Many Communication Through One Coordinator"
description: "Learn the Mediator behavioral pattern from scratch by untangling cross-component coupling in a checkout flow using TypeScript, Python, Go, and Java."
date: 2026-12-29
locale: en
category: design-patterns
subcategory: behavioral
order: 16
difficulty: intermediate
tags: [design-patterns, behavioral, mediator, decoupling, frontend, architecture]
image: /images/design-patterns/behavioral/mediator.svg
---

**Mediator** eliminates chaotic many-to-many coupling by preventing components from calling each other directly and routing all collaboration through a single **coordinator object**.

::content-image{alt="Diagram comparing chaotic many-to-many mesh coupling without Mediator versus hub-and-spoke CheckoutMediator" src="/images/design-patterns/behavioral/mediator.svg"}
::

## The Real Problem

You are building a Checkout view with four components:
- `CouponInput` (promo code field),
- `ShippingSelector` (standard vs. store pickup),
- `SummaryPanel` (displays totals),
- `PayButton` (enabled only when total and shipping are valid).

Applying a coupon recalculates `SummaryPanel` and updates `PayButton`. Switching to store pickup removes shipping fees and invalidates shipping-only coupons.

### The Naive Approach (the Pain)

Every component holds direct references to the other three. With 4 components you already have 6 bidirectional edges; with 8 components you have 28. Worse, `CouponInput` can no longer be reused on another page because it drags `ShippingSelector`, `SummaryPanel`, and `PayButton` along with it.

## The Pattern from Scratch

1. No component (*Colleague*) talks to its siblings—each only holds a reference to **`Mediator`**.
2. When state changes inside a component, it simply reports: `mediator.notify(this, "COUPON_APPLIED")`.
3. All orchestration rules live in **`CheckoutMediator`**, which decides how the other components update.

## Multi-Language Implementation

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

// Single coordinator owning collaboration rules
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

## Where It Shows Up in Real Life

- **Frontend frameworks (Vue / React / Angular):** lifting state up to a parent container or store (Pinia/NgRx) that listens to child events and passes down props instead of siblings mutating each other.
- **Backend Use Cases / Application Services:** an `OrderCheckoutUseCase` coordinates `InventoryService`, `PaymentPort`, and `Mailer` so inventory never imports payment code.
- **Chat rooms & Air Traffic Control:** participants send messages to a room hub instead of managing peer-to-peer connections with every user.

## Senior Judgment: When to Use It (and When Not To)

::callout{color="warning" icon="i-lucide-alert-triangle"}
**Watch out for the God Object trap:** Left unchecked, a Mediator quietly absorbs every rule in the system and becomes a 1,500-line monster. Keep the Mediator strictly focused on *coordination* and delegate pricing or domain logic to dedicated services.
::

**Use it when:**
- Several components are tightly intertwined and you want to reuse them independently.
- Collaboration rules belong to the *overall workflow* (checkout) rather than any single widget.

**Skip it when:**
- Only two objects interact 1-to-1—inserting a mediator just adds indirection.
- **Mediator vs. Observer:** Observer broadcasts events blindly without knowing who listens; Mediator explicitly knows its colleagues and orchestrates bidirectional interactions.

## Practice Challenge

Add a rule to `CheckoutMediator`: if the user switches to `shipping.select("pickup")` while a shipping-only coupon (`FREESHIP`) is active, clear `coupon.code` and expose a warning notice on the mediator without editing `ShippingSelector`.
