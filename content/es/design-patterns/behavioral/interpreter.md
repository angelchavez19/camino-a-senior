---
title: "Interpreter: evalúa gramáticas y reglas pequeñas mediante un árbol de expresiones"
description: "Aprende el patrón Interpreter desde cero construyendo un motor ligero de reglas para feature flags en TypeScript, Python, Go y Java (y cuándo cambiar a un parser real)."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: behavioral
order: 23
difficulty: advanced
tags: [design-patterns, behavioral, interpreter, dsl, rules-engine]
image: /images/design-patterns/behavioral/interpreter.svg
---

**Interpreter** define una representación para una **gramática pequeña** (un mini lenguaje o motor de reglas) modelando cada regla como un nodo de un **árbol de expresiones** (*AST*) que se evalúa recursivamente contra un `Context`.

::content-image{alt="Diagrama del patrón Interpreter evaluando una regla de feature flag (role == admin OR beta == true) AND country == PE" src="/images/design-patterns/behavioral/interpreter.svg"}
::

## El problema real

Tu aplicación SaaS maneja **feature flags** y reglas de acceso configurables como:
- *"Habilitar el nuevo dashboard si `(role == admin OR beta == true) AND country == PE`"*
- *"Permitir descarga masiva si `role == admin AND NOT suspended == true`"*

Quieres evaluar combinaciones dinámicas de estas reglas en tiempo de ejecución sobre los atributos del usuario (`UserClaims`), sin hardcodear cada nueva combinación en código ni usar `eval()` (que abriría una vulnerabilidad crítica de ejecución remota de código).

## La idea del patrón desde cero

El patrón se apoya en la misma idea recursiva de **Composite**, pero orientada a evaluar expresiones:

1. **Interfaz `Expression`:** declara un único método `interpret(context): boolean`.
2. **Expresiones Terminales (hojas):** evalúan condiciones atómicas directamente contra el contexto, por ejemplo `EqualsExpr("country", "PE")`.
3. **Expresiones No Terminales (ramas):** combinan sub-expresiones con lógica recursiva (`AndExpr(left, right)`, `OrExpr(left, right)`, `NotExpr(expr)`).

## Implementación en varios lenguajes

::code-group
```ts [TypeScript]
type UserClaims = Record<string, string>;

interface Expression {
  interpret(ctx: UserClaims): boolean;
}

// Expresión terminal
class EqualsExpr implements Expression {
  constructor(private readonly key: string, private readonly expected: string) {}

  interpret(ctx: UserClaims): boolean {
    return ctx[this.key] === this.expected;
  }
}

// Expresiones no terminales
class AndExpr implements Expression {
  constructor(private readonly left: Expression, private readonly right: Expression) {}
  interpret(ctx: UserClaims): boolean {
    return this.left.interpret(ctx) && this.right.interpret(ctx);
  }
}

class OrExpr implements Expression {
  constructor(private readonly left: Expression, private readonly right: Expression) {}
  interpret(ctx: UserClaims): boolean {
    return this.left.interpret(ctx) || this.right.interpret(ctx);
  }
}

class NotExpr implements Expression {
  constructor(private readonly expr: Expression) {}
  interpret(ctx: UserClaims): boolean {
    return !this.expr.interpret(ctx);
  }
}

// Regla: (role == admin OR beta == true) AND country == PE
const canAccessNewDashboard = new AndExpr(
  new OrExpr(new EqualsExpr("role", "admin"), new EqualsExpr("beta", "true")),
  new EqualsExpr("country", "PE"),
);

console.log(canAccessNewDashboard.interpret({ role: "admin", country: "PE", beta: "false" })); // true
console.log(canAccessNewDashboard.interpret({ role: "user", country: "PE", beta: "false" }));  // false
```

```python [Python]
from abc import ABC, abstractmethod


class Expression(ABC):
    @abstractmethod
    def interpret(self, ctx: dict[str, str]) -> bool: ...


class EqualsExpr(Expression):
    def __init__(self, key: str, expected: str) -> None:
        self._key = key
        self._expected = expected

    def interpret(self, ctx: dict[str, str]) -> bool:
        return ctx.get(self._key) == self._expected


class AndExpr(Expression):
    def __init__(self, left: Expression, right: Expression) -> None:
        self._left = left
        self._right = right

    def interpret(self, ctx: dict[str, str]) -> bool:
        return self._left.interpret(ctx) and self._right.interpret(ctx)


class OrExpr(Expression):
    def __init__(self, left: Expression, right: Expression) -> None:
        self._left = left
        self._right = right

    def interpret(self, ctx: dict[str, str]) -> bool:
        return self._left.interpret(ctx) or self._right.interpret(ctx)


rule = AndExpr(
    OrExpr(EqualsExpr("role", "admin"), EqualsExpr("beta", "true")),
    EqualsExpr("country", "PE"),
)

print(rule.interpret({"role": "admin", "country": "PE", "beta": "false"}))  # True
print(rule.interpret({"role": "guest", "country": "PE", "beta": "false"}))  # False
```

```go [Go]
package main

import "fmt"

type Claims map[string]string

type Expression interface {
	Interpret(ctx Claims) bool
}

type EqualsExpr struct {
	Key, Expected string
}

func (e EqualsExpr) Interpret(ctx Claims) bool {
	return ctx[e.Key] == e.Expected
}

type AndExpr struct{ Left, Right Expression }

func (a AndExpr) Interpret(ctx Claims) bool {
	return a.Left.Interpret(ctx) && a.Right.Interpret(ctx)
}

type OrExpr struct{ Left, Right Expression }

func (o OrExpr) Interpret(ctx Claims) bool {
	return o.Left.Interpret(ctx) || o.Right.Interpret(ctx)
}

func main() {
	rule := AndExpr{
		Left:  OrExpr{Left: EqualsExpr{"role", "admin"}, Right: EqualsExpr{"beta", "true"}},
		Right: EqualsExpr{"country", "PE"},
	}

	fmt.Println(rule.Interpret(Claims{"role": "admin", "country": "PE"})) // true
	fmt.Println(rule.Interpret(Claims{"role": "guest", "country": "PE"})) // false
}
```

```java [Java]
import java.util.Map;

interface Expression {
    boolean interpret(Map<String, String> ctx);
}

record EqualsExpr(String key, String expected) implements Expression {
    public boolean interpret(Map<String, String> ctx) {
        return expected.equals(ctx.get(key));
    }
}

record AndExpr(Expression left, Expression right) implements Expression {
    public boolean interpret(Map<String, String> ctx) {
        return left.interpret(ctx) && right.interpret(ctx);
    }
}

record OrExpr(Expression left, Expression right) implements Expression {
    public boolean interpret(Map<String, String> ctx) {
        return left.interpret(ctx) || right.interpret(ctx);
    }
}
```
::

## Dónde aparece en el mundo real

- **Specification Pattern (DDD):** combinar reglas de negocio (`IsActiveUser.and(HasVerifiedEmail).and(NotSuspended)`) que incluso pueden traducirse a cláusulas `WHERE` en SQL.
- **Motores de expresiones y políticas:** Google **CEL** (*Common Expression Language*), **Open Policy Agent (Rego)**, Spring **SpEL**, expresiones regulares y filtros de búsqueda como los de GitHub (`is:pr is:open author:angelchavez19`).

## Criterio Senior: cuándo usarlo y cuándo NO

::callout{color="warning" icon="i-lucide-alert-triangle"}
**Honestidad sobre Interpreter:** es probablemente el patrón GoF menos usado de forma literal en proyectos de negocio, y por una buena razón. Funciona bien para **gramáticas diminutas (3–6 operadores)** como filtros booleanos o especificaciones. En cuanto necesites precedencia de operadores, paréntesis anidados, errores de sintaxis con número de línea o rendimiento alto, **NO construyas un Interpreter a mano**: usa un motor probado (**CEL**, **OPA/Rego**, **JSONLogic**) o un parser real (ANTLR, Chevrotain, recursive descent).
::

**Úsalo cuando:**
- Necesitas componer reglas booleanas pequeñas o consultas estructuradas (Specification Pattern) de forma segura sin `eval()`.

**Evítalo cuando:**
- Estás inventando un lenguaje de scripting completo con variables, bucles o funciones: acabarás manteniendo un compilador lleno de bugs en paralelo a tu producto.

## Mini-reto práctico

Agrega una expresión terminal **`InListExpr(key, allowedValues)`** (por ejemplo `country IN ["PE", "CO", "CL"]`) y construye una pequeña función `fromJson(ruleJson)` que parsee un árbol JSON seguro (`{ "and": [...] }`) hacia instancias de `Expression`.
