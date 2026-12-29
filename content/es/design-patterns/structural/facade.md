---
title: "Facade: simplifica subsistemas complejos detrás de una interfaz limpia"
description: "Aprende el patrón estructural Facade desde cero encapsulando un flujo real de checkout multi-servicio en TypeScript, Python, Go y Java."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: structural
order: 10
difficulty: beginner
tags: [design-patterns, structural, facade, clean-code]
image: /images/design-patterns/structural/facade.svg
---

Cuando una operación de negocio requiere coordinar cuatro o cinco servicios distintos en un orden exacto, obligar a cada controlador o consumidor a conocer todos esos pasos genera duplicación y errores sutiles.

**Facade** ofrece una **interfaz simplificada de alto nivel** que coordina un subsistema complejo detrás de una o dos llamadas claras, sin impedir que usuarios avanzados accedan directamente a los subsistemas si alguna vez lo necesitan.

::content-image{alt="Diagrama del patrón Facade coordinando inventario, pago, facturación y correo" src="/images/design-patterns/structural/facade.svg"}
::

## El problema real

Al cerrar una compra en tu aplicación, un endpoint HTTP (`POST /orders`) necesita:
1. Reservar stock en `InventoryService`.
2. Cobrar con `PaymentGateway`.
3. Generar la factura en `InvoiceGenerator`.
4. Enviar el comprobante por correo en `EmailService`.

## El enfoque ingenuo

```ts
// ❌ El controlador HTTP sabe demasiado y repite esta coreografía en cada canal (Web, Mobile, CLI)
app.post("/orders", (req, res) => {
  inventory.reserve(req.body.sku, req.body.qty);
  const tx = payments.charge(req.body.total, req.body.token);
  const invoice = invoices.create(tx.id, req.body.total);
  mailer.sendReceipt(req.body.email, invoice.url);
  res.json({ orderId: invoice.id });
});
```

Si luego agregas un webhook, una app móvil o un job que también crea órdenes, terminas duplicando esas 4 llamadas y olvidando algún paso en uno de los canales.

## La idea del patrón Facade

Creas un **`CheckoutFacade`** con un único punto de entrada (`placeOrder(dto)`). El controlador solo habla con la fachada; toda la orquestación del subsistema queda encapsulada en un solo lugar fácil de mantener y probar.

## Implementación en varios lenguajes

::code-group
```ts [TypeScript]
// Subsistemas independientes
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

// Facade: punto de entrada limpio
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

## Dónde lo ves en el mundo real

- **Casos de uso / Application Services:** en Clean y Hexagonal Architecture, un `PlaceOrderUseCase` actúa como fachada limpia sobre repositorios, pagos y notificaciones.
- **SDKs y librerías:** `fetch()` o `axios` son fachadas simples sobre sockets, DNS, TLS, headers y redirecciones; `FFmpeg` wrappers que exponen `convertToMp4(file)`.
- **Composables de Vue / Custom Hooks de React:** `useAuth()` encapsula store, cookies, refresh tokens y router detrás de una API mínima.

## Cuándo usarlo y cuándo NO

::callout{icon="i-lucide-alert-triangle" color="warning"}
**Cuidado con el God Object:** Una fachada debe **coordinar** un flujo cohesivo, no convertirse en un `AppManagerFacade` gigante con 40 métodos que conoce toda la empresa. Si crece demasiado, divídela en fachadas pequeñas por dominio (`CheckoutFacade`, `OnboardingFacade`).
::

## Mini-reto práctico

Agrega manejo de error compensatorio en `CheckoutFacade`: si `payments.charge()` falla, llama a `inventory.release(sku, qty)` para no dejar stock bloqueado.
