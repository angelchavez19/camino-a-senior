---
title: "Prototype: clona objetos existentes sin depender de su construcción original"
description: "Aprende el patrón Prototype desde cero: diferencia entre shallow copy y deep copy, cuándo conviene clonar plantillas complejas y ejemplos en TypeScript, Python, Go y Java."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: creational
order: 5
difficulty: beginner
tags: [design-patterns, creational, prototype, cloning]
image: /images/design-patterns/creational/prototype.svg
---

A veces crear un objeto desde cero es costoso (cargar plantillas desde disco, parsear estilos, consultar configuraciones) o directamente imposible porque solo tienes una referencia a su interfaz y no conoces su clase concreta ni sus campos privados.

**Prototype** resuelve esto haciendo que el propio objeto sepa **clonarse a sí mismo** mediante un método `clone()`.

::content-image{alt="Diagrama del patrón Prototype mostrando copias independientes (deep copy)" src="/images/design-patterns/creational/prototype.svg"}
::

## El problema real

Imagina una plataforma que emite **500 certificados PDF** al terminar un curso. Todos los certificados comparten exactamente el mismo diseño base: formato A4, márgenes, fuentes, logo institucional, firma y lista de bloques de texto. Lo único que cambia entre cada uno es el nombre del alumno y el código de verificación.

Si reconstruyes y parseas la plantilla base desde disco 500 veces, desperdicias CPU y duplicas lógica de inicialización. Y si copias mal el objeto (por referencia), modificar el nombre del alumno #2 sobrescribe accidentalmente el certificado #1.

## La trampa clásica: Shallow Copy vs. Deep Copy

```ts
// ❌ Shallow copy: los arrays/objetos anidados siguen apuntando a la MISMA memoria
const base = { title: "Certificate", blocks: ["Header", "Seal"] };
const copy = { ...base };
copy.blocks.push("Student: Ana");

console.log(base.blocks); // ["Header", "Seal", "Student: Ana"] -> ¡corrompiste la plantilla!
```

Por eso el corazón de **Prototype** es garantizar una **copia profunda (*deep copy*)** de las estructuras mutables internas para que cada clon evolucione de forma 100% independiente.

## Implementación en varios lenguajes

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
    // structuredClone realiza una copia profunda nativa en JS/TS moderno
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

console.log(baseTemplate.blocks.length); // 1 (intacto)
console.log(anaCert.blocks.length); // 2 (independiente)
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
        # copy.deepcopy clona recursivamente diccionarios y listas anidadas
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

// En Go, asignar un struct copia los valores, pero maps y slices comparten
// memoria subyacente. Por eso Clone() duplica explícitamente ambos.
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

    // Preferir un método copy() o constructor de copia sobre java.lang.Cloneable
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
**Tip de Java:** Aunque Java incluye `Cloneable` y `Object.clone()`, la comunidad recomienda evitarlos por sus peculiaridades con campos `final` y excepciones chequeadas; es mucho más seguro implementar tu propia interfaz `copy()` o un **constructor de copia**.
::

## Dónde lo ves en el mundo real

- **Editores gráficos y de documentos (Figma, Fabric.js, Canva):** duplicar un nodo, capa o plantilla completa con sus estilos y transformaciones.
- **JavaScript (herencia prototipal):** el propio lenguaje está construido sobre objetos prototipo (`Object.create()`, `structuredClone()`).
- **Videojuegos:** spawnear decenas de enemigos o proyectiles clonando un prefab ya preconfigurado en memoria.
- **Registros de prototipos (*Prototype Registry*):** un mapa de plantillas prearmadas (`registry.get("invoice-a4").clone()`) listas para personalizar.

## Cuándo usarlo y cuándo NO

- **Úsalo** cuando inicializar un objeto es caro (I/O, parsing, configuración compleja) o cuando necesitas duplicar objetos a través de una interfaz sin conocer su clase concreta.
- **Evítalo** si tus objetos tienen **referencias circulares** complejas (clonar grafos cíclicos se vuelve frágil) o si instanciar un nuevo objeto con `new` ya es trivial y barato.

## Mini-reto práctico

Crea un **`TemplateRegistry`** que guarde 2 prototipos precargados (`"certificate"` y `"invoice"`) y exponga `createFrom(key)` devolviendo siempre un clon limpio. Escribe un test que modifique el clon devuelto y confirme que el prototipo almacenado en el registro no cambió.
