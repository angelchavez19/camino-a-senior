---
title: "Visitor: Add New Operations Over a Stable Hierarchy Without Modifying Nodes"
description: "Learn the Visitor behavioral pattern and Double Dispatch from scratch by exporting and analyzing document AST nodes in TypeScript, Python, Go, and Java."
date: 2026-12-29
locale: en
category: design-patterns
subcategory: behavioral
order: 22
difficulty: advanced
tags: [design-patterns, behavioral, visitor, ast, double-dispatch]
image: /images/design-patterns/behavioral/visitor.svg
---

**Visitor** separates **operations** from the **object hierarchy** they operate on. It lets you add new operations—HTML export, word counting, link auditing, table-of-contents extraction—across a stable set of nodes **without modifying the node classes**.

::content-image{alt="Visitor pattern diagram separating stable document nodes (Heading, Paragraph, CodeBlock) from visitors (HtmlExport, WordCount) via Double Dispatch" src="/images/design-patterns/behavioral/visitor.svg"}
::

## The Real Problem

You maintain an AST for a technical document with three stable node types: `HeadingNode`, `ParagraphNode`, and `CodeBlockNode`. Today you need **HTML export**. Tomorrow you need a **prose word counter** (skipping code blocks), next week a **table-of-contents extractor**, and later a **plain Markdown exporter**.

### The Naive Approach (the Pain)

Adding `toHtml()`, `countWords()`, `extractToc()`, and `toMarkdown()` straight onto `HeadingNode`, `ParagraphNode`, and `CodeBlockNode`. Your core data nodes bloat with rendering, analytics, and export concerns, and every new operation forces editing all node classes.

## The Pattern from Scratch (Double Dispatch)

1. Every node implements a single hook: **`accept(visitor)`**.
2. Inside `accept`, each node knows its exact concrete type and calls the matching method on the visitor:
   - `HeadingNode.accept(v)` → `v.visitHeading(this)`
   - `ParagraphNode.accept(v)` → `v.visitParagraph(this)`
   - `CodeBlockNode.accept(v)` → `v.visitCodeBlock(this)`
3. This technique is **Double Dispatch**: the resolved method depends on both the **concrete node type** and the **concrete visitor type**, without `instanceof` checks or unsafe casts.

## Multi-Language Implementation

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

// Operation 1: export to HTML
class HtmlExportVisitor implements DocVisitor<string> {
  visitHeading(n: HeadingNode): string { return `<h${n.level}>${n.text}</h${n.level}>`; }
  visitParagraph(n: ParagraphNode): string { return `<p>${n.text}</p>`; }
  visitCodeBlock(n: CodeBlockNode): string { return `<pre><code class="${n.lang}">${n.code}</code></pre>`; }
}

// Operation 2: count prose words (ignoring code blocks)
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
func (v *WordCountVisitor) VisitHeading(n HeadingNode)     { v.Total += len(strings.Fields(n.Text)) }
func (v *WordCountVisitor) VisitParagraph(n ParagraphNode) { v.Total += len(strings.Fields(n.Text)) }
func (v *WordCountVisitor) VisitCodeBlock(CodeBlockNode)   {}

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

## Where It Shows Up in Real Life

- **Compilers, linters, and bundlers (Babel, ESLint, TypeScript Compiler API, `go/ast`):** plugins traverse ASTs via visitor hooks (`visitIdentifier`, `visitCallExpression`) to lint, optimize, or transpile code.
- **Document pipelines (Unified / Remark / Markdown-it):** TOC generators, link checkers, and syntax highlighters run as visitors over a shared syntax tree.

## Senior Judgment: When to Use It (and When Not To)

::callout{color="warning" icon="i-lucide-alert-triangle"}
**Visitor's core trade-off (the Expression Problem):**
- **Adding a new operation (new Visitor):** trivial—zero edits to node classes.
- **Adding a new node type (e.g., `ImageNode`):** painful—you must update `DocVisitor` and **every** existing visitor implementation.

Also, in languages with **discriminated unions + exhaustive pattern matching** (TypeScript union types, Rust `enum`, Java 21+ `sealed interface` switches, Python `match/case`), exhaustive pattern matching often replaces Visitor with far less boilerplate.
::

**Use it when:**
- Your element hierarchy is stable, while operations/exporters/analyzers keep growing.
- You are building an AST plugin system or working in classic OOP without exhaustive pattern matching.

**Skip it when:**
- New element types arrive every sprint—Visitor will slow you down instead of helping.

## Practice Challenge

Implement a third visitor **`TocExtractorVisitor`** that collects only the text of `HeadingNode` elements (ignoring paragraphs and code blocks) without editing any node class.
