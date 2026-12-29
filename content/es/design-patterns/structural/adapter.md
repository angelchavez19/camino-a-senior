---
title: "Adapter: conecta interfaces incompatibles sin contaminar tu dominio"
description: "Aprende el patrón estructural Adapter desde cero envolviendo una pasarela de pagos externa en TypeScript, Python, Go y Java, y su relación directa con Arquitectura Hexagonal."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: structural
order: 6
difficulty: beginner
tags: [design-patterns, structural, adapter, hexagonal]
image: /images/design-patterns/structural/adapter.svg
---

Cuando integras un SDK de terceros, una librería legacy o una API externa, casi nunca tiene la firma ni los tipos que tu dominio espera. **Adapter** actúa como un traductor intermedio: envuelve la clase incompatible y expone la interfaz exacta que tu aplicación necesita.

::content-image{alt="Diagrama del patrón Adapter envolviendo un SDK de pagos externo" src="/images/design-patterns/structural/adapter.svg"}
::

## El problema real

Tu `CheckoutService` trabaja con un contrato propio y limpio: `charge(amountCents, cardToken)`. Mañana debes integrar un proveedor real de pagos (como Culqi o Stripe) cuyo SDK tiene otra firma: espera un objeto `{ amount_in_minor_units, currency_code, source_id }` y devuelve códigos propietarios como `"charge_succeeded"`.

## El enfoque ingenuo

```ts
// ❌ El dominio queda acoplado a nombres y tipos de un proveedor externo
class CheckoutService {
  constructor(private readonly culqi: CulqiLegacySdk) {}

  pay(amountCents: number, token: string) {
    const res = this.culqi.makeCharge({
      amount_in_minor_units: amountCents,
      currency_code: "PEN",
      source_id: token,
    });
    if (res.status_code !== "charge_succeeded") throw new Error("Payment failed");
  }
}
```

Si mañana cambias de pasarela, actualizan la versión mayor del SDK o quieres testear `CheckoutService` sin tocar la librería externa, tienes que reescribir tu lógica de negocio.

## La idea del patrón Adapter

1. Tu dominio define la interfaz que **le conviene a tu negocio** (`PaymentPort`).
2. Creas un **`CulqiAdapter`** que implementa `PaymentPort` y recibe `CulqiLegacySdk` por composición.
3. Toda la traducción (nombres de campos, moneda, manejo de errores y códigos de respuesta) vive **encerrada dentro del Adapter**.

## Implementación en varios lenguajes

::code-group
```ts [TypeScript]
// 1. Contrato esperado por tu dominio
interface PaymentResult {
  transactionId: string;
  approved: boolean;
}

interface PaymentPort {
  charge(amountCents: number, cardToken: string): PaymentResult;
}

// 2. SDK externo (no puedes modificarlo)
class CulqiLegacySdk {
  makeCharge(payload: {
    amount_in_minor_units: number;
    currency_code: string;
    source_id: string;
  }): { id: string; status_code: string } {
    return {
      id: `chg_${payload.source_id}`,
      status_code: "charge_succeeded",
    };
  }
}

// 3. Adapter: traduce entre ambos mundos
class CulqiAdapter implements PaymentPort {
  constructor(
    private readonly sdk: CulqiLegacySdk,
    private readonly currency = "PEN"
  ) {}

  public charge(amountCents: number, cardToken: string): PaymentResult {
    const raw = this.sdk.makeCharge({
      amount_in_minor_units: amountCents,
      currency_code: this.currency,
      source_id: cardToken,
    });
    return {
      transactionId: raw.id,
      approved: raw.status_code === "charge_succeeded",
    };
  }
}

// 4. Dominio 100% limpio
class CheckoutService {
  constructor(private readonly payments: PaymentPort) {}

  public completeOrder(amountCents: number, token: string): string {
    const result = this.payments.charge(amountCents, token);
    if (!result.approved) throw new Error("Payment declined");
    return result.transactionId;
  }
}

const checkout = new CheckoutService(new CulqiAdapter(new CulqiLegacySdk()));
console.log(checkout.completeOrder(4990, "tok_live_123"));
```

```python [Python]
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class PaymentResult:
    transaction_id: str
    approved: bool


class PaymentPort(Protocol):
    def charge(self, amount_cents: int, card_token: str) -> PaymentResult: ...


class CulqiLegacySdk:
    def make_charge(self, payload: dict) -> dict:
        return {
            "id": f"chg_{payload['source_id']}",
            "status_code": "charge_succeeded",
        }


class CulqiAdapter:
    def __init__(self, sdk: CulqiLegacySdk, currency: str = "PEN") -> None:
        self._sdk = sdk
        self._currency = currency

    def charge(self, amount_cents: int, card_token: str) -> PaymentResult:
        raw = self._sdk.make_charge(
            {
                "amount_in_minor_units": amount_cents,
                "currency_code": self._currency,
                "source_id": card_token,
            }
        )
        return PaymentResult(
            transaction_id=raw["id"],
            approved=raw["status_code"] == "charge_succeeded",
        )


class CheckoutService:
    def __init__(self, payments: PaymentPort) -> None:
        self._payments = payments

    def complete_order(self, amount_cents: int, token: str) -> str:
        result = self._payments.charge(amount_cents, token)
        if not result.approved:
            raise RuntimeError("Payment declined")
        return result.transaction_id
```

```go [Go]
package payments

import "errors"

type PaymentResult struct {
	TransactionID string
	Approved      bool
}

type PaymentPort interface {
	Charge(amountCents int64, cardToken string) PaymentResult
}

// SDK externo con firma distinta
type CulqiLegacySdk struct{}

func (CulqiLegacySdk) MakeCharge(minorUnits int64, currency, sourceID string) (string, string) {
	return "chg_" + sourceID, "charge_succeeded"
}

// Adapter: satisface PaymentPort implícitamente
type CulqiAdapter struct {
	sdk      *CulqiLegacySdk
	currency string
}

func NewCulqiAdapter(sdk *CulqiLegacySdk, currency string) *CulqiAdapter {
	return &CulqiAdapter{sdk: sdk, currency: currency}
}

func (a *CulqiAdapter) Charge(amountCents int64, cardToken string) PaymentResult {
	id, status := a.sdk.MakeCharge(amountCents, a.currency, cardToken)
	return PaymentResult{
		TransactionID: id,
		Approved:      status == "charge_succeeded",
	}
}

type CheckoutService struct {
	payments PaymentPort
}

func (c *CheckoutService) CompleteOrder(amountCents int64, token string) (string, error) {
	res := c.payments.Charge(amountCents, token)
	if !res.Approved {
		return "", errors.New("payment declined")
	}
	return res.TransactionID, nil
}
```

```java [Java]
record PaymentResult(String transactionId, boolean approved) {}

interface PaymentPort {
    PaymentResult charge(long amountCents, String cardToken);
}

class CulqiLegacySdk {
    String[] makeCharge(long minorUnits, String currency, String sourceId) {
        return new String[] { "chg_" + sourceId, "charge_succeeded" };
    }
}

class CulqiAdapter implements PaymentPort {
    private final CulqiLegacySdk sdk;
    private final String currency;

    CulqiAdapter(CulqiLegacySdk sdk, String currency) {
        this.sdk = sdk;
        this.currency = currency;
    }

    @Override
    public PaymentResult charge(long amountCents, String cardToken) {
        String[] raw = sdk.makeCharge(amountCents, currency, cardToken);
        return new PaymentResult(raw[0], "charge_succeeded".equals(raw[1]));
    }
}
```
::

## Conexión directa con Arquitectura Hexagonal

::callout{icon="i-lucide-layers" color="primary"}
Si ya leíste el artículo de [Arquitectura Hexagonal](/es/articles/software-architectures/hexagonal-architecture/introduction), aquí acabas de ver su pieza central en código real: `PaymentPort` es un **Driven Port** y `CulqiAdapter` es el **Adapter** que aísla tu dominio del SDK externo.
::

## Dónde lo ves en el mundo real

- **Librerías de almacenamiento (Flydrive / Storage):** adaptadores para S3, Azure Blob, GCS y disco local detrás de una sola interfaz.
- **ORMs y drivers:** adaptadores de PostgreSQL, MySQL y SQLite detrás de un mismo contrato de conexión.
- **Go estándar:** `http.HandlerFunc` adapta una función normal al contrato `http.Handler`.

## Cuándo usarlo y cuándo NO

- **Úsalo** al integrar librerías externas, APIs legacy o proveedores que podrían cambiar (pagos, correo, storage, colas).
- **Evítalo** entre dos clases que **tú mismo controlas** dentro del mismo módulo: si puedes refactorizar la interfaz directamente, hazlo en lugar de agregar una capa traductora innecesaria.

## Mini-reto práctico

Escribe un **`StripeAdapter`** que implemente el mismo `PaymentPort` envolviendo un `StripeSdk` cuya firma recibe el monto en dólares decimales (`amountDollars: number`) en lugar de centavos. Comprueba que `CheckoutService` funciona con ambos sin cambiar una línea.
