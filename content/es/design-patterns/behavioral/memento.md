---
title: "Memento: guarda y restaura snapshots de estado sin romper la encapsulación"
description: "Aprende el patrón Memento desde cero implementando checkpoints inmutables de estado para un editor de configuración en TypeScript, Python, Go y Java."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: behavioral
order: 17
difficulty: intermediate
tags: [design-patterns, behavioral, memento, snapshots, encapsulation]
image: /images/design-patterns/behavioral/memento.svg
---

**Memento** te permite capturar el estado interno de un objeto en un instante dado (un *snapshot*) para restaurarlo más adelante, **sin obligar al objeto a exponer sus campos privados** hacia afuera.

::content-image{alt="Diagrama del patrón Memento mostrando Originator (ConfigEditor), Memento inmutable (EditorSnapshot) y Caretaker (HistoryStack)" src="/images/design-patterns/behavioral/memento.svg"}
::

## El problema real

Tienes un `ConfigEditor` (o un diseñador de flujos) con estado interno privado: contenido actual, posición del cursor, flags de formato y metadatos. Necesitas implementar un sistema de **checkpoints / rollback** para volver a versiones anteriores si el usuario comete un error.

### El enfoque ingenuo (el dolor)

Hacer que una clase externa `HistoryManager` lea manualmente cada propiedad de `ConfigEditor` (`editor.content`, `editor.cursor`, `editor.tabSize`...) para guardarla en un diccionario y luego escribirla de vuelta una por una.
- Rompes la encapsulación: `ConfigEditor` tiene que volver públicos todos sus detalles internos.
- Si mañana renombras o divides un campo privado en `ConfigEditor`, rompes `HistoryManager`.

## La idea del patrón desde cero

El patrón reparte responsabilidades en tres roles:
1. **Originator (`ConfigEditor`):** es el único que sabe crear un snapshot (`save()`) y restaurarse desde él (`restore(memento)`).
2. **Memento (`EditorSnapshot`):** objeto **inmutable** que encapsula el estado capturado. Para el resto del sistema es una caja opaca (solo expone metadatos mínimos como `createdAt` o `label`).
3. **Caretaker (`HistoryStack`):** guarda la pila de mementos y decide *cuándo* guardar o restaurar, pero **nunca inspecciona ni modifica** su contenido interno.

## Implementación en varios lenguajes

::code-group
```ts [TypeScript]
// Memento inmutable: el Caretaker solo ve metadatos públicos
class EditorSnapshot {
  constructor(
    public readonly label: string,
    private readonly content: string,
    private readonly cursor: number,
  ) {}

  // En TS usamos un método/convención interna o símbolo privado para que solo el Originator lo restaure
  getState(): { content: string; cursor: number } {
    return { content: this.content, cursor: this.cursor };
  }
}

// Originator
class ConfigEditor {
  private content = "";
  private cursor = 0;

  write(text: string): void {
    this.content = text;
    this.cursor = text.length;
  }

  save(label: string): EditorSnapshot {
    return new EditorSnapshot(label, this.content, this.cursor);
  }

  restore(snapshot: EditorSnapshot): void {
    const state = snapshot.getState();
    this.content = state.content;
    this.cursor = state.cursor;
  }

  summary(): string {
    return `"${this.content}" (cursor=${this.cursor})`;
  }
}

// Caretaker: gestiona checkpoints sin tocar el estado interno
class HistoryStack {
  private readonly snapshots: EditorSnapshot[] = [];

  push(snapshot: EditorSnapshot): void {
    this.snapshots.push(snapshot);
  }

  pop(): EditorSnapshot | undefined {
    return this.snapshots.pop();
  }
}

const editor = new ConfigEditor();
const history = new HistoryStack();

editor.write("timeout=1000");
history.push(editor.save("v1"));

editor.write("timeout=3000;retries=3");
history.push(editor.save("v2"));

editor.write("INVALID_CONFIG");
console.log("Broken:", editor.summary());

const lastGood = history.pop();
if (lastGood) editor.restore(lastGood);
console.log("Restored:", editor.summary()); // "timeout=3000;retries=3" (cursor=22)
```

```python [Python]
from dataclasses import dataclass


@dataclass(frozen=True)
class EditorSnapshot:
    label: str
    _content: str
    _cursor: int


class ConfigEditor:
    def __init__(self) -> None:
        self._content = ""
        self._cursor = 0

    def write(self, text: str) -> None:
        self._content = text
        self._cursor = len(text)

    def save(self, label: str) -> EditorSnapshot:
        return EditorSnapshot(label, self._content, self._cursor)

    def restore(self, snapshot: EditorSnapshot) -> None:
        self._content = snapshot._content
        self._cursor = snapshot._cursor

    def summary(self) -> str:
        return f'"{self._content}" (cursor={self._cursor})'


class HistoryStack:
    def __init__(self) -> None:
        self._stack: list[EditorSnapshot] = []

    def push(self, snapshot: EditorSnapshot) -> None:
        self._stack.append(snapshot)

    def pop(self) -> EditorSnapshot | None:
        return self._stack.pop() if self._stack else None


editor = ConfigEditor()
history = HistoryStack()

editor.write("timeout=1000")
history.push(editor.save("v1"))
editor.write("BROKEN")

prev = history.pop()
if prev:
    editor.restore(prev)
print(editor.summary())
```

```go [Go]
package main

import "fmt"

// En Go, los campos en minúscula garantizan encapsulación a nivel de paquete:
// otro paquete puede guardar EditorSnapshot sin poder leer ni alterar content/cursor.
type EditorSnapshot struct {
	Label   string
	content string
	cursor  int
}

type ConfigEditor struct {
	content string
	cursor  int
}

func (e *ConfigEditor) Write(text string) {
	e.content = text
	e.cursor = len(text)
}

func (e *ConfigEditor) Save(label string) EditorSnapshot {
	return EditorSnapshot{Label: label, content: e.content, cursor: e.cursor}
}

func (e *ConfigEditor) Restore(s EditorSnapshot) {
	e.content = s.content
	e.cursor = s.cursor
}

type HistoryStack struct {
	items []EditorSnapshot
}

func (h *HistoryStack) Push(s EditorSnapshot) { h.items = append(h.items, s) }
func (h *HistoryStack) Pop() (EditorSnapshot, bool) {
	if len(h.items) == 0 {
		return EditorSnapshot{}, false
	}
	last := h.items[len(h.items)-1]
	h.items = h.items[:len(h.items)-1]
	return last, true
}

func main() {
	editor := &ConfigEditor{}
	history := &HistoryStack{}

	editor.Write("timeout=1000")
	history.Push(editor.Save("v1"))
	editor.Write("timeout=99999")

	if snap, ok := history.Pop(); ok {
		editor.Restore(snap)
	}
	fmt.Printf("%q (cursor=%d)\n", editor.content, editor.cursor)
}
```

```java [Java]
import java.util.ArrayDeque;
import java.util.Deque;

class ConfigEditor {
    private String content = "";
    private int cursor = 0;

    // Clase interna estática inmutable: solo ConfigEditor accede a sus campos privados
    public static final class Snapshot {
        private final String label;
        private final String content;
        private final int cursor;

        private Snapshot(String label, String content, int cursor) {
            this.label = label;
            this.content = content;
            this.cursor = cursor;
        }

        public String label() { return label; }
    }

    public void write(String text) {
        this.content = text;
        this.cursor = text.length();
    }

    public Snapshot save(String label) {
        return new Snapshot(label, content, cursor);
    }

    public void restore(Snapshot snapshot) {
        this.content = snapshot.content;
        this.cursor = snapshot.cursor;
    }

    public String summary() {
        return "\"" + content + "\" (cursor=" + cursor + ")";
    }
}

class HistoryStack {
    private final Deque<ConfigEditor.Snapshot> stack = new ArrayDeque<>();
    public void push(ConfigEditor.Snapshot s) { stack.push(s); }
    public ConfigEditor.Snapshot pop() { return stack.isEmpty() ? null : stack.pop(); }
}
```
::

## Dónde aparece en el mundo real

- **Redux DevTools / Time-Travel Debugging:** cada estado inmutable del store es un snapshot al que puedes regresar con un clic.
- **Savepoints de transacciones SQL (`SAVEPOINT sp1` / `ROLLBACK TO sp1`):** capturas un punto intermedio de la transacción para revertir solo una parte.
- **Videojuegos y editores visuales:** checkpoints de partida o *autosave* periódico cada N minutos.
- **Event Sourcing (Snapshots):** cada 1,000 eventos se guarda un Memento del agregado para no tener que reproducir todo el historial desde cero al cargarlo.

## Criterio Senior: cuándo usarlo y cuándo NO

::callout{color="warning" icon="i-lucide-alert-triangle"}
**Consumo de memoria:** si el estado del objeto ocupa 20 MB (por ejemplo un canvas con capas de imágenes) y guardas un Memento tras cada clic, llenarás la RAM rápido. Establece un límite máximo en `HistoryStack` (buffer circular de últimos N snapshots) o usa **Command** para guardar deltas pequeños y Memento solo cada X cambios.
::

**Úsalo cuando:**
- Necesitas checkpoints, rollback o historial de versiones sin romper la encapsulación del objeto dueño del estado.
- Calcular la operación inversa (como en Command) es complejo o propenso a errores.

**Evítalo cuando:**
- El estado ya es un DTO inmutable plano de 3 campos (como en programación funcional pura): simplemente guardar referencias a los objetos inmutables anteriores ya te da Memento gratis sin clases extra.

## Mini-reto práctico

Modifica `HistoryStack` para aceptar un parámetro `maxSize` (por ejemplo `5`) de modo que, al superar ese límite, descarte el snapshot más antiguo y nunca consuma memoria sin control.
