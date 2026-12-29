---
title: "Interpreter: Evaluate Small Grammars and Rules via an Expression Tree"
description: "Learn the Interpreter behavioral pattern from scratch by building a safe feature-flag rule engine in TypeScript, Python, Go, and Java—plus when to switch to a real parser."
date: 2026-12-29
locale: en
category: design-patterns
subcategory: behavioral
order: 23
difficulty: advanced
tags: [design-patterns, behavioral, interpreter, dsl, rules-engine]
image: /images/design-patterns/behavioral/interpreter.svg
---

**Interpreter** defines a representation for a **tiny domain grammar** (a mini rules engine or query filter) by modeling each rule as a node in an **expression tree** (*AST*) that evaluates recursively against a `Context`.

::content-image{alt="Interpreter pattern diagram evaluating a feature flag expression tree (role == admin OR beta == true) AND country == PE" src="/images/design-patterns/behavioral/interpreter.svg"}
::

## The Real Problem

Your SaaS app evaluates configurable **feature flags** and access rules such as:
- *"Enable the new dashboard if `(role == admin OR beta == true) AND country == PE`"*
- *"Allow bulk export if `role == admin AND NOT suspended == true`"*

You need to evaluate dynamic combinations of these rules at runtime against user attributes (`UserClaims`) without hardcoding every combination—and definitely without calling `eval()`, which opens a remote code execution hole.

## The Pattern from Scratch

Interpreter builds on the same recursive tree structure as **Composite**, specialized for evaluation:

1. **`Expression` interface:** declares a single `interpret(context): boolean` method.
2. **Terminal Expressions (leaves):** evaluate atomic predicates directly against the context, e.g., `EqualsExpr("country", "PE")`.
3. **Non-Terminal Expressions (branches):** compose child expressions recursively (`AndExpr`, `OrExpr`, `NotExpr`).

## Multi-Language Implementation

::code-group
```ts [TypeScript]
type UserClaims = Record<string, string>;

interface Expression {
  interpret(ctx: UserClaims): boolean;
}

// Terminal expression
class EqualsExpr implements Expression {
  constructor(private readonly key: string, private readonly expected: string) {}

  interpret(ctx: UserClaims): boolean {
    return ctx[this.key] === this.expected;
  }
}

// Non-terminal expressions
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

// Rule: (role == admin OR beta == true) AND country == PE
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

## Where It Shows Up in Real Life

- **Specification Pattern (DDD):** composing business predicates (`IsActiveUser.and(HasVerifiedEmail).and(NotSuspended)`) that can even translate to SQL `WHERE` clauses.
- **Policy & expression engines:** Google **CEL** (*Common Expression Language*), **Open Policy Agent (Rego)**, Spring **SpEL**, regular expressions, and GitHub search filters (`is:pr is:open author:angelchavez19`).

## Senior Judgment: When to Use It (and When Not To)

::callout{color="warning" icon="i-lucide-alert-triangle"}
**Honest take on Interpreter:** It is the least-used GoF pattern in day-to-day product engineering—for good reason. It shines for **tiny grammars (3–6 operators)** like boolean feature flags or specifications. The moment you need operator precedence, nested parentheses, helpful syntax error messages, or high throughput, **stop hand-rolling Interpreter** and reach for a battle-tested engine (**CEL**, **OPA/Rego**, **JSONLogic**) or a real parser (ANTLR, Chevrotain, recursive descent).
::

**Use it when:**
- You need to compose small boolean rules or structured filters (Specification Pattern) safely without `eval()`.

**Skip it when:**
- You are accidentally inventing a full scripting language with variables, loops, and functions—you will end up maintaining a buggy compiler alongside your actual product.

## Practice Challenge

Add an **`InListExpr(key, allowedValues)`** terminal expression (e.g., `country IN ["PE", "CO", "CL"]`) and write a small `fromJson(ruleJson)` builder that safely parses a JSON rule tree (`{ "and": [...] }`) into `Expression` objects.
