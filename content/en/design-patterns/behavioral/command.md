---
title: "Command: Encapsulate Actions as Objects to Queue, Audit, or Undo Them"
description: "Learn the Command behavioral pattern from scratch by building a decoupled CommandBus with Undo history in TypeScript, Python, Go, and Java."
date: 2026-12-29
locale: en
category: design-patterns
subcategory: behavioral
order: 14
difficulty: intermediate
tags: [design-patterns, behavioral, command, undo-redo, cqrs]
image: /images/design-patterns/behavioral/command.svg
---

**Command** turns an action or request into a **standalone object** carrying everything needed to execute—and optionally undo—it. Once an operation is an object, you can push it onto an Undo/Redo stack, enqueue it in a background worker, retry it after a failure, or write it to an audit log.

::content-image{alt="Command pattern diagram showing Invoker (CommandBus), Command interface, and Receiver (DocumentBuffer)" src="/images/design-patterns/behavioral/command.svg"}
::

## The Real Problem

Imagine building a document editor (or an admin tool with critical mutations) where toolbar buttons, keyboard shortcuts, and macros all perform operations on a `DocumentBuffer`: inserting text, deleting the last N characters, and so on. Users now require **Ctrl+Z (Undo)** plus an audit trail of every action taken.

### The Naive Approach (the Pain)

Calling `buffer.append(...)` or `buffer.removeLast(...)` directly from every button or handler works at first—until you need Undo, deferred queues, or auditing. Suddenly there is nowhere clean to store the exact arguments or inverse data for each action.

## The Pattern from Scratch

Command separates **what needs to happen** from **who triggers it** and **who knows how to do the work**:

1. **Receiver (`DocumentBuffer`):** holds the real domain state and methods.
2. **Command (`InsertTextCommand`, `DeleteLastCommand`):** implements `execute()` and `undo()`, capturing the exact payload needed to perform and reverse the change.
3. **Invoker (`CommandBus`):** runs any `Command` via `cmd.execute()` and stores it in `history`. Undoing is just `history.pop()?.undo()`.

## Multi-Language Implementation

::code-group
```ts [TypeScript]
// Receiver: owns the real document logic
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
    // Capture deleted slice so undo() can restore it accurately
    this.deletedText = this.buffer.removeLast(this.count);
  }

  undo(): void {
    this.buffer.append(this.deletedText);
  }
}

// Invoker: knows nothing about DocumentBuffer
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

bus.run(new InsertTextCommand(doc, "Road to "));
bus.run(new InsertTextCommand(doc, "Junior"));
bus.run(new DeleteLastCommand(doc, 6));
bus.run(new InsertTextCommand(doc, "Senior"));
console.log(doc.value); // "Road to Senior"

bus.undoLast(); // undoes INSERT("Senior")
bus.undoLast(); // undoes DELETE(6)
console.log(doc.value); // "Road to Junior"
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
bus.run(InsertTextCommand(doc, "Road to "))
bus.run(InsertTextCommand(doc, "Senior"))
print(doc.value)  # Road to Senior
bus.undo_last()
print(doc.value)  # Road to 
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

## Where It Shows Up in Real Life

- **CQRS (`@nestjs/cqrs`, MediatR in .NET):** every write use case (`CreateOrderCommand`, `CancelInvoiceCommand`) is a serializable object dispatched through a `CommandBus`.
- **Background job queues (BullMQ, Celery, Sidekiq, SQS):** you serialize a command + payload to execute asynchronously on a worker with retry support.
- **Database migrations (Prisma, TypeORM, Flyway):** every migration pairs `up()` (`execute`) with `down()` (`undo`).
- **Editors & design tools (Figma, VS Code, Neovim):** edits are stored as reversible command objects in the history tree.

## Senior Judgment: When to Use It (and When Not To)

::callout{color="info" icon="i-lucide-lightbulb"}
**Command vs. Memento for Undo:** Command stores the *inverse operation* (very memory-efficient on large 50 MB documents). Memento stores a *state snapshot* (simpler when inverting an operation is hard). Production editors often combine both.
::

**Use it when:**
- You need **Undo/Redo**, deferred job queues, retries, compensating transactions, or action audit logs.
- You want to decouple action triggers (UI, CLI, webhooks, crons) from execution logic.

**Skip it when:**
- You only need a one-off callback without history or `undo()`: in TypeScript, Python, or Go, a plain function `() => void` beats a single-method Command class.

## Practice Challenge

Extend `CommandBus` with **`redo()`** using a second stack (`redoStack`), making sure `redoStack` clears whenever a new command runs after an `undoLast()`.
