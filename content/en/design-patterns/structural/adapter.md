---
title: "Adapter: Bridge Incompatible Interfaces Without Polluting Your Domain"
description: "Learn the structural Adapter pattern from scratch by wrapping a third-party payment SDK in TypeScript, Python, Go, and Java, plus its direct link to Hexagonal Architecture."
date: 2026-12-29
locale: en
category: design-patterns
subcategory: structural
order: 6
difficulty: beginner
tags: [design-patterns, structural, adapter, hexagonal]
image: /images/design-patterns/structural/adapter.svg
---

Whenever you integrate a third-party SDK, legacy module, or external API, its signature rarely matches what your domain expects. **Adapter** acts as a translator: it wraps the incompatible class and exposes the clean contract your application speaks.

::content-image{alt="Adapter pattern diagram wrapping an external payment SDK" src="/images/design-patterns/structural/adapter.svg"}
::

## The Real Problem

Your `CheckoutService` uses a clean domain interface: `charge(amountCents, cardToken)`. Tomorrow you need to integrate a real payment provider (like Culqi or Stripe) whose SDK expects `{ amount_in_minor_units, currency_code, source_id }` and returns proprietary strings like `"charge_succeeded"`.

## The Naive Approach

```ts
// ❌ Business logic is now married to vendor-specific field names and types
class CheckoutService {
  constructor(private readonly culqi: CulqiLegacySdk) {}

  pay(amountCents: number, token: string) {
    const res = this.culqi.makeCharge({
      amount_in_minor_units: amountCents,
      currency_code: "USD",
      source_id: token,
    });
    if (res.status_code !== "charge_succeeded") throw new Error("Payment failed");
  }
}
```

If you switch providers, upgrade a breaking SDK version, or want clean unit tests, you have to rewrite your core business logic.

## How Adapter Works

1. Your domain defines the interface that **fits your business** (`PaymentPort`).
2. You build a **`CulqiAdapter`** that implements `PaymentPort` and wraps `CulqiLegacySdk` via composition.
3. All translation (argument mapping, currency defaults, response parsing) stays **contained inside the Adapter**.

## Multi-Language Implementation

::code-group
```ts [TypeScript]
// 1. Domain contract
interface PaymentResult {
  transactionId: string;
  approved: boolean;
}

interface PaymentPort {
  charge(amountCents: number, cardToken: string): PaymentResult;
}

// 2. Third-party SDK (cannot be edited)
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

// 3. Adapter translates between both worlds
class CulqiAdapter implements PaymentPort {
  constructor(
    private readonly sdk: CulqiLegacySdk,
    private readonly currency = "USD"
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

// 4. Clean domain service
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
    def __init__(self, sdk: CulqiLegacySdk, currency: str = "USD") -> None:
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

// External SDK with incompatible signature
type CulqiLegacySdk struct{}

func (CulqiLegacySdk) MakeCharge(minorUnits int64, currency, sourceID string) (string, string) {
	return "chg_" + sourceID, "charge_succeeded"
}

// Adapter satisfies PaymentPort implicitly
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

## Direct Link to Hexagonal Architecture

::callout{icon="i-lucide-layers" color="primary"}
If you already read [Hexagonal Architecture](/articles/software-architectures/hexagonal-architecture/introduction), you just saw its core building block in action: `PaymentPort` is a **Driven Port**, and `CulqiAdapter` is the **Adapter** isolating your domain from external SDK quirks.
::

## Where You See It in the Real World

- **Storage libraries (Flydrive):** S3, Azure Blob, GCS, and local disk adapters behind one unified API.
- **Database drivers & ORMs:** PostgreSQL, MySQL, and SQLite adapters exposing one common connection contract.
- **Go stdlib:** `http.HandlerFunc` adapts a plain function to the `http.Handler` interface.

## When to Use It (and When Not To)

- **Use it** at system boundaries: third-party SDKs, legacy codebases, or swappable vendors (payments, email, queues, storage).
- **Skip it** between two classes **you own** in the same module—refactor the interface directly instead of adding an unnecessary translation layer.

## Practice Challenge

Implement a **`StripeAdapter`** for the same `PaymentPort` wrapping a `StripeSdk` that accepts decimal dollars (`amountDollars: number`) instead of cents, and verify `CheckoutService` works with both without modification.
