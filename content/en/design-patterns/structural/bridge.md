---
title: "Bridge: Decouple Two Independent Dimensions and Avoid Class Explosion"
description: "Learn the structural Bridge pattern from scratch to prevent M x N subclass explosion in a reporting and export system using TypeScript, Python, Go, and Java."
date: 2026-12-29
locale: en
category: design-patterns
subcategory: structural
order: 7
difficulty: intermediate
tags: [design-patterns, structural, bridge, composition]
image: /images/design-patterns/structural/bridge.svg
---

When a class varies along **two independent dimensions at the same time**, inheritance turns into a combinatorial trap: `3 report types × 3 formats = 9 classes`, and adding one more format forces you to write 3 new subclasses.

**Bridge** eliminates that explosion by splitting a monolithic hierarchy into **two independent hierarchies** (*Abstraction* and *Implementation*) connected via **composition**.

::content-image{alt="Bridge pattern diagram decoupling report types from output exporters" src="/images/design-patterns/structural/bridge.svg"}
::

## The Real Problem

Your SaaS needs an executive reporting module:
- **Axis 1 (Report type):** `SalesReport`, `AuditReport`, `AttendanceReport`.
- **Axis 2 (Output format):** `PDF`, `CSV`, `Excel`.

## The Naive Approach (`M × N` Class Explosion)

```text
Report
├── SalesPdfReport
├── SalesCsvReport
├── SalesExcelReport
├── AuditPdfReport
├── AuditCsvReport
└── AuditExcelReport   // Every new format multiplies subclasses across all reports
```

Adding `JsonExporter` forces you to add `SalesJsonReport`, `AuditJsonReport`, and `AttendanceJsonReport`. Changing business rules in `SalesReport` means editing 4 separate subclasses.

## How Bridge Works

1. **Abstraction (`Report`):** defines what data each report assembles (`SalesReport`, `AuditReport`) and holds a reference to `ReportExporter` (that reference is the **bridge**).
2. **Implementation (`ReportExporter`):** defines purely how data gets rendered (`PdfExporter`, `CsvExporter`).
3. Growth becomes **linear (`M + N`)** instead of multiplicative (`M × N`).

## Multi-Language Implementation

::code-group
```ts [TypeScript]
// Axis 2: Implementation (output formats)
interface ReportExporter {
  export(title: string, rows: string[][]): string;
}

class PdfExporter implements ReportExporter {
  export(title: string, rows: string[][]): string {
    return `[PDF] ${title} | ${rows.length} rows rendered`;
  }
}

class CsvExporter implements ReportExporter {
  export(title: string, rows: string[][]): string {
    const body = rows.map((r) => r.join(",")).join("\n");
    return `# ${title}\n${body}`;
  }
}

// Axis 1: Abstraction composed across the Bridge
abstract class Report {
  constructor(protected readonly exporter: ReportExporter) {}
  abstract generate(): string;
}

class SalesReport extends Report {
  constructor(exporter: ReportExporter, private readonly sales: [string, string][]) {
    super(exporter);
  }

  generate(): string {
    return this.exporter.export("Monthly Sales", this.sales);
  }
}

class AuditReport extends Report {
  constructor(exporter: ReportExporter, private readonly events: string[]) {
    super(exporter);
  }

  generate(): string {
    const rows = this.events.map((evt, idx) => [String(idx + 1), evt]);
    return this.exporter.export("Security Audit", rows);
  }
}

// Mix and match any report with any exporter freely
const salesCsv = new SalesReport(new CsvExporter(), [["Pro Plan", "$49"]]);
const auditPdf = new AuditReport(new PdfExporter(), ["LOGIN_OK", "ROLE_UPDATED"]);
console.log(salesCsv.generate());
console.log(auditPdf.generate());
```

```python [Python]
from abc import ABC, abstractmethod


class ReportExporter(ABC):
    @abstractmethod
    def export(self, title: str, rows: list[list[str]]) -> str: ...


class PdfExporter(ReportExporter):
    def export(self, title: str, rows: list[list[str]]) -> str:
        return f"[PDF] {title} | {len(rows)} rows rendered"


class CsvExporter(ReportExporter):
    def export(self, title: str, rows: list[list[str]]) -> str:
        body = "\n".join(",".join(r) for r in rows)
        return f"# {title}\n{body}"


class Report(ABC):
    def __init__(self, exporter: ReportExporter) -> None:
        self._exporter = exporter

    @abstractmethod
    def generate(self) -> str: ...


class SalesReport(Report):
    def __init__(self, exporter: ReportExporter, sales: list[list[str]]) -> None:
        super().__init__(exporter)
        self._sales = sales

    def generate(self) -> str:
        return self._exporter.export("Monthly Sales", self._sales)


class AuditReport(Report):
    def __init__(self, exporter: ReportExporter, events: list[str]) -> None:
        super().__init__(exporter)
        self._events = events

    def generate(self) -> str:
        rows = [[str(i + 1), evt] for i, evt in enumerate(self._events)]
        return self._exporter.export("Security Audit", rows)
```

```go [Go]
package reports

import (
	"fmt"
	"strings"
)

// Axis 2: Implementation
type Exporter interface {
	Export(title string, rows [][]string) string
}

type PdfExporter struct{}

func (PdfExporter) Export(title string, rows [][]string) string {
	return fmt.Sprintf("[PDF] %s | %d rows rendered", title, len(rows))
}

type CsvExporter struct{}

func (CsvExporter) Export(title string, rows [][]string) string {
	lines := make([]string, 0, len(rows)+1)
	lines = append(lines, "# "+title)
	for _, r := range rows {
		lines = append(lines, strings.Join(r, ","))
	}
	return strings.Join(lines, "\n")
}

// Axis 1: Independent abstractions bridged via composition
type SalesReport struct {
	exporter Exporter
	sales    [][]string
}

func NewSalesReport(exporter Exporter, sales [][]string) *SalesReport {
	return &SalesReport{exporter: exporter, sales: sales}
}

func (r *SalesReport) Generate() string {
	return r.exporter.Export("Monthly Sales", r.sales)
}

type AuditReport struct {
	exporter Exporter
	events   []string
}

func NewAuditReport(exporter Exporter, events []string) *AuditReport {
	return &AuditReport{exporter: exporter, events: events}
}

func (r *AuditReport) Generate() string {
	rows := make([][]string, len(r.events))
	for i, evt := range r.events {
		rows[i] = []string{fmt.Sprintf("%d", i+1), evt}
	}
	return r.exporter.Export("Security Audit", rows)
}
```

```java [Java]
import java.util.List;
import java.util.stream.Collectors;

interface ReportExporter {
    String export(String title, List<List<String>> rows);
}

class PdfExporter implements ReportExporter {
    public String export(String title, List<List<String>> rows) {
        return "[PDF] " + title + " | " + rows.size() + " rows rendered";
    }
}

class CsvExporter implements ReportExporter {
    public String export(String title, List<List<String>> rows) {
        String body = rows.stream()
            .map(r -> String.join(",", r))
            .collect(Collectors.joining("\n"));
        return "# " + title + "\n" + body;
    }
}

abstract class Report {
    protected final ReportExporter exporter;

    protected Report(ReportExporter exporter) {
        this.exporter = exporter;
    }

    abstract String generate();
}

class SalesReport extends Report {
    private final List<List<String>> sales;

    SalesReport(ReportExporter exporter, List<List<String>> sales) {
        super(exporter);
        this.sales = sales;
    }

    @Override
    String generate() {
        return exporter.export("Monthly Sales", sales);
    }
}
```
::

## Bridge vs. Adapter

- **Adapter** is applied *after* code already exists to make incompatible interfaces fit together.
- **Bridge** is designed *up front* when you anticipate two orthogonal dimensions evolving independently.

## When to Use It (and When Not To)

- **Use it** when you genuinely have two independent axes of change (*Report Types × Export Formats*, *UI Controls × OS Themes*, *Notification Types × Channels*).
- **Skip it** if only one dimension varies—a plain interface or *Strategy* is simpler.

## Practice Challenge

Add a **`JsonExporter`** and an **`AttendanceReport`** and notice that just **2 new classes** unlock every combination automatically.
