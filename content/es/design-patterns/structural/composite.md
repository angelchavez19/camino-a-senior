---
title: "Composite: trata objetos individuales y árboles jerárquicos por igual"
description: "Aprende el patrón estructural Composite desde cero modelando un sistema real de carpetas y archivos recursivo en TypeScript, Python, Go y Java."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: structural
order: 8
difficulty: beginner
tags: [design-patterns, structural, composite, trees]
image: /images/design-patterns/structural/composite.svg
---

Cuando tu dominio tiene estructura de **árbol** (carpetas que contienen archivos y otras carpetas, menús con submenús, componentes UI anidados, reglas de permisos compuestas), escribir condicionales distintos para "hojas" y "contenedores" ensucia todo el código.

**Composite** permite componer objetos en estructuras de árbol y **tratar tanto a un elemento individual (*Leaf*) como a un grupo (*Composite*) a través de exactamente la misma interfaz**.

::content-image{alt="Diagrama del patrón Composite con carpetas y archivos recursivos" src="/images/design-patterns/structural/composite.svg"}
::

## El problema real

En un sistema de almacenamiento en la nube (como Google Drive / CloudDrive), necesitas calcular el tamaño total en KB de cualquier elemento que el usuario seleccione: puede ser un archivo suelto (`README.md`) o una carpeta (`/root`) que contiene archivos y subcarpetas con múltiples niveles de profundidad.

## El enfoque ingenuo

```ts
// ❌ El cliente tiene que preguntar constantemente qué tipo de nodo tiene
function calculateSize(node: FileNode | FolderNode): number {
  if (node.kind === "file") return node.sizeKb;
  let total = 0;
  for (const child of node.children) {
    total += calculateSize(child); // Acoplado a las entrañas de cada nodo
  }
  return total;
}
```

Cada nueva operación (calcular peso, contar archivos, buscar por nombre, exportar árbol) repite la misma discriminación manual de tipos por todo el proyecto.

## La idea del patrón Composite

1. **Component (`FileSystemItem`):** interfaz común con la operación compartida (`getSizeKb()`).
2. **Leaf (`FileItem`):** nodo terminal que devuelve directamente su propio tamaño.
3. **Composite (`FolderItem`):** implementa la **misma interfaz**, guarda una lista de `FileSystemItem` hijos y delega recursivamente el cálculo sumando `child.getSizeKb()`.

## Implementación en varios lenguajes

::code-group
```ts [TypeScript]
// 1. Interfaz común para archivos y carpetas
interface FileSystemItem {
  readonly name: string;
  getSizeKb(): number;
}

// 2. Leaf (archivo individual)
class FileItem implements FileSystemItem {
  constructor(
    public readonly name: string,
    private readonly sizeKb: number
  ) {}

  getSizeKb(): number {
    return this.sizeKb;
  }
}

// 3. Composite (carpeta que contiene archivos o subcarpetas)
class FolderItem implements FileSystemItem {
  private readonly children: FileSystemItem[] = [];

  constructor(public readonly name: string) {}

  add(item: FileSystemItem): this {
    this.children.push(item);
    return this;
  }

  getSizeKb(): number {
    return this.children.reduce((sum, child) => sum + child.getSizeKb(), 0);
  }
}

// Uso uniforme: al cliente no le importa si es archivo o árbol completo
const assets = new FolderItem("assets")
  .add(new FileItem("logo.svg", 200))
  .add(new FileItem("banner.png", 4000));

const root = new FolderItem("root")
  .add(new FileItem("README.md", 20))
  .add(assets)
  .add(new FileItem("config.json", 100));

console.log(root.getSizeKb()); // 4320
```

```python [Python]
from abc import ABC, abstractmethod


class FileSystemItem(ABC):
    @abstractmethod
    def size_kb(self) -> int: ...


class FileItem(FileSystemItem):
    def __init__(self, name: str, size: int) -> None:
        self.name = name
        self._size = size

    def size_kb(self) -> int:
        return self._size


class FolderItem(FileSystemItem):
    def __init__(self, name: str) -> None:
        self.name = name
        self._children: list[FileSystemItem] = []

    def add(self, item: FileSystemItem) -> "FolderItem":
        self._children.append(item)
        return self

    def size_kb(self) -> int:
        return sum(child.size_kb() for child in self._children)


assets = FolderItem("assets").add(FileItem("logo.svg", 200)).add(FileItem("banner.png", 4000))
root = FolderItem("root").add(FileItem("README.md", 20)).add(assets).add(FileItem("config.json", 100))
assert root.size_kb() == 4320
```

```go [Go]
package fs

type Item interface {
	SizeKB() int
}

type File struct {
	Name string
	Size int
}

func (f File) SizeKB() int {
	return f.Size
}

type Folder struct {
	Name     string
	Children []Item
}

func (d *Folder) Add(item Item) *Folder {
	d.Children = append(d.Children, item)
	return d
}

func (d *Folder) SizeKB() int {
	total := 0
	for _, child := range d.Children {
		total += child.SizeKB()
	}
	return total
}
```

```java [Java]
import java.util.ArrayList;
import java.util.List;

interface FileSystemItem {
    int getSizeKb();
}

record FileItem(String name, int sizeKb) implements FileSystemItem {
    @Override
    public int getSizeKb() {
        return sizeKb;
    }
}

class FolderItem implements FileSystemItem {
    private final String name;
    private final List<FileSystemItem> children = new ArrayList<>();

    FolderItem(String name) {
        this.name = name;
    }

    FolderItem add(FileSystemItem item) {
        children.add(item);
        return this;
    }

    @Override
    public int getSizeKb() {
        return children.stream().mapToInt(FileSystemItem::getSizeKb).sum();
    }
}
```
::

## Dónde lo ves en el mundo real

- **DOM y frameworks Frontend (Vue, React, Angular, Flutter):** un componente puede ser una hoja (`<button>`) o un árbol entero de componentes hijos, todos se montan y renderizan igual.
- **Sistemas de archivos y menús de navegación:** carpetas/archivos, categorías/subcategorías, organigramas.
- **Motores de reglas y permisos:** expresiones compuestas (`AndRule(IsAdmin, NotExpired)`).

## Cuándo usarlo y cuándo NO

- **Úsalo** siempre que tu modelo de datos sea naturalmente **jerárquico (parte-todo)** y quieras operaciones recursivas limpias.
- **Evítalo** si las hojas y los contenedores tienen interfaces demasiado distintas (forzar métodos que no aplican a una hoja, como `file.add()`, rompe el principio de segregación de interfaces).

## Mini-reto práctico

Agrega un método `countFiles(): number` y `findByName(query: string): FileSystemItem[]` a `FileSystemItem` e impleméntalo tanto en `FileItem` como en `FolderItem`.
