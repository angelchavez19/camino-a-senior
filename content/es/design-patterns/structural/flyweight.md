---
title: "Flyweight: ahorra memoria compartiendo estado inmutable entre miles de objetos"
description: "Aprende el patrón estructural Flyweight desde cero separando estado intrínseco y extrínseco en un mapa con 100,000 marcadores en TypeScript, Python, Go y Java."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: structural
order: 11
difficulty: intermediate
tags: [design-patterns, structural, flyweight, performance]
image: /images/design-patterns/structural/flyweight.svg
---

**Flyweight** es un patrón de **optimización de memoria**. Cuando tu aplicación necesita mantener en RAM decenas o cientos de miles de objetos parecidos, Flyweight extrae la parte pesada y repetida (**estado intrínseco**) a un pool de objetos **inmutables compartidos**, dejando en cada instancia únicamente los datos pequeños y únicos (**estado extrínseco**).

::content-image{alt="Diagrama del patrón Flyweight compartiendo estilos de marcadores entre 100,000 pines" src="/images/design-patterns/structural/flyweight.svg"}
::

## El problema real

Construyes un mapa interactivo de hoteles y cafés que dibuja **100,000 pines**. Cada pin tiene:
- **Datos únicos (baratos):** `lat`, `lng`, `name` (~40 bytes).
- **Datos repetidos (pesados):** ícono SVG/sprite, sombra y paleta de color (~40 KB), donde solo existen 5 categorías distintas (`hotel`, `cafe`, `restaurant`, `park`, `museum`).

Si cada pin guarda su propia copia del ícono de 40 KB, `100,000 × 40 KB ≈ 4 GB de RAM` — el navegador o proceso crashea inmediatamente.

## La idea del patrón Flyweight

Separar radicalmente dos tipos de estado:
1. **Estado intrínseco (`MarkerStyle` — el Flyweight):** inmutable, pesado y compartido. Solo existen **5 objetos en memoria** sin importar cuántos pines haya.
2. **Estado extrínseco (`MapPin`):** ligero y único por instancia (`lat`, `lng`, `name` + una referencia al `MarkerStyle`).
3. **Flyweight Factory (`MarkerStyleFactory`):** cachea y reutiliza los `MarkerStyle` por clave (`"hotel-gold"`).

## Implementación en varios lenguajes

::code-group
```ts [TypeScript]
// 1. Flyweight: estado intrínseco pesado e INMUTABLE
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

// 2. Factory con pool compartido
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

// 3. Contexto ligero (estado extrínseco)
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

// Flyweight inmutable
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

## Dónde lo ves en el mundo real

- **Java `Integer.valueOf()` y String Interning:** Java cachea los `Integer` entre `-128` y `127` y reutiliza literales de `String` en el String Pool.
- **Editores de texto y navegadores:** cada carácter en un documento comparte el glifo/fuente (`FontGlyph`) en lugar de guardar la geometría vectorial letra por letra.
- **Motores de juegos y canvas:** árboles, balas y tiles comparten texturas y mallas 3D cambiando solo posición y rotación.

## Cuándo usarlo y cuándo NO

::callout{icon="i-lucide-alert-triangle" color="warning"}
**Regla de inmutabilidad:** Un Flyweight **nunca** debe ser mutable. Si un pin cambia el color de su `MarkerStyle` compartido, cambia de golpe el color de los otros 99,999 pines.
::

- **Úsalo** **solo cuando hayas medido un problema real de RAM** con decenas de miles de objetos repetitivos.
- **Evítalo** por optimización prematura en apps CRUD normales: añade indirección y complejidad sin beneficio si solo tienes 200 registros en memoria.

## Mini-reto práctico

Mide cuánta memoria (o cuántos objetos `MarkerStyle`) se crean al cargar 50,000 pines repartidos entre 4 categorías (`hotel`, `cafe`, `park`, `museum`) usando `MarkerStyleFactory`.
