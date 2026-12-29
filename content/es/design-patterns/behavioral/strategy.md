---
title: "Strategy: intercambia algoritmos en tiempo de ejecución sin condicionales rígidos"
description: "Aprende el patrón Strategy desde cero calculando tarifas de envío intercambiables (clases y funciones idiomáticas) en TypeScript, Python, Go y Java."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: behavioral
order: 20
difficulty: beginner
tags: [design-patterns, behavioral, strategy, open-closed, clean-code]
image: /images/design-patterns/behavioral/strategy.svg
---

**Strategy** define una familia de algoritmos intercambiables, encapsula cada uno por separado y permite elegir o cambiar cuál usar en tiempo de ejecución **sin modificar el código que los invoca**.

::content-image{alt="Diagrama del patrón Strategy mostrando ShippingCheckout delegando el cálculo a StandardGround, ExpressAir o LocalPickup" src="/images/design-patterns/behavioral/strategy.svg"}
::

## El problema real

Tu e-commerce calcula el costo de envío según la modalidad elegida por el usuario:
- **Envío estándar:** `$4.00 + $1.20/kg`.
- **Envío express aéreo:** `$12.00 + $3.50/kg` (+ recargo de zona).
- **Recogida en tienda:** `$0.00`.

Pronto el área comercial agregará envío el mismo día, envío internacional con aranceles y envío gratis para socios VIP.

### El enfoque ingenuo (el dolor)

Crecer indefinidamente un `if/else` dentro de `ShippingCheckout`:

```ts
function calculateShipping(type: string, weightKg: number, remoteZone: boolean): number {
  if (type === "standard") return 4 + weightKg * 1.2;
  if (type === "express") return 12 + weightKg * 3.5 + (remoteZone ? 8 : 0);
  if (type === "pickup") return 0;
  throw new Error("Unknown shipping method");
}
```

Cada vez que cambia la tarifa de un courier o entra uno nuevo, tocas la función central, mezclas dependencias distintas (por ejemplo una API de DHL solo para envíos internacionales) y complicas las pruebas unitarias.

## La idea del patrón desde cero

1. Defines un contrato único **`ShippingStrategy`** (`calculate(pkg): number`).
2. Cada algoritmo vive en su propia unidad aislada (`StandardGround`, `ExpressAir`, `LocalPickup`), fácil de testear de forma independiente.
3. **`ShippingCheckout`** (el *Context*) recibe la estrategia por inyección y simplemente ejecuta `this.strategy.calculate(pkg)`.

## Implementación en varios lenguajes

::code-group
```ts [TypeScript]
interface Package {
  weightKg: number;
  remoteZone: boolean;
}

// En TS/JS, una estrategia de un solo método puede ser simplemente un tipo de función
type ShippingStrategy = (pkg: Package) => number;

const standardGround: ShippingStrategy = (pkg) => 4 + pkg.weightKg * 1.2;

const expressAir: ShippingStrategy = (pkg) =>
  12 + pkg.weightKg * 3.5 + (pkg.remoteZone ? 8 : 0);

const localPickup: ShippingStrategy = () => 0;

class ShippingCheckout {
  constructor(private strategy: ShippingStrategy) {}

  setStrategy(strategy: ShippingStrategy): void {
    this.strategy = strategy;
  }

  quote(pkg: Package): number {
    return Number(this.strategy(pkg).toFixed(2));
  }
}

const pkg: Package = { weightKg: 3, remoteZone: true };
const checkout = new ShippingCheckout(standardGround);
console.log("Standard:", checkout.quote(pkg)); // 7.6

checkout.setStrategy(expressAir);
console.log("Express:", checkout.quote(pkg)); // 30.5

checkout.setStrategy(localPickup);
console.log("Pickup:", checkout.quote(pkg)); // 0
```

```python [Python]
from collections.abc import Callable
from dataclasses import dataclass


@dataclass(frozen=True)
class Package:
    weight_kg: float
    remote_zone: bool


ShippingStrategy = Callable[[Package], float]


def standard_ground(pkg: Package) -> float:
    return 4.0 + pkg.weight_kg * 1.2


def express_air(pkg: Package) -> float:
    surcharge = 8.0 if pkg.remote_zone else 0.0
    return 12.0 + pkg.weight_kg * 3.5 + surcharge


def local_pickup(_pkg: Package) -> float:
    return 0.0


class ShippingCheckout:
    def __init__(self, strategy: ShippingStrategy) -> None:
        self._strategy = strategy

    def set_strategy(self, strategy: ShippingStrategy) -> None:
        self._strategy = strategy

    def quote(self, pkg: Package) -> float:
        return round(self._strategy(pkg), 2)


pkg = Package(weight_kg=3.0, remote_zone=True)
checkout = ShippingCheckout(standard_ground)
print("Standard:", checkout.quote(pkg))  # 7.6
checkout.set_strategy(express_air)
print("Express:", checkout.quote(pkg))   # 30.5
```

```go [Go]
package main

import (
	"fmt"
	"math"
)

type Package struct {
	WeightKg   float64
	RemoteZone bool
}

// Tipo función como Strategy idiomática en Go (mismo principio que sort.Slice)
type ShippingStrategy func(Package) float64

func StandardGround(p Package) float64 {
	return 4.0 + p.WeightKg*1.2
}

func ExpressAir(p Package) float64 {
	cost := 12.0 + p.WeightKg*3.5
	if p.RemoteZone {
		cost += 8.0
	}
	return cost
}

func LocalPickup(_ Package) float64 { return 0 }

type ShippingCheckout struct {
	strategy ShippingStrategy
}

func (c *ShippingCheckout) Quote(p Package) float64 {
	return math.Round(c.strategy(p)*100) / 100
}

func main() {
	pkg := Package{WeightKg: 3, RemoteZone: true}
	checkout := &ShippingCheckout{strategy: StandardGround}
	fmt.Println("Standard:", checkout.Quote(pkg))

	checkout.strategy = ExpressAir
	fmt.Println("Express:", checkout.Quote(pkg))
}
```

```java [Java]
record Package(double weightKg, boolean remoteZone) {}

@FunctionalInterface
interface ShippingStrategy {
    double calculate(Package pkg);
}

class StandardGroundStrategy implements ShippingStrategy {
    @Override
    public double calculate(Package pkg) {
        return 4.0 + pkg.weightKg() * 1.2;
    }
}

class ExpressAirStrategy implements ShippingStrategy {
    @Override
    public double calculate(Package pkg) {
        return 12.0 + pkg.weightKg() * 3.5 + (pkg.remoteZone() ? 8.0 : 0.0);
    }
}

class ShippingCheckout {
    private ShippingStrategy strategy;

    ShippingCheckout(ShippingStrategy strategy) { this.strategy = strategy; }
    public void setStrategy(ShippingStrategy strategy) { this.strategy = strategy; }

    public double quote(Package pkg) {
        return Math.round(strategy.calculate(pkg) * 100.0) / 100.0;
    }
}
```
::

> **Nota idiomática:** Strategy es probablemente el patrón que más se simplifica en lenguajes modernos. Si una estrategia no guarda estado ni dependencias externas, pásala como una **función pura** (`(pkg) => number`) o un diccionario de funciones (`Record<string, Strategy>`). Usa clases solo cuando cada estrategia necesite inyección de dependencias (por ejemplo un cliente HTTP hacia FedEx o DHL).

## Dónde aparece en el mundo real

- **Passport.js / NestJS Auth (`PassportStrategy`):** cambias entre `JwtStrategy`, `GoogleOAuthStrategy` o `LocalStrategy` sin reescribir el flujo de autenticación.
- **Ordenamiento y compresión:** `Array.prototype.sort(compareFn)`, `Comparator<T>` en Java, `sort.Slice` en Go, algoritmos de compresión (`gzip`, `brotli`, `zstd`).
- **Reglas de precios, descuentos y reintentos:** *exponential backoff* vs *fixed delay* vs *jitter* en clientes HTTP.

## Criterio Senior: cuándo usarlo y cuándo NO

::callout{color="success" icon="i-lucide-check-circle"}
**Strategy + Map/Registry:** en APIs reales donde el cliente envía `"shippingMethod": "express"` en el JSON, el último `if/else` de selección se reemplaza limpiamente por un `Map<string, ShippingStrategy>` registrado al iniciar la aplicación.
::

**Úsalo cuando:**
- Tienes varias variantes de una misma regla o algoritmo que crecen con el negocio o tienen dependencias diferentes.
- Quieres probar cada algoritmo de forma aislada y cumplir el principio Abierto/Cerrado (*OCP*).

**Evítalo cuando:**
- Solo existe una única forma de calcular algo y no hay señales reales de que vaya a cambiar pronto (*YAGNI*).

## Mini-reto práctico

Crea un `Map<string, ShippingStrategy>` que incluya una nueva estrategia **`vipFreeShipping`** (gratis si el pedido supera `$50`, o tarifa estándar si no) y resuelve la estrategia por nombre desde un string de entrada lanzando un error claro si el método no existe.
