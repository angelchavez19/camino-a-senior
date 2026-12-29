---
title: "Memento: Capture and Restore State Snapshots Without Breaking Encapsulation"
description: "Learn the Memento behavioral pattern from scratch by building immutable state checkpoints for a config editor in TypeScript, Python, Go, and Java."
date: 2026-12-29
locale: en
category: design-patterns
subcategory: behavioral
order: 17
difficulty: intermediate
tags: [design-patterns, behavioral, memento, snapshots, encapsulation]
image: /images/design-patterns/behavioral/memento.svg
---

**Memento** lets you capture an object's internal state as a point-in-time snapshot and restore it later **without exposing the object's private fields** to outside code.

::content-image{alt="Memento pattern diagram showing Originator (ConfigEditor), immutable Memento (EditorSnapshot), and Caretaker (HistoryStack)" src="/images/design-patterns/behavioral/memento.svg"}
::

## The Real Problem

You have a `ConfigEditor` (or workflow designer) holding private internal state: text content, cursor position, formatting flags, and metadata. Users need **checkpoints / rollback** to recover previous versions after bad edits.

### The Naive Approach (the Pain)

Having an external `HistoryManager` read every property of `ConfigEditor` (`editor.content`, `editor.cursor`, `editor.tabSize`...) into a plain map and write them back field by field:
- You break encapsulation by making internal fields public.
- Renaming or refactoring a private field inside `ConfigEditor` breaks `HistoryManager`.

## The Pattern from Scratch

Memento splits ownership across three clean roles:
1. **Originator (`ConfigEditor`):** the only class that knows how to create a snapshot (`save()`) and restore itself from one (`restore(memento)`).
2. **Memento (`EditorSnapshot`):** an **immutable** value object holding the captured state. To external code it is opaque—exposing only lightweight metadata like `label` or `createdAt`.
3. **Caretaker (`HistoryStack`):** stores the stack of mementos and decides *when* to save or restore, without ever reading or mutating snapshot internals.

## Multi-Language Implementation

::code-group
```ts [TypeScript]
// Immutable Memento: Caretaker only sees public metadata
class EditorSnapshot {
  constructor(
    public readonly label: string,
    private readonly content: string,
    private readonly cursor: number,
  ) {}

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

// Caretaker: stores opaque tokens without touching internals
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

// In Go, unexported fields guarantee package-level encapsulation:
// external packages can hold EditorSnapshot without reading or mutating content/cursor.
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

    // Immutable nested class: only ConfigEditor can access its private fields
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

## Where It Shows Up in Real Life

- **Redux DevTools / Time-Travel Debugging:** every immutable state tree acts as a snapshot you can jump back to.
- **SQL Transaction Savepoints (`SAVEPOINT sp1` / `ROLLBACK TO sp1`):** capture an intermediate database state to roll back partially.
- **Games & creative tools:** level checkpoints and periodic autosaves.
- **Event Sourcing (Aggregate Snapshots):** persisting a snapshot every 1,000 events avoids replaying an aggregate's entire event log from day one.

## Senior Judgment: When to Use It (and When Not To)

::callout{color="warning" icon="i-lucide-alert-triangle"}
**Memory footprint:** If an object holds 20 MB of data (like a layered canvas) and you capture a snapshot on every click, RAM explodes quickly. Cap `HistoryStack` with a bounded ring buffer or combine **Command** (tiny diffs) with periodic Memento checkpoints.
::

**Use it when:**
- You need checkpoints, rollback, or version history without leaking private fields.
- Computing an exact inverse operation (as required by Command) is error-prone.

**Skip it when:**
- Your state is already a small immutable value object—keeping references to previous immutable values gives you Memento for free.

## Practice Challenge

Add a `maxSize` limit (e.g., `5`) to `HistoryStack` so pushing beyond the limit automatically drops the oldest snapshot and keeps memory bounded.
