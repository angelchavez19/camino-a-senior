---
title: "Prototype: Clone Existing Objects Without Depending on Original Construction"
description: "Learn the Prototype pattern from scratch: shallow vs deep copy pitfalls, when cloning complex templates pays off, and idiomatic examples in TypeScript, Python, Go, and Java."
date: 2026-12-29
locale: en
category: design-patterns
subcategory: creational
order: 5
difficulty: beginner
tags: [design-patterns, creational, prototype, cloning]
image: /images/design-patterns/creational/prototype.svg
---

Sometimes constructing an object from scratch is expensive (loading templates from disk, parsing layouts, querying defaults) or impossible because you only hold an interface reference and cannot see concrete classes or private fields.

**Prototype** solves this by delegating duplication to the object itself through a `clone()` method.

::content-image{alt="Prototype pattern diagram showing independent deep copies" src="/images/design-patterns/creational/prototype.svg"}
::

## The Real Problem

Imagine a platform generating **500 PDF certificates** at the end of a course. All certificates share the exact same base template: A4 layout, margins, fonts, institutional seal, and base text blocks. Only the student name and verification code change per certificate.

Re-reading and parsing the base template 500 times wastes CPU. And if you copy the object naively by reference, editing student #2's name silently corrupts certificate #1.

## The Classic Pitfall: Shallow Copy vs. Deep Copy

```ts
// ❌ Shallow copy: nested arrays/objects still point to the SAME memory
const base = { title: "Certificate", blocks: ["Header", "Seal"] };
const copy = { ...base };
copy.blocks.push("Student: Ana");

console.log(base.blocks); // ["Header", "Seal", "Student: Ana"] -> template corrupted!
```

The heart of **Prototype** is performing a proper **deep copy** of internal mutable structures so every clone evolves independently.

## Multi-Language Implementation

::code-group
```ts [TypeScript]
interface Prototype<T> {
  clone(): T;
}

interface TextBlock {
  id: string;
  content: string;
}

class CertificateTemplate implements Prototype<CertificateTemplate> {
  constructor(
    public layout: string,
    public styles: Record<string, string>,
    public blocks: TextBlock[]
  ) {}

  public clone(): CertificateTemplate {
    // structuredClone performs a native deep copy in modern JS/TS
    return new CertificateTemplate(
      this.layout,
      structuredClone(this.styles),
      structuredClone(this.blocks)
    );
  }
}

const baseTemplate = new CertificateTemplate(
  "A4-landscape",
  { font: "Inter", accent: "#DCA006" },
  [{ id: "header", content: "Official Certificate" }]
);

const anaCert = baseTemplate.clone();
anaCert.blocks.push({ id: "recipient", content: "Ana Torres" });

console.log(baseTemplate.blocks.length); // 1 (untouched)
console.log(anaCert.blocks.length); // 2 (independent)
```

```python [Python]
import copy
from dataclasses import dataclass, field


@dataclass
class TextBlock:
    id: str
    content: str


@dataclass
class CertificateTemplate:
    layout: str
    styles: dict[str, str]
    blocks: list[TextBlock] = field(default_factory=list)

    def clone(self) -> "CertificateTemplate":
        # copy.deepcopy recursively clones nested dicts and lists
        return copy.deepcopy(self)


base_template = CertificateTemplate(
    layout="A4-landscape",
    styles={"font": "Inter", "accent": "#DCA006"},
    blocks=[TextBlock(id="header", content="Official Certificate")],
)

ana_cert = base_template.clone()
ana_cert.blocks.append(TextBlock(id="recipient", content="Ana Torres"))

assert len(base_template.blocks) == 1
assert len(ana_cert.blocks) == 2
```

```go [Go]
package templates

import "maps"

type TextBlock struct {
	ID      string
	Content string
}

type CertificateTemplate struct {
	Layout string
	Styles map[string]string
	Blocks []TextBlock
}

// In Go, struct assignment copies fields by value, but maps and slices still
// share underlying memory. Clone() duplicates both explicitly.
func (c *CertificateTemplate) Clone() *CertificateTemplate {
	clonedStyles := maps.Clone(c.Styles)
	clonedBlocks := make([]TextBlock, len(c.Blocks))
	copy(clonedBlocks, c.Blocks)

	return &CertificateTemplate{
		Layout: c.Layout,
		Styles: clonedStyles,
		Blocks: clonedBlocks,
	}
}
```

```java [Java]
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

interface Prototype<T> {
    T copy();
}

record TextBlock(String id, String content) {}

class CertificateTemplate implements Prototype<CertificateTemplate> {
    private final String layout;
    private final Map<String, String> styles;
    private final List<TextBlock> blocks;

    CertificateTemplate(String layout, Map<String, String> styles, List<TextBlock> blocks) {
        this.layout = layout;
        this.styles = new HashMap<>(styles);
        this.blocks = new ArrayList<>(blocks);
    }

    // Prefer an explicit copy() method or copy constructor over java.lang.Cloneable
    @Override
    public CertificateTemplate copy() {
        return new CertificateTemplate(
            this.layout,
            new HashMap<>(this.styles),
            new ArrayList<>(this.blocks)
        );
    }

    public List<TextBlock> getBlocks() {
        return blocks;
    }
}
```
::

::callout{icon="i-lucide-info" color="primary"}
**Java Tip:** Even though Java ships `Cloneable` and `Object.clone()`, experienced Java teams avoid them due to quirks with `final` fields and checked exceptions. Defining a clean `copy()` interface or **copy constructor** is much safer.
::

## Where You See It in the Real World

- **Design & Canvas Editors (Figma, Fabric.js, Canva):** duplicating layers, groups, or document templates with all their nested styles.
- **JavaScript Runtime:** built around prototypes (`Object.create()`, `structuredClone()`).
- **Game Development:** spawning enemies or projectiles from preconfigured in-memory prefabs.
- **Prototype Registry:** a map of ready-made presets (`registry.get("invoice-a4").clone()`).

## When to Use It (and When Not To)

- **Use it** when object initialization is expensive (I/O, parsing, heavy setup) or when you must duplicate objects behind an abstract interface.
- **Skip it** when objects contain complex **circular references** (deep-cloning cyclic graphs gets fragile) or when creating fresh instances with `new` is already trivial.

## Practice Challenge

Build a **`TemplateRegistry`** storing two preloaded prototypes (`"certificate"` and `"invoice"`) with a `createFrom(key)` method that always returns a fresh clone. Write a test mutating the returned clone and verifying the stored prototype remains unchanged.
