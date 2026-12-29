---
title: "Guía de Decisión de Patrones de Diseño: comparativas reales y qué aprender después"
description: "Mapa definitivo para elegir el patrón de diseño correcto según el problema real, resolver las comparativas clásicas de entrevista y dar el salto a SOLID y Arquitectura Hexagonal."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: synthesis
order: 24
difficulty: intermediate
tags: [design-patterns, synthesis, decision-guide, architecture, senior-engineering]
image: /images/design-patterns/decision-guide.svg
---

Llegaste al artículo **25 de 25** de la ruta **Patrones de Diseño desde Cero**. Conocer los 23 patrones del catálogo GoF por separado es útil, pero el criterio senior aparece cuando eres capaz de **diagnosticar un problema real**, descartar patrones innecesarios y distinguir en segundos entre dos patrones que se parecen en el diagrama UML pero resuelven dolores distintos.

::content-image{alt="Brújula de decisión de patrones de diseño agrupada por fricción en creación, estructura y comportamiento" src="/images/design-patterns/decision-guide.svg"}
::

---

## 1. Tabla de decisión rápida: "Si tienes el problema X → considera Y"

Guarda esta tabla como referencia rápida cuando estés diseñando un módulo o haciendo code review:

| Dolor concreto en tu código | Patrón a considerar | Familia |
| --- | --- | --- |
| Constructores con 8 parámetros opcionales o pasos dependientes | [Builder](/es/articles/design-patterns/creational/builder) | Creacional |
| Quieres instanciar implementaciones distintas sin acoplarte a `new ConcreteClass()` | [Factory Method](/es/articles/design-patterns/creational/factory-method) | Creacional |
| Necesitas crear familias enteras de objetos compatibles entre sí (ej. AWS vs LocalStack) | [Abstract Factory](/es/articles/design-patterns/creational/abstract-factory) | Creacional |
| Clonar objetos ya configurados es más limpio que reconstruirlos desde cero | [Prototype](/es/articles/design-patterns/creational/prototype) | Creacional |
| Necesitas exactamente una instancia compartida (y no tienes contenedor DI) | [Singleton](/es/articles/design-patterns/creational/singleton) | Creacional |
| Un SDK externo tiene una interfaz incompatible con tu dominio | [Adapter](/es/articles/design-patterns/structural/adapter) | Estructural |
| Dos dimensiones independientes provocan explosión de subclases ($N \times M$) | [Bridge](/es/articles/design-patterns/structural/bridge) | Estructural |
| Quieres tratar elementos individuales y árboles jerárquicos por igual | [Composite](/es/articles/design-patterns/structural/composite) | Estructural |
| Quieres apilar caché, logging o retries dinámicamente sobre un servicio | [Decorator](/es/articles/design-patterns/structural/decorator) | Estructural |
| Un subsistema complejo (pago + stock + factura) necesita una puerta de entrada simple | [Facade](/es/articles/design-patterns/structural/facade) | Estructural |
| Cientos de miles de objetos idénticos están disparando el consumo de RAM | [Flyweight](/es/articles/design-patterns/structural/flyweight) | Estructural |
| Necesitas validar permisos, rate limit o lazy loading antes de tocar un servicio real | [Proxy](/es/articles/design-patterns/structural/proxy) | Estructural |
| Una petición debe pasar por filtros ordenados donde cualquiera puede cortar el flujo | [Chain of Responsibility](/es/articles/design-patterns/behavioral/chain-of-responsibility) | Comportamiento |
| Quieres encolar acciones, auditarlas o soportar Undo/Redo por operación inversa | [Command](/es/articles/design-patterns/behavioral/command) | Comportamiento |
| Necesitas recorrer una API paginada o árbol sin exponer cursores ni estructura interna | [Iterator](/es/articles/design-patterns/behavioral/iterator) | Comportamiento |
| Muchos componentes se referencian entre sí formando una malla caótica | [Mediator](/es/articles/design-patterns/behavioral/mediator) | Comportamiento |
| Necesitas checkpoints/rollback de estado sin romper encapsulación | [Memento](/es/articles/design-patterns/behavioral/memento) | Comportamiento |
| Un evento de dominio debe disparar reacciones desacopladas 1-a-muchos | [Observer](/es/articles/design-patterns/behavioral/observer) | Comportamiento |
| Una entidad cambia de comportamiento y transiciones válidas según su ciclo de vida | [State](/es/articles/design-patterns/behavioral/state) | Comportamiento |
| Quieres intercambiar algoritmos de cálculo en tiempo de ejecución | [Strategy](/es/articles/design-patterns/behavioral/strategy) | Comportamiento |
| Un flujo secuencial tiene orden fijo pero 1–2 pasos cambian por implementación | [Template Method](/es/articles/design-patterns/behavioral/template-method) | Comportamiento |
| Tienes un árbol de nodos estable y necesitas agregar operaciones nuevas sin tocarlos | [Visitor](/es/articles/design-patterns/behavioral/visitor) | Comportamiento |
| Necesitas evaluar un mini motor de reglas booleanas sin usar `eval()` | [Interpreter](/es/articles/design-patterns/behavioral/interpreter) | Comportamiento |

---

## 2. Comparativas de patrones que siempre se confunden

Estas son las 5 comparativas que más confusión generan en proyectos reales y entrevistas técnicas:

### A. Factory Method vs. Abstract Factory vs. Builder

- **Factory Method:** delega la creación de **un solo producto** (ej. elegir entre `EmailNotifier` o `SmsNotifier`).
- **Abstract Factory:** crea **familias coordinadas** de varios productos que deben encajar entre sí (ej. `StorageClient` + `QueueClient` de AWS o ambos de LocalStack).
- **Builder:** no decide *qué subclase* crear, sino *cómo ensamblar paso a paso* un objeto complejo con muchas opciones válidas (ej. un `HttpRequest` o `SqlQuery`).

### B. Adapter vs. Decorator vs. Proxy vs. Facade

Los cuatro envuelven otro objeto, pero su **intención** y su **interfaz** son completamente distintas:

| Patrón | ¿Cambia la interfaz? | Intención principal |
| --- | --- | --- |
| **Adapter** | **Sí** (traduce A → B) | Hacer compatibles dos interfaces que no fueron diseñadas juntas. |
| **Decorator** | **No** (misma interfaz) | **Sumar responsabilidades** apilables (logging + caché + retry) alrededor del servicio. |
| **Proxy** | **No** (misma interfaz) | **Controlar el acceso** al objeto real (RBAC, lazy loading, rate limit). Puede impedir que el objeto real llegue a ejecutarse. |
| **Facade** | **Sí** (simplifica N → 1) | Ocultar la complejidad de **múltiples clases** detrás de una API de alto nivel limpia. |

### C. Strategy vs. State vs. Template Method

- **Strategy:** el **cliente** inyecta el algoritmo elegido (`expressAir`, `localPickup`). Las estrategias no se conocen ni cambian unas a otras.
- **State:** el **propio objeto** transiciona de un estado a otro (`Draft → Pending → Paid`) y cada estado conoce qué transiciones permite o rechaza.
- **Template Method:** fija el **esqueleto del flujo** en una clase base (herencia o hooks) y solo deja personalizables pasos concretos internos; **Strategy** intercambia el algoritmo entero por composición.

### D. Observer vs. Mediator

- **Observer:** comunicación **1-a-muchos unidireccional**. El emisor publica `PaymentSucceeded` sin saber quién escucha ni qué hará cada suscriptor.
- **Mediator:** coordinación **muchos-a-muchos centralizada**. El mediador conoce explícitamente a los componentes (`CouponInput`, `ShippingSelector`, `PayButton`) y orquesta reglas cruzadas entre ellos.

### E. Command vs. Memento (para Undo/Redo)

- **Command:** guarda la **operación y su inversa** (óptimo en memoria para documentos pesados).
- **Memento:** guarda un **snapshot completo del estado** (más sencillo cuando calcular la operación inversa es complejo).

---

## 3. Checklist anti sobre-ingeniería (criterio Senior)

::callout{color="warning" icon="i-lucide-shield-alert"}
**Regla de oro:** los patrones de diseño son **destinos de refactorización**, no puntos de partida obligatorios. Un junior mete 6 patrones "por si acaso" el día 1; un senior escribe código directo y aplica el patrón exacto el día que aparece la segunda o tercera variación real.
::

Antes de introducir un patrón, hazte estas 4 preguntas:
1. **¿Ya existe una característica nativa del lenguaje que lo resuelve?** En TypeScript, Python y Go, una función pura reemplaza a `Strategy`, los generadores (`yield`) reemplazan a `Iterator`, y los módulos/DI reemplazan a `Singleton`.
2. **¿Cuántas variaciones reales existen hoy?** Si solo hay una implementación y ninguna certeza de una segunda en el roadmap, aplica **YAGNI**.
3. **¿El patrón reduce la complejidad total o solo la mueve a 8 archivos nuevos?** Si un colega tarda el doble en entender un flujo simple, el patrón sobra.
4. **¿Puedes nombrar el dolor exacto que elimina?** Si la respuesta es *"para que se vea más limpio"*, detente. Si la respuesta es *"para desacoplar mi dominio de Stripe y poder testear sin red"*, adelante con `Adapter`.

---

## 4. El siguiente paso en tu Camino a Senior

Dominar patrones de diseño no es el final: es el **vocabulario base** sobre el que se construye la arquitectura de software moderna. Mira cómo encajan directamente con el resto de la ruta:

1. **Principios SOLID:** explican *por qué* funcionan estos patrones (`Strategy` y `Decorator` materializan *Open/Closed*; `Adapter` y `Abstract Factory` materializan *Dependency Inversion*).
2. **Arquitectura Hexagonal (Ports & Adapters):** combina [Adapter](/es/articles/design-patterns/structural/adapter), [Facade](/es/articles/design-patterns/structural/facade), [Observer](/es/articles/design-patterns/behavioral/observer) y [Command](/es/articles/design-patterns/behavioral/command) para blindar tu lógica de negocio frente a frameworks, bases de datos y SDKs externos. Puedes continuar directamente con nuestra introducción:
   - 👉 [Arquitectura Hexagonal: introducción práctica](/es/articles/software-architectures/hexagonal-architecture/introduction)
3. **Domain-Driven Design (DDD) y Sistemas Distribuidos:** donde `State`, `Observer` (Domain Events), `Memento` (Snapshots en Event Sourcing) y `Command` (CQRS) pasan de patrones de clase a bloques arquitectónicos completos.

¡Felicidades por completar la **Ruta 01**! Ahora vuelve a uno de tus proyectos reales, detecta un único punto de dolor real y aplica el patrón más simple que lo resuelva.
