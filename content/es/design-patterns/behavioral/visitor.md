---
title: "Visitor: agrega operaciones nuevas sobre una jerarquía estable sin tocar sus nodos"
description: "Aprende el patrón Visitor y Double Dispatch desde cero exportando y analizando nodos de un documento Markdown en TypeScript, Python, Go y Java."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: behavioral
order: 22
difficulty: advanced
tags: [design-patterns, behavioral, visitor, ast, double-dispatch]
image: /images/design-patterns/behavioral/visitor.svg
---

**Visitor** separa las **operaciones** de la **estructura de objetos** sobre la que operan. Permite agregar nuevas operaciones (exportar a HTML, contar palabras, extraer enlaces, generar tabla de contenidos) sobre una jerarquía estable de nodos **sin tener que modificar las clases de los nodos**.

::content-image{alt="Diagrama del patrón Visitor separando nodos estables (Heading, Paragraph, CodeBlock) de visitantes (HtmlExport, WordCount) mediante Double Dispatch" src="/images/design-patterns/behavioral/visitor.svg"}
::

## El problema real

Tienes el árbol de nodos (AST) de un documento técnico con tres tipos muy estables: `HeadingNode`, `ParagraphNode` y `CodeBlockNode`. Hoy necesitas exportar el documento a **HTML**. Mañana te piden **contar palabras** (ignorando bloques de código), pasado mañana **generar una tabla de contenidos** y luego **exportar a Markdown plano**.

### El enfoque ingenuo (el dolor)

Meter `toHtml()`, `countWords()`, `extractToc()` y `toMarkdown()` directamente dentro de `HeadingNode`, `ParagraphNode` y `CodeBlockNode`. Los nodos terminan inflados con responsabilidades de renderizado, analítica y exportación que no pertenecen al modelo de datos, y cada nueva operación obliga a abrir y recompilar todas las clases del árbol.

## La idea del patrón desde cero (Double Dispatch)

1. Cada nodo declara un único método: **`accept(visitor)`**.
2. Al recibir un visitante, el nodo sabe exactamente su propio tipo concreto y llama al método específico del visitante:
   - `HeadingNode.accept(v)` → `v.visitHeading(this)`
   - `ParagraphNode.accept(v)` → `v.visitParagraph(this)`
   - `CodeBlockNode.accept(v)` → `v.visitCodeBlock(this)`
3. Esta técnica se llama **Double Dispatch**: el método final que se ejecuta depende a la vez del **tipo concreto del nodo** y del **tipo concreto del visitante**, sin necesidad de `instanceof` ni casts manuales.

## Implementación en varios lenguajes

::code-group
```ts [TypeScript]
interface DocVisitor<T> {
  visitHeading(node: HeadingNode): T;
  visitParagraph(node: ParagraphNode): T;
  visitCodeBlock(node: CodeBlockNode): T;
}

interface DocNode {
  accept<T>(visitor: DocVisitor<T>): T;
}

class HeadingNode implements DocNode {
  constructor(public readonly level: number, public readonly text: string) {}
  accept<T>(v: DocVisitor<T>): T { return v.visitHeading(this); }
}

class ParagraphNode implements DocNode {
  constructor(public readonly text: string) {}
  accept<T>(v: DocVisitor<T>): T { return v.visitParagraph(this); }
}

class CodeBlockNode implements DocNode {
  constructor(public readonly lang: string, public readonly code: string) {}
  accept<T>(v: DocVisitor<T>): T { return v.visitCodeBlock(this); }
}

// Operación 1: exportar a HTML
class HtmlExportVisitor implements DocVisitor<string> {
  visitHeading(n: HeadingNode): string { return `<h${n.level}>${n.text}</h${n.level}>`; }
  visitParagraph(n: ParagraphNode): string { return `<p>${n.text}</p>`; }
  visitCodeBlock(n: CodeBlockNode): string { return `<pre><code class="${n.lang}">${n.code}</code></pre>`; }
}

// Operación 2: contar palabras de prosa (ignorando código)
class WordCountVisitor implements DocVisitor<number> {
  visitHeading(n: HeadingNode): number { return n.text.trim().split(/\s+/).length; }
  visitParagraph(n: ParagraphNode): number { return n.text.trim().split(/\s+/).length; }
  visitCodeBlock(): number { return 0; }
}

const doc: DocNode[] = [
  new HeadingNode(1, "Design Patterns"),
  new ParagraphNode("Separate algorithms from stable node hierarchies."),
  new CodeBlockNode("ts", "const x = 42;"),
];

const html = doc.map((n) => n.accept(new HtmlExportVisitor())).join("\n");
const words = doc.reduce((sum, n) => sum + n.accept(new WordCountVisitor()), 0);
console.log(html);
console.log("Prose words:", words); // 8
```

```python [Python]
from abc import ABC, abstractmethod
from dataclasses import dataclass


class DocVisitor(ABC):
    @abstractmethod
    def visit_heading(self, node: "HeadingNode") -> str | int: ...
    @abstractmethod
    def visit_paragraph(self, node: "ParagraphNode") -> str | int: ...
    @abstractmethod
    def visit_code_block(self, node: "CodeBlockNode") -> str | int: ...


class DocNode(ABC):
    @abstractmethod
    def accept(self, visitor: DocVisitor) -> str | int: ...


@dataclass(frozen=True)
class HeadingNode(DocNode):
    level: int
    text: str

    def accept(self, visitor: DocVisitor) -> str | int:
        return visitor.visit_heading(self)


@dataclass(frozen=True)
class ParagraphNode(DocNode):
    text: str

    def accept(self, visitor: DocVisitor) -> str | int:
        return visitor.visit_paragraph(self)


@dataclass(frozen=True)
class CodeBlockNode(DocNode):
    lang: str
    code: str

    def accept(self, visitor: DocVisitor) -> str | int:
        return visitor.visit_code_block(self)


class HtmlExportVisitor(DocVisitor):
    def visit_heading(self, n: HeadingNode) -> str:
        return f"<h{n.level}>{n.text}</h{n.level}>"

    def visit_paragraph(self, n: ParagraphNode) -> str:
        return f"<p>{n.text}</p>"

    def visit_code_block(self, n: CodeBlockNode) -> str:
        return f'<pre><code class="{n.lang}">{n.code}</code></pre>'


class WordCountVisitor(DocVisitor):
    def visit_heading(self, n: HeadingNode) -> int:
        return len(n.text.split())

    def visit_paragraph(self, n: ParagraphNode) -> int:
        return len(n.text.split())

    def visit_code_block(self, _n: CodeBlockNode) -> int:
        return 0


doc: list[DocNode] = [
    HeadingNode(1, "Design Patterns"),
    ParagraphNode("Separate operations from nodes."),
    CodeBlockNode("py", "x = 42"),
]
print("\n".join(str(n.accept(HtmlExportVisitor())) for n in doc))
print("Words:", sum(int(n.accept(WordCountVisitor())) for n in doc))
```

```go [Go]
package main

import (
	"fmt"
	"strings"
)

type DocVisitor interface {
	VisitHeading(HeadingNode)
	VisitParagraph(ParagraphNode)
	VisitCodeBlock(CodeBlockNode)
}

type DocNode interface {
	Accept(DocVisitor)
}

type HeadingNode struct {
	Level int
	Text  string
}
func (n HeadingNode) Accept(v DocVisitor) { v.VisitHeading(n) }

type ParagraphNode struct{ Text string }
func (n ParagraphNode) Accept(v DocVisitor) { v.VisitParagraph(n) }

type CodeBlockNode struct {
	Lang string
	Code string
}
func (n CodeBlockNode) Accept(v DocVisitor) { v.VisitCodeBlock(n) }

type WordCountVisitor struct{ Total int }
func (v *WordCountVisitor) VisitHeading(n HeadingNode)   { v.Total += len(strings.Fields(n.Text)) }
func (v *WordCountVisitor) VisitParagraph(n ParagraphNode) { v.Total += len(strings.Fields(n.Text)) }
func (v *WordCountVisitor) VisitCodeBlock(CodeBlockNode) {}

func main() {
	doc := []DocNode{
		HeadingNode{Level: 1, Text: "Design Patterns"},
		ParagraphNode{Text: "Clean operations over stable nodes."},
		CodeBlockNode{Lang: "go", Code: "x := 42"},
	}

	counter := &WordCountVisitor{}
	for _, n := range doc {
		n.Accept(counter)
	}
	fmt.Println("Prose words:", counter.Total) // 7
}
```

```java [Java]
interface DocVisitor<T> {
    T visitHeading(HeadingNode node);
    T visitParagraph(ParagraphNode node);
    T visitCodeBlock(CodeBlockNode node);
}

sealed interface DocNode permits HeadingNode, ParagraphNode, CodeBlockNode {
    <T> T accept(DocVisitor<T> visitor);
}

record HeadingNode(int level, String text) implements DocNode {
    public <T> T accept(DocVisitor<T> v) { return v.visitHeading(this); }
}

record ParagraphNode(String text) implements DocNode {
    public <T> T accept(DocVisitor<T> v) { return v.visitParagraph(this); }
}

record CodeBlockNode(String lang, String code) implements DocNode {
    public <T> T accept(DocVisitor<T> v) { return v.visitCodeBlock(this); }
}

class HtmlExportVisitor implements DocVisitor<String> {
    public String visitHeading(HeadingNode n) { return "<h" + n.level() + ">" + n.text() + "</h" + n.level() + ">"; }
    public String visitParagraph(ParagraphNode n) { return "<p>" + n.text() + "</p>"; }
    public String visitCodeBlock(CodeBlockNode n) { return "<pre><code>" + n.code() + "</code></pre>"; }
}
```
::

## Dónde aparece en el mundo real

- **Compiladores, linters y bundlers (Babel, ESLint, TypeScript Compiler API, `go/ast`):** recorren el AST con plugins visitantes (`visitIdentifier`, `visitCallExpression`) para optimizar, lintar o transpilar código.
- **Serializadores y motores de documentos (Unified / Remark / Markdown-it):** aplican transformaciones de TOC, resaltado de código o validación de enlaces como visitantes sobre el árbol sintáctico.

## Criterio Senior: cuándo usarlo y cuándo NO

::callout{color="warning" icon="i-lucide-alert-triangle"}
**El trade-off más importante de Visitor (Expression Problem):**
- **Agregar una nueva operación (nuevo Visitor):** facilísimo, no tocas ningún nodo.
- **Agregar un nuevo tipo de nodo (ej. `ImageNode`):** carísimo, tienes que actualizar la interfaz `DocVisitor` y **todas** las clases visitantes existentes.

Además, en lenguajes modernos con **uniones discriminadas** (TypeScript `type Node = Heading | Paragraph | Code`, Rust `enum`, Java 21+ `sealed interface` + pattern matching en `switch`, Python `match/case`), el pattern matching exhaustivo suele reemplazar a Visitor con mucho menos boilerplate.
::

**Úsalo cuando:**
- Tu jerarquía de elementos rara vez cambia, pero constantemente agregas nuevas operaciones/reportes/exportadores sobre ella.
- Trabajas en OOP clásico sin pattern matching exhaustivo o construyes un sistema de plugins sobre un AST.

**Evítalo cuando:**
- Los tipos de elementos cambian cada semana: Visitor te frenará más de lo que te ayuda.

## Mini-reto práctico

Agrega un tercer visitante **`TocExtractorVisitor`** que devuelva únicamente los textos de los `HeadingNode` (ignorando párrafos y bloques de código) sin tocar ninguna de las clases de nodo.
