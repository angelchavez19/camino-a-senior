---
title: "Command: encapsula acciones como objetos para encolar, auditar o deshacer"
description: "Aprende el patrón Command desde cero implementando un editor con historial Undo y CommandBus desacoplado en TypeScript, Python, Go y Java."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: behavioral
order: 14
difficulty: intermediate
tags: [design-patterns, behavioral, command, undo-redo, cqrs]
image: /images/design-patterns/behavioral/command.svg
---

**Command** convierte una petición o acción en un **objeto independiente** que contiene toda la información necesaria para ejecutarla (y opcionalmente deshacerla). Al cosificar la acción como un objeto, puedes guardarla en un historial (*Undo/Redo*), encolarla en un worker, reintentarla tras un fallo o registrarla en un log de auditoría.

::content-image{alt="Diagrama del patrón Command con Invoker (CommandBus), interfaz Command y Receiver (DocumentBuffer)" src="/images/design-patterns/behavioral/command.svg"}
::

## El problema real

Estás construyendo un editor de documentos (o un panel administrativo con acciones críticas) donde distintas entradas —atajos de teclado, botones de barra de herramientas y macros— ejecutan operaciones sobre un `DocumentBuffer`: insertar texto, borrar los últimos N caracteres, etc. Además, el usuario exige **Ctrl+Z (Undo)** y un registro de auditoría de qué operaciones ocurrieron.

### El enfoque ingenuo (el dolor)

Llamar directamente a `buffer.append(...)` o `buffer.removeLast(...)` desde cada botón o atajo de teclado. El código funciona al inicio, pero en cuanto te piden `Undo`, colas diferidas o auditoría, descubres que no tienes dónde guardar los parámetros previos de cada operación ni una forma uniforme de revertirla.

## La idea del patrón desde cero

Command separa el **qué se quiere hacer** del **quién lo dispara** y del **quién sabe ejecutarlo**:

1. **Receiver (`DocumentBuffer`):** contiene la lógica real sobre los datos.
2. **Command (`InsertTextCommand`, `DeleteLastCommand`):** implementa `execute()` y `undo()`, almacenando los datos exactos necesarios para ejecutar y revertir la operación.
3. **Invoker (`CommandBus`):** recibe cualquier `Command`, llama `cmd.execute()` y lo apila en `history`. Para deshacer, simplemente hace `history.pop()?.undo()`.

## Implementación en varios lenguajes

::code-group
```ts [TypeScript]
// Receiver: conoce la lógica real del documento
class DocumentBuffer {
  private content = "";

  append(text: string): void {
    this.content += text;
  }

  removeLast(count: number): string {
    const start = Math.max(0, this.content.length - count);
    const removed = this.content.slice(start);
    this.content = this.content.slice(0, start);
    return removed;
  }

  get value(): string {
    return this.content;
  }
}

// Interfaz Command
interface Command {
  readonly label: string;
  execute(): void;
  undo(): void;
}

class InsertTextCommand implements Command {
  readonly label: string;

  constructor(
    private readonly buffer: DocumentBuffer,
    private readonly text: string,
  ) {
    this.label = `INSERT("${text}")`;
  }

  execute(): void {
    this.buffer.append(this.text);
  }

  undo(): void {
    this.buffer.removeLast(this.text.length);
  }
}

class DeleteLastCommand implements Command {
  readonly label: string;
  private deletedText = "";

  constructor(
    private readonly buffer: DocumentBuffer,
    private readonly count: number,
  ) {
    this.label = `DELETE(${count})`;
  }

  execute(): void {
    // Guardamos exactamente lo borrado para poder restaurarlo en undo()
    this.deletedText = this.buffer.removeLast(this.count);
  }

  undo(): void {
    this.buffer.append(this.deletedText);
  }
}

// Invoker: no sabe nada sobre DocumentBuffer
class CommandBus {
  private readonly history: Command[] = [];

  run(command: Command): void {
    command.execute();
    this.history.push(command);
  }

  undoLast(): void {
    const last = this.history.pop();
    last?.undo();
  }
}

const doc = new DocumentBuffer();
const bus = new CommandBus();

bus.run(new InsertTextCommand(doc, "Camino a "));
bus.run(new InsertTextCommand(doc, "Junior"));
bus.run(new DeleteLastCommand(doc, 6));
bus.run(new InsertTextCommand(doc, "Senior"));
console.log(doc.value); // "Camino a Senior"

bus.undoLast(); // deshace INSERT("Senior")
bus.undoLast(); // deshace DELETE(6)
console.log(doc.value); // "Camino a Junior"
```

```python [Python]
from abc import ABC, abstractmethod


class DocumentBuffer:
    def __init__(self) -> None:
        self._content = ""

    def append(self, text: str) -> None:
        self._content += text

    def remove_last(self, count: int) -> str:
        removed = self._content[-count:] if count > 0 else ""
        self._content = self._content[:-count] if count > 0 else self._content
        return removed

    @property
    def value(self) -> str:
        return self._content


class Command(ABC):
    @abstractmethod
    def execute(self) -> None: ...

    @abstractmethod
    def undo(self) -> None: ...


class InsertTextCommand(Command):
    def __init__(self, buffer: DocumentBuffer, text: str) -> None:
        self._buffer = buffer
        self._text = text

    def execute(self) -> None:
        self._buffer.append(self._text)

    def undo(self) -> None:
        self._buffer.remove_last(len(self._text))


class DeleteLastCommand(Command):
    def __init__(self, buffer: DocumentBuffer, count: int) -> None:
        self._buffer = buffer
        self._count = count
        self._deleted = ""

    def execute(self) -> None:
        self._deleted = self._buffer.remove_last(self._count)

    def undo(self) -> None:
        self._buffer.append(self._deleted)


class CommandBus:
    def __init__(self) -> None:
        self._history: list[Command] = []

    def run(self, cmd: Command) -> None:
        cmd.execute()
        self._history.append(cmd)

    def undo_last(self) -> None:
        if self._history:
            self._history.pop().undo()


doc = DocumentBuffer()
bus = CommandBus()
bus.run(InsertTextCommand(doc, "Camino a "))
bus.run(InsertTextCommand(doc, "Senior"))
print(doc.value)  # Camino a Senior
bus.undo_last()
print(doc.value)  # Camino a 
```

```go [Go]
package main

import "fmt"

type DocumentBuffer struct {
	content string
}

func (d *DocumentBuffer) Append(text string) {
	d.content += text
}

func (d *DocumentBuffer) RemoveLast(n int) string {
	if n >= len(d.content) {
		removed := d.content
		d.content = ""
		return removed
	}
	cut := len(d.content) - n
	removed := d.content[cut:]
	d.content = d.content[:cut]
	return removed
}

type Command interface {
	Execute()
	Undo()
}

type InsertTextCommand struct {
	buf  *DocumentBuffer
	text string
}

func (c *InsertTextCommand) Execute() { c.buf.Append(c.text) }
func (c *InsertTextCommand) Undo()    { c.buf.RemoveLast(len(c.text)) }

type DeleteLastCommand struct {
	buf     *DocumentBuffer
	count   int
	deleted string
}

func (c *DeleteLastCommand) Execute() { c.deleted = c.buf.RemoveLast(c.count) }
func (c *DeleteLastCommand) Undo()    { c.buf.Append(c.deleted) }

type CommandBus struct {
	history []Command
}

func (b *CommandBus) Run(cmd Command) {
	cmd.Execute()
	b.history = append(b.history, cmd)
}

func (b *CommandBus) UndoLast() {
	if len(b.history) == 0 {
		return
	}
	last := b.history[len(b.history)-1]
	b.history = b.history[:len(b.history)-1]
	last.Undo()
}

func main() {
	doc := &DocumentBuffer{}
	bus := &CommandBus{}

	bus.Run(&InsertTextCommand{buf: doc, text: "Hello "})
	bus.Run(&InsertTextCommand{buf: doc, text: "Go"})
	fmt.Println(doc.content) // Hello Go
	bus.UndoLast()
	fmt.Println(doc.content) // Hello 
}
```

```java [Java]
import java.util.ArrayDeque;
import java.util.Deque;

class DocumentBuffer {
    private final StringBuilder content = new StringBuilder();

    public void append(String text) { content.append(text); }

    public String removeLast(int count) {
        int start = Math.max(0, content.length() - count);
        String removed = content.substring(start);
        content.delete(start, content.length());
        return removed;
    }

    public String value() { return content.toString(); }
}

interface Command {
    void execute();
    void undo();
}

class InsertTextCommand implements Command {
    private final DocumentBuffer buffer;
    private final String text;

    InsertTextCommand(DocumentBuffer buffer, String text) {
        this.buffer = buffer;
        this.text = text;
    }

    @Override public void execute() { buffer.append(text); }
    @Override public void undo() { buffer.removeLast(text.length()); }
}

class CommandBus {
    private final Deque<Command> history = new ArrayDeque<>();

    public void run(Command command) {
        command.execute();
        history.push(command);
    }

    public void undoLast() {
        if (!history.isEmpty()) {
            history.pop().undo();
        }
    }
}
```
::

## Dónde aparece en el mundo real

- **CQRS (NestJS `@nestjs/cqrs`, MediatR en .NET):** cada caso de uso de escritura (`CreateOrderCommand`, `CancelInvoiceCommand`) es un objeto serializable despachado por un `CommandBus`.
- **Colas de trabajos (BullMQ, Celery, Sidekiq, SQS):** serializas un comando con su payload para ejecutarlo asíncronamente en un worker y reintentarlo si falla.
- **Migraciones de base de datos (Prisma, TypeORM, Flyway):** cada migración tiene `up()` (`execute`) y `down()` (`undo`).
- **Editores y herramientas creativas (Figma, VS Code, Neovim):** cada edición del usuario se modela como un comando reversible en el historial.

## Criterio Senior: cuándo usarlo y cuándo NO

::callout{color="info" icon="i-lucide-lightbulb"}
**Command vs. Memento para Undo:** Command guarda la *operación inversa* (muy eficiente en memoria si editas un documento de 50 MB). Memento guarda una *copia del estado completo* (más simple cuando la operación inversa es difícil de calcular). En editores complejos se combinan ambos.
::

**Úsalo cuando:**
- Necesitas **Undo/Redo**, colas de ejecución diferida, reintentos, transacciones compensatorias o registro de auditoría de acciones.
- Quieres desacoplar los disparadores (UI, CLI, webhook, cron) de la lógica de ejecución.

**Evítalo cuando:**
- Solo necesitas pasar un callback puntual sin estado ni `undo()`: en TypeScript, Python o Go una simple función `() => void` es mucho más limpia que crear una clase Command con un único método.

## Mini-reto práctico

Extiende `CommandBus` para soportar **`redo()`** usando una segunda pila (`redoStack`) que se limpie automáticamente cuando el usuario ejecute un comando nuevo después de haber hecho `undoLast()`.
