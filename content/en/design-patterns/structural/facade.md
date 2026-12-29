---
title: "Facade: Simplify Complex Subsystems Behind One Clean Entry Point"
description: "Learn the structural Facade pattern from scratch by encapsulating a multi-service checkout workflow in TypeScript, Python, Go, and Java."
date: 2026-12-29
locale: en
category: design-patterns
subcategory: structural
order: 10
difficulty: beginner
tags: [design-patterns, structural, facade, clean-code]
image: /images/design-patterns/structural/facade.svg
---

When a business flow requires orchestrating four or five services in a strict sequence, forcing every controller or caller to coordinate those steps creates duplication and subtle bugs.

**Facade** exposes a **clean, high-level entry point** over a complex subsystem—making the common path effortless without preventing advanced callers from accessing the underlying services directly when needed.

::content-image{alt="Facade pattern diagram coordinating inventory, payment, invoicing, and email services" src="/images/design-patterns/structural/facade.svg"}
::

## The Real Problem

Completing an order (`POST /orders`) requires:
1. Reserving stock in `InventoryService`.
2. Charging the card in `PaymentGateway`.
3. Creating an invoice in `InvoiceGenerator`.
4. Sending the receipt in `EmailService`.

## The Naive Approach

```ts
// ❌ The HTTP controller knows too much and duplicates this sequence across Web, Mobile, and CLI
app.post("/orders", (req, res) => {
  inventory.reserve(req.body.sku, req.body.qty);
  const tx = payments.charge(req.body.total, req.body.token);
  const invoice = invoices.create(tx.id, req.body.total);
  mailer.sendReceipt(req.body.email, invoice.url);
  res.json({ orderId: invoice.id });
});
```

As soon as another entry point (webhook, CLI job, mobile API) also creates orders, those 4 calls get copy-pasted and drift out of sync.

## How Facade Works

Introduce a **`CheckoutFacade`** exposing a single cohesive method (`placeOrder(dto)`). Controllers depend only on the facade; subsystem orchestration lives in one testable place.

## Multi-Language Implementation

::code-group
```ts [TypeScript]
class InventoryService {
  reserve(sku: string, qty: number): void {
    console.log(`[INVENTORY] Reserved ${qty}x ${sku}`);
  }
}

class PaymentGateway {
  charge(amountCents: number): string {
    console.log(`[PAYMENT] Charged ${amountCents} cents`);
    return "tx_98765";
  }
}

class InvoiceGenerator {
  create(txId: string, amountCents: number): string {
    console.log(`[INVOICE] Created invoice for ${txId} (${amountCents})`);
    return `inv_${txId}`;
  }
}

class EmailService {
  sendReceipt(email: string, invoiceId: string): void {
    console.log(`[EMAIL] Sent receipt ${invoiceId} to ${email}`);
  }
}

interface PlaceOrderInput {
  sku: string;
  qty: number;
  amountCents: number;
  customerEmail: string;
}

class CheckoutFacade {
  constructor(
    private readonly inventory: InventoryService,
    private readonly payments: PaymentGateway,
    private readonly invoices: InvoiceGenerator,
    private readonly emails: EmailService
  ) {}

  public placeOrder(input: PlaceOrderInput): string {
    this.inventory.reserve(input.sku, input.qty);
    const txId = this.payments.charge(input.amountCents);
    const invoiceId = this.invoices.create(txId, input.amountCents);
    this.emails.sendReceipt(input.customerEmail, invoiceId);
    return invoiceId;
  }
}

const checkout = new CheckoutFacade(
  new InventoryService(),
  new PaymentGateway(),
  new InvoiceGenerator(),
  new EmailService()
);

checkout.placeOrder({
  sku: "KEYCAP-SET",
  qty: 1,
  amountCents: 6500,
  customerEmail: "ana@example.com",
});
```

```python [Python]
from dataclasses import dataclass


class InventoryService:
    def reserve(self, sku: str, qty: int) -> None:
        print(f"[INVENTORY] Reserved {qty}x {sku}")


class PaymentGateway:
    def charge(self, amount_cents: int) -> str:
        print(f"[PAYMENT] Charged {amount_cents} cents")
        return "tx_98765"


class InvoiceGenerator:
    def create(self, tx_id: str, amount_cents: int) -> str:
        print(f"[INVOICE] Created invoice for {tx_id} ({amount_cents})")
        return f"inv_{tx_id}"


class EmailService:
    def send_receipt(self, email: str, invoice_id: str) -> None:
        print(f"[EMAIL] Sent receipt {invoice_id} to {email}")


@dataclass(frozen=True)
class PlaceOrderInput:
    sku: str
    qty: int
    amount_cents: int
    customer_email: str


class CheckoutFacade:
    def __init__(
        self,
        inventory: InventoryService,
        payments: PaymentGateway,
        invoices: InvoiceGenerator,
        emails: EmailService,
    ) -> None:
        self._inventory = inventory
        self._payments = payments
        self._invoices = invoices
        self._emails = emails

    def place_order(self, data: PlaceOrderInput) -> str:
        self._inventory.reserve(data.sku, data.qty)
        tx_id = self._payments.charge(data.amount_cents)
        invoice_id = self._invoices.create(tx_id, data.amount_cents)
        self._emails.send_receipt(data.customer_email, invoice_id)
        return invoice_id
```

```go [Go]
package checkout

import "fmt"

type InventoryService struct{}
func (InventoryService) Reserve(sku string, qty int) {
	fmt.Printf("[INVENTORY] Reserved %dx %s\n", qty, sku)
}

type PaymentGateway struct{}
func (PaymentGateway) Charge(amountCents int64) string {
	fmt.Printf("[PAYMENT] Charged %d cents\n", amountCents)
	return "tx_98765"
}

type InvoiceGenerator struct{}
func (InvoiceGenerator) Create(txID string, amountCents int64) string {
	fmt.Printf("[INVOICE] Created invoice for %s (%d)\n", txID, amountCents)
	return "inv_" + txID
}

type EmailService struct{}
func (EmailService) SendReceipt(email, invoiceID string) {
	fmt.Printf("[EMAIL] Sent receipt %s to %s\n", invoiceID, email)
}

type PlaceOrderInput struct {
	SKU           string
	Qty           int
	AmountCents   int64
	CustomerEmail string
}

type Facade struct {
	inventory InventoryService
	payments  PaymentGateway
	invoices  InvoiceGenerator
	emails    EmailService
}

func NewFacade(inv InventoryService, pay PaymentGateway, invGen InvoiceGenerator, mail EmailService) *Facade {
	return &Facade{inventory: inv, payments: pay, invoices: invGen, emails: mail}
}

func (f *Facade) PlaceOrder(in PlaceOrderInput) string {
	f.inventory.Reserve(in.SKU, in.Qty)
	txID := f.payments.Charge(in.AmountCents)
	invoiceID := f.invoices.Create(txID, in.AmountCents)
	f.emails.SendReceipt(in.CustomerEmail, invoiceID)
	return invoiceID
}
```

```java [Java]
record PlaceOrderInput(String sku, int qty, long amountCents, String customerEmail) {}

class InventoryService {
    void reserve(String sku, int qty) {
        System.out.println("[INVENTORY] Reserved " + qty + "x " + sku);
    }
}

class PaymentGateway {
    String charge(long amountCents) {
        System.out.println("[PAYMENT] Charged " + amountCents + " cents");
        return "tx_98765";
    }
}

class InvoiceGenerator {
    String create(String txId, long amountCents) {
        System.out.println("[INVOICE] Created invoice for " + txId);
        return "inv_" + txId;
    }
}

class EmailService {
    void sendReceipt(String email, String invoiceId) {
        System.out.println("[EMAIL] Sent receipt " + invoiceId + " to " + email);
    }
}

class CheckoutFacade {
    private final InventoryService inventory;
    private final PaymentGateway payments;
    private final InvoiceGenerator invoices;
    private final EmailService emails;

    CheckoutFacade(InventoryService inventory, PaymentGateway payments,
                   InvoiceGenerator invoices, EmailService emails) {
        this.inventory = inventory;
        this.payments = payments;
        this.invoices = invoices;
        this.emails = emails;
    }

    String placeOrder(PlaceOrderInput input) {
        inventory.reserve(input.sku(), input.qty());
        String txId = payments.charge(input.amountCents());
        String invoiceId = invoices.create(txId, input.amountCents());
        emails.sendReceipt(input.customerEmail(), invoiceId);
        return invoiceId;
    }
}
```
::

## Where You See It in the Real World

- **Use Cases / Application Services:** In Clean & Hexagonal Architecture, `PlaceOrderUseCase` acts as a focused facade over repositories, payments, and messaging.
- **SDKs & Libraries:** `fetch()` / `axios` hide sockets, TLS, redirects, and header parsing; media wrappers expose `convertToMp4(file)`.
- **Vue Composables & React Hooks:** `useAuth()` hides store state, cookie refresh, and router redirects behind a tiny API.

## When to Use It (and When Not To)

::callout{icon="i-lucide-alert-triangle" color="warning"}
**Watch out for the God Object:** A facade should orchestrate one cohesive flow—not grow into a 40-method `AppManagerFacade` coupled to the whole company. Split large workflows into focused facades (`CheckoutFacade`, `OnboardingFacade`).
::

## Practice Challenge

Add rollback handling inside `CheckoutFacade`: if `payments.charge()` fails, call `inventory.release(sku, qty)` so reserved stock isn't stranded.
