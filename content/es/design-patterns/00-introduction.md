---
title: "Patrones de Diseño desde Cero: qué son, por qué importan y cómo estudiarlos"
description: "Guía introductoria a los patrones de diseño (GoF): bases OOP necesarias, las tres familias (creacionales, estructurales y de comportamiento) y cuándo evitar la sobre-ingeniería."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: foundations
order: 0
difficulty: beginner
tags: [design-patterns, oop, fundamentals, gof]
image: /images/design-patterns/overview.svg
---

Cuando empiezas a programar, casi todo cabe en un par de archivos: una función que lee datos, un `if` que decide qué hacer y otra función que devuelve el resultado. El problema aparece meses después, cuando ese proyecto crece, entra más gente al equipo y cada cambio pequeño rompe dos módulos distintos.

Los **patrones de diseño** nacen justo para ese momento. No son librerías que instalas con `npm` ni código que copias y pegas a ciegas; son **soluciones probadas a problemas de diseño que se repiten una y otra vez** en el desarrollo de software.

::content-image{alt="Mapa de las tres familias de patrones de diseño (GoF)" src="/images/design-patterns/overview.svg"}
::

## Por qué empezar por aquí en *Camino a Senior*

Antes de hablar de **Arquitectura Hexagonal**, **Clean Architecture**, **CQRS** o **DDD**, necesitas un vocabulario común. Cuando un senior dice:

> *"Envuelve el SDK de pagos con un Adapter, agrega un Decorator para el caché y dispara un evento con Observer al cerrar la orden."*

En una sola frase te describió una arquitectura completa sin escribir una línea de código. Si dominas los patrones de diseño fundamentales, el resto de los temas avanzados dejan de parecer magia negra y pasan a ser combinaciones lógicas de piezas conocidas.

## Las 4 bases mínimas antes de empezar

No necesitas saberlo todo para leer esta serie, pero sí tener claros cuatro conceptos de programación orientada a objetos (y su equivalente en lenguajes modernos como Go o TypeScript):

1. **Encapsulación:** Ocultar el estado interno de un objeto y exponer solo lo necesario. Si cualquiera puede mutar una propiedad crítica desde fuera, no puedes garantizar invariantes.
2. **Abstracción e Interfaces:** Definir *qué* hace un componente (el contrato) separado de *cómo* lo hace (la implementación).
3. **Polimorfismo:** Tratar implementaciones distintas de forma uniforme a través de un contrato común (`PaymentGateway.charge()`, sin importar si debajo está Culqi, Stripe o un mock de pruebas).
4. **Composición sobre herencia:** En lugar de crear árboles profundos de clases (`Animal → Mamifero → Perro → PerroPolicia`), combina objetos pequeños que colaboran entre sí. Casi todos los patrones de diseño se apoyan en esta idea.

::code-group
```ts [TypeScript]
// Depender de una interfaz (contrato) en lugar de una clase concreta
interface PaymentGateway {
  charge(amountCents: number): Promise<void>;
}

class CheckoutService {
  constructor(private readonly gateway: PaymentGateway) {}

  async pay(amountCents: number): Promise<void> {
    await this.gateway.charge(amountCents);
  }
}
```

```python [Python]
from typing import Protocol


class PaymentGateway(Protocol):
    def charge(self, amount_cents: int) -> None: ...


class CheckoutService:
    def __init__(self, gateway: PaymentGateway) -> None:
        self._gateway = gateway

    def pay(self, amount_cents: int) -> None:
        self._gateway.charge(amount_cents)
```

```go [Go]
package checkout

type PaymentGateway interface {
	Charge(amountCents int64) error
}

type Service struct {
	gateway PaymentGateway
}

func NewService(gateway PaymentGateway) *Service {
	return &Service{gateway: gateway}
}

func (s *Service) Pay(amountCents int64) error {
	return s.gateway.Charge(amountCents)
}
```

```java [Java]
interface PaymentGateway {
    void charge(long amountCents);
}

class CheckoutService {
    private final PaymentGateway gateway;

    CheckoutService(PaymentGateway gateway) {
        this.gateway = gateway;
    }

    void pay(long amountCents) {
        gateway.charge(amountCents);
    }
}
```
::

## Las 3 familias de patrones (Gang of Four)

En 1994, Erich Gamma, Richard Helm, Ralph Johnson y John Vlissides (*Gang of Four*) catalogaron 23 patrones clásicos agrupados según el tipo de problema que resuelven:

| Familia | Qué problema resuelve | Patrones incluidos |
| --- | --- | --- |
| **Creacionales (5)** | Cómo crear objetos sin acoplar el código a clases concretas | Singleton, Factory Method, Abstract Factory, Builder, Prototype |
| **Estructurales (7)** | Cómo combinar objetos y clases en estructuras más grandes y flexibles | Adapter, Bridge, Composite, Decorator, Facade, Flyweight, Proxy |
| **Comportamiento (11)** | Cómo repartir responsabilidades y comunicación entre objetos | Chain of Responsibility, Command, Iterator, Mediator, Memento, Observer, State, Strategy, Template Method, Visitor, Interpreter |

## El mayor error al aprender patrones: la sobre-ingeniería

::callout{icon="i-lucide-alert-triangle" color="warning"}
**Regla de oro:** Nunca empieces un archivo preguntándote *"¿qué patrón puedo meter aquí?"*. Empieza escribiendo el código más simple que resuelva el problema y refactoriza hacia un patrón **solo cuando el dolor sea real** (duplicación que crece, condicionales imposibles de mantener o necesidad concreta de extensibilidad).
::

Meter un `AbstractFactoryBuilderProxy` para una aplicación que solo tiene una implementación hoy no te hace más senior; hace que el equipo pierda el doble de tiempo leyendo el código.

Además, los patrones **no se ven igual en todos los lenguajes**:
- En **Java**, muchos patrones necesitan interfaces y clases auxiliares explícitas.
- En **TypeScript** o **Python**, funciones de primera clase, objetos literales o módulos reemplazan versiones verbosas de varios patrones.
- En **Go**, las interfaces implícitas y la composición de structs hacen que patrones como *Adapter*, *Decorator* o *Strategy* aparezcan de forma natural casi sin ceremonia.

En cada artículo de esta serie verás el mismo problema resuelto de forma idiomática en **TypeScript, Python, Go y Java**, junto con criterio práctico para saber cuándo usarlo y cuándo dejarlo pasar.

## Cómo recorrer esta serie

Te recomiendo seguir el orden secuencial usando los botones **Anterior / Siguiente** al pie de cada artículo (o desde la sección **Listas de lectura**):

1. **Bloque 1 — Patrones Creacionales:** empezamos por [Singleton](/es/articles/design-patterns/creational/singleton), seguimos con Factory Method, Abstract Factory, Builder y Prototype.
2. **Bloque 2 — Patrones Estructurales:** Adapter, Bridge, Composite, Decorator, Facade, Flyweight y Proxy.
3. **Bloque 3 — Patrones de Comportamiento:** desde Chain of Responsibility, Observer y Strategy hasta State, Command y Visitor.
4. **Cierre:** Guía rápida de decisión para distinguir patrones parecidos en entrevistas y proyectos reales.
