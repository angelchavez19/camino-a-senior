---
title: "Bridge: separa dos dimensiones de cambio y evita la explosión de clases"
description: "Aprende el patrón estructural Bridge desde cero evitando el crecimiento exponencial de subclases en un sistema de reportes y exportadores en TypeScript, Python, Go y Java."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: structural
order: 7
difficulty: intermediate
tags: [design-patterns, structural, bridge, composition]
image: /images/design-patterns/structural/bridge.svg
---

Cuando una clase empieza a variar en **dos ejes independientes al mismo tiempo**, la herencia se vuelve una trampa matemática: `3 tipos × 3 formatos = 9 clases`, y al agregar 1 tipo más terminas escribiendo 3 clases nuevas.

**Bridge** corta ese problema de raíz: divide una jerarquía monolítica en **dos jerarquías independientes** (la *Abstracción* y la *Implementación*) y las conecta mediante **composición**.

::content-image{alt="Diagrama del patrón Bridge separando tipos de reportes y exportadores" src="/images/design-patterns/structural/bridge.svg"}
::

## El problema real

Tienes un módulo de reportes ejecutivos en tu SaaS:
- **Eje 1 (Tipo de reporte):** `SalesReport` (ventas), `AuditReport` (auditoría), `AttendanceReport` (asistencia).
- **Eje 2 (Formato de salida):** `PDF`, `CSV`, `Excel`.

## El enfoque ingenuo (explosión combinatoria `M × N`)

```text
Report
├── SalesPdfReport
├── SalesCsvReport
├── SalesExcelReport
├── AuditPdfReport
├── AuditCsvReport
└── AuditExcelReport   // Cada nuevo formato duplica clases en todos los reportes
```

Si mañana te piden `JsonExporter`, tendrías que crear `SalesJsonReport`, `AuditJsonReport` y `AttendanceJsonReport`. Si cambia la lógica de negocio de `SalesReport`, tienes que editar 4 subclases distintas.

## La idea del patrón Bridge

1. **Abstracción (`Report`):** define qué datos prepara cada tipo de reporte (`SalesReport`, `AuditReport`) y mantiene una referencia a `ReportExporter` (ese enlace es el **puente**).
2. **Implementación (`ReportExporter`):** define únicamente cómo renderizar/exportar (`PdfExporter`, `CsvExporter`).
3. Ahora agregar un nuevo reporte o un nuevo formato es **lineal (`M + N`)**, no multiplicativo (`M × N`).

## Implementación en varios lenguajes

::code-group
```ts [TypeScript]
// Eje 2: Implementación (formatos de exportación)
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

// Eje 1: Abstracción (tipos de reporte) compuesta con el Bridge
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

// Combina libremente cualquier reporte con cualquier exportador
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

// Eje 2: Implementación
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

// Eje 1: Abstracciones independientes conectadas vía composición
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

## Bridge vs. Adapter (confusión frecuente)

- **Adapter** se aplica **después** de que el código ya existe, para hacer encajar dos interfaces incompatibles.
- **Bridge** se diseña **desde el principio** cuando sabes que dos dimensiones van a evolucionar de forma independiente.

## Cuándo usarlo y cuándo NO

- **Úsalo** cuando detectes dos ejes ortogonales de variación (ej. *Tipos de notificación × Canales de envío*, *Tipos de reporte × Formatos*, *Controles UI × Plataformas OS*).
- **Evítalo** si solo varía una dimensión: una sola interfaz (como en *Strategy*) es más simple y suficiente.

## Mini-reto práctico

Agrega un tercer exportador **`JsonExporter`** y un tercer reporte **`AttendanceReport`** y comprueba que solo necesitas crear **2 clases nuevas** para habilitar todas las combinaciones posibles.
