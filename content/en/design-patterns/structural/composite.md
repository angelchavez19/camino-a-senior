---
title: "Composite: Treat Individual Objects and Tree Hierarchies Uniformly"
description: "Learn the structural Composite pattern from scratch by modeling a recursive file and folder hierarchy in TypeScript, Python, Go, and Java."
date: 2026-12-29
locale: en
category: design-patterns
subcategory: structural
order: 8
difficulty: beginner
tags: [design-patterns, structural, composite, trees]
image: /images/design-patterns/structural/composite.svg
---

Whenever your domain forms a **tree structure** (folders containing files and nested folders, nested UI components, menus with submenus, compound permission rules), branching on "is this a leaf or a container?" spreads fragile conditionals everywhere.

**Composite** lets you compose objects into tree structures and **work with individual items (*Leaf*) and groups (*Composite*) through the exact same interface**.

::content-image{alt="Composite pattern diagram showing recursive folders and files" src="/images/design-patterns/structural/composite.svg"}
::

## The Real Problem

In a cloud drive application, you need to calculate the total size in KB of whatever item the user selects: it could be a single file (`README.md`) or a folder (`/root`) containing files and arbitrarily nested subfolders.

## The Naive Approach

```ts
// ❌ Callers repeatedly inspect concrete node types
function calculateSize(node: FileNode | FolderNode): number {
  if (node.kind === "file") return node.sizeKb;
  let total = 0;
  for (const child of node.children) {
    total += calculateSize(child);
  }
  return total;
}
```

Every new tree operation (size calculation, file count, search, export) duplicates that same manual type-checking logic.

## How Composite Works

1. **Component (`FileSystemItem`):** shared contract (`getSizeKb()`).
2. **Leaf (`FileItem`):** terminal node returning its own size directly.
3. **Composite (`FolderItem`):** implements the **same interface**, holds child `FileSystemItem` references, and recursively aggregates `child.getSizeKb()`.

## Multi-Language Implementation

::code-group
```ts [TypeScript]
// 1. Common contract for both files and folders
interface FileSystemItem {
  readonly name: string;
  getSizeKb(): number;
}

// 2. Leaf (single file)
class FileItem implements FileSystemItem {
  constructor(
    public readonly name: string,
    private readonly sizeKb: number
  ) {}

  getSizeKb(): number {
    return this.sizeKb;
  }
}

// 3. Composite (folder holding files or nested folders)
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

// Uniform usage: callers don't care if it's a single file or deep tree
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

## Where You See It in the Real World

- **DOM & UI Frameworks (Vue, React, Angular, Flutter):** A component can be a leaf (`<button>`) or a full subtree of nested widgets, all mounted and rendered identically.
- **File Systems & Navigation Menus:** Folders/files, nested categories, org charts.
- **Rule & Permission Engines:** Composable policies (`AndRule(IsAdmin, NotExpired)`).

## When to Use It (and When Not To)

- **Use it** whenever your domain is naturally **hierarchical (part-whole)** and benefits from clean recursive operations.
- **Skip it** if leaves and containers have radically different capabilities—forcing `file.add()` onto a leaf violates Interface Segregation.

## Practice Challenge

Add `countFiles(): number` and `findByName(query: string): FileSystemItem[]` to `FileSystemItem` and implement both in `FileItem` and `FolderItem`.
