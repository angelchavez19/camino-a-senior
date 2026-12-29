---
title: "Flyweight: Save Memory by Sharing Immutable State Across Thousands of Objects"
description: "Learn the structural Flyweight pattern from scratch by separating intrinsic and extrinsic state across 100,000 map pins in TypeScript, Python, Go, and Java."
date: 2026-12-29
locale: en
category: design-patterns
subcategory: structural
order: 11
difficulty: intermediate
tags: [design-patterns, structural, flyweight, performance]
image: /images/design-patterns/structural/flyweight.svg
---

**Flyweight** is a **memory optimization pattern**. When your program must hold tens or hundreds of thousands of similar objects in RAM, Flyweight moves the heavy, duplicated data (**intrinsic state**) into a pool of **shared immutable objects**, leaving only tiny, unique fields (**extrinsic state**) on each instance.

::content-image{alt="Flyweight pattern diagram sharing marker styles across 100,000 map pins" src="/images/design-patterns/structural/flyweight.svg"}
::

## The Real Problem

You are building an interactive map rendering **100,000 pins** for hotels and cafes. Each pin carries:
- **Unique data (tiny):** `lat`, `lng`, `name` (~40 bytes).
- **Repeated data (heavy):** SVG icon/sprite, shadow, and color metadata (~40 KB), with only 5 distinct categories (`hotel`, `cafe`, `restaurant`, `park`, `museum`).

Storing a separate 40 KB icon on every pin burns `100,000 × 40 KB ≈ 4 GB of RAM`—crashing the browser or worker immediately.

## How Flyweight Works

Split state strictly in two:
1. **Intrinsic state (`MarkerStyle` — the Flyweight):** heavy, immutable, shared. Only **5 instances exist in memory** regardless of pin count.
2. **Extrinsic state (`MapPin`):** tiny per-instance data (`lat`, `lng`, `name` + a pointer to a `MarkerStyle`).
3. **Flyweight Factory (`MarkerStyleFactory`):** caches and reuses `MarkerStyle` instances by key (`"hotel:#DCA006"`).

## Multi-Language Implementation

::code-group
```ts [TypeScript]
// 1. Flyweight: heavy, IMMUTABLE intrinsic state
class MarkerStyle {
  constructor(
    public readonly category: string,
    public readonly color: string,
    public readonly iconSvg: string
  ) {
    Object.freeze(this);
  }

  render(name: string, lat: number, lng: number): string {
    return `[${this.category}:${this.color}] ${name} @ (${lat}, ${lng})`;
  }
}

// 2. Shared pool factory
class MarkerStyleFactory {
  private readonly pool = new Map<string, MarkerStyle>();

  getStyle(category: string, color: string, iconSvg: string): MarkerStyle {
    const key = `${category}:${color}`;
    let style = this.pool.get(key);
    if (!style) {
      style = new MarkerStyle(category, color, iconSvg);
      this.pool.set(key, style);
    }
    return style;
  }

  get poolSize(): number {
    return this.pool.size;
  }
}

// 3. Lightweight extrinsic context
class MapPin {
  constructor(
    private readonly name: string,
    private readonly lat: number,
    private readonly lng: number,
    private readonly style: MarkerStyle
  ) {}

  draw(): string {
    return this.style.render(this.name, this.lat, this.lng);
  }
}

const factory = new MarkerStyleFactory();
const pins: MapPin[] = [];

for (let i = 0; i < 10_000; i++) {
  const style = factory.getStyle("hotel", "#DCA006", "<svg>...40KB...</svg>");
  pins.push(new MapPin(`Hotel #${i}`, -8.11 + i * 0.0001, -79.02, style));
}

console.log(`Pins: ${pins.length}, Shared styles in RAM: ${factory.poolSize}`);
// Pins: 10000, Shared styles in RAM: 1
```

```python [Python]
from dataclasses import dataclass


@dataclass(frozen=True)
class MarkerStyle:
    category: str
    color: str
    icon_svg: str

    def render(self, name: str, lat: float, lng: float) -> str:
        return f"[{self.category}:{self.color}] {name} @ ({lat}, {lng})"


class MarkerStyleFactory:
    def __init__(self) -> None:
        self._pool: dict[str, MarkerStyle] = {}

    def get_style(self, category: str, color: str, icon_svg: str) -> MarkerStyle:
        key = f"{category}:{color}"
        if key not in self._pool:
            self._pool[key] = MarkerStyle(category, color, icon_svg)
        return self._pool[key]

    @property
    def pool_size(self) -> int:
        return len(self._pool)


@dataclass
class MapPin:
    name: str
    lat: float
    lng: float
    style: MarkerStyle

    def draw(self) -> str:
        return self.style.render(self.name, self.lat, self.lng)
```

```go [Go]
package maps

import "fmt"

// Immutable Flyweight
type MarkerStyle struct {
	Category string
	Color    string
	IconSVG  string
}

func (s *MarkerStyle) Render(name string, lat, lng float64) string {
	return fmt.Sprintf("[%s:%s] %s @ (%.4f, %.4f)", s.Category, s.Color, name, lat, lng)
}

type StyleFactory struct {
	pool map[string]*MarkerStyle
}

func NewStyleFactory() *StyleFactory {
	return &StyleFactory{pool: make(map[string]*MarkerStyle)}
}

func (f *StyleFactory) GetStyle(category, color, iconSVG string) *MarkerStyle {
	key := category + ":" + color
	if style, ok := f.pool[key]; ok {
		return style
	}
	style := &MarkerStyle{Category: category, Color: color, IconSVG: iconSVG}
	f.pool[key] = style
	return style
}

type MapPin struct {
	Name  string
	Lat   float64
	Lng   float64
	Style *MarkerStyle
}
```

```java [Java]
import java.util.HashMap;
import java.util.Map;

record MarkerStyle(String category, String color, String iconSvg) {
    String render(String name, double lat, double lng) {
        return "[" + category + ":" + color + "] " + name + " @ (" + lat + ", " + lng + ")";
    }
}

class MarkerStyleFactory {
    private final Map<String, MarkerStyle> pool = new HashMap<>();

    MarkerStyle getStyle(String category, String color, String iconSvg) {
        String key = category + ":" + color;
        return pool.computeIfAbsent(key, k -> new MarkerStyle(category, color, iconSvg));
    }

    int poolSize() {
        return pool.size();
    }
}

record MapPin(String name, double lat, double lng, MarkerStyle style) {
    String draw() {
        return style.render(name, lat, lng);
    }
}
```
::

## Where You See It in the Real World

- **Java `Integer.valueOf()` & String Interning:** Java caches `Integer` instances from `-128` to `127` and reuses string literals in the String Pool.
- **Text Editors & Browsers:** Characters in a document share font glyph geometry instead of duplicating vector outlines per letter.
- **Game Engines:** Thousands of trees, tiles, and particles share textures and 3D meshes, storing only coordinates and rotation per instance.

## When to Use It (and When Not To)

::callout{icon="i-lucide-alert-triangle" color="warning"}
**Immutability rule:** A Flyweight must **never** be mutated. Mutating a shared `MarkerStyle` silently changes all 99,999 other pins pointing to it.
::

- **Use it** **only after profiling a real memory bottleneck** caused by tens of thousands of repetitive objects.
- **Skip it** for standard CRUD apps holding a few hundred records—premature optimization adds indirection for zero real gain.

## Practice Challenge

Spawn 50,000 pins distributed across 4 categories (`hotel`, `cafe`, `park`, `museum`) using `MarkerStyleFactory` and verify that only 4 `MarkerStyle` instances are allocated in memory.
