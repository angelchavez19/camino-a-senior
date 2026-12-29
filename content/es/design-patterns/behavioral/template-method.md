---
title: "Template Method: fija el esqueleto de un algoritmo y delega solo los pasos variables"
description: "Aprende el patrón Template Method desde cero construyendo un pipeline de importación de leads (CSV y JSON) en TypeScript, Python, Go y Java."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: behavioral
order: 21
difficulty: beginner
tags: [design-patterns, behavioral, template-method, inheritance, etl]
image: /images/design-patterns/behavioral/template-method.svg
---

**Template Method** define el **esqueleto fijo de un algoritmo** en un método base (`run()`) y delega algunos pasos específicos a subclases (o funciones inyectadas), permitiendo personalizar partes del proceso **sin alterar el orden general ni duplicar los pasos comunes**.

::content-image{alt="Diagrama del patrón Template Method mostrando DataImporter.run con pasos fijos y subclases CsvLeadImporter y JsonWebhookImporter" src="/images/design-patterns/behavioral/template-method.svg"}
::

## El problema real

Tu CRM importa contactos (leads) desde dos fuentes distintas: archivos **CSV** subidos por ventas y payloads **JSON** que llegan por webhook. Aunque el formato de entrada cambia, el pipeline completo siempre debe seguir exactamente el mismo orden:
1. **Parsear** los datos crudos al formato de registros.
2. **Normalizar** correos (minúsculas y sin espacios).
3. **Validar** que cada lead cumpla las reglas mínimas (con validaciones extra opcionales según la fuente).
4. **Persistir** los registros válidos y escribir un resumen de auditoría.

### El enfoque ingenuo (el dolor)

Escribir `CsvLeadImporter` y `JsonWebhookImporter` como dos clases independientes que repiten normalización, auditoría y persistencia. Un mes después alguien añade limpieza de duplicados en el importador CSV y se olvida de aplicarlo en el de JSON.

## La idea del patrón desde cero

1. En la clase base **`DataImporter`**, defines el **método plantilla** `run(raw)` (en Java marcado `final`) que ejecuta los 4 pasos en orden inmutable.
2. Los pasos comunes (`normalize`, `persist`) viven implementados una sola vez en la base.
3. Los pasos variables (`parse`) se declaran **abstractos** (obligatorios para cada subclase), y los pasos opcionales (`validate`) se exponen como **hooks** con una implementación por defecto que las subclases pueden sobrescribir si lo necesitan.

Esto encarna el *Principio de Hollywood*: **"No nos llames, nosotros te llamaremos"** — la clase base controla cuándo se invoca cada paso.

## Implementación en varios lenguajes

::code-group
```ts [TypeScript]
interface Lead {
  email: string;
  externalId?: string;
}

abstract class DataImporter {
  // Template Method: controla el orden exacto del pipeline
  run(raw: string): Lead[] {
    const parsed = this.parse(raw);
    const normalized = this.normalize(parsed);
    const valid = normalized.filter((lead) => this.validate(lead));
    this.persist(valid);
    return valid;
  }

  // Paso variable obligatorio
  protected abstract parse(raw: string): Lead[];

  // Paso compartido inmutable
  protected normalize(leads: Lead[]): Lead[] {
    return leads.map((l) => ({ ...l, email: l.email.trim().toLowerCase() }));
  }

  // Hook opcional con comportamiento por defecto
  protected validate(lead: Lead): boolean {
    return lead.email.includes("@");
  }

  protected persist(leads: Lead[]): void {
    console.log(`[Audit] Persisted ${leads.length} leads`);
  }
}

class CsvLeadImporter extends DataImporter {
  protected parse(raw: string): Lead[] {
    return raw
      .split("\n")
      .slice(1) // saltar cabecera
      .filter(Boolean)
      .map((line) => ({ email: line.split(",")[0] ?? "" }));
  }
}

class JsonWebhookImporter extends DataImporter {
  protected parse(raw: string): Lead[] {
    return JSON.parse(raw) as Lead[];
  }

  // Sobrescribe el hook para exigir externalId en webhooks
  protected override validate(lead: Lead): boolean {
    return super.validate(lead) && Boolean(lead.externalId);
  }
}

new CsvLeadImporter().run("email,name\n  ANA@DEV.IO ,Ana\ninvalid-email,Bob");
new JsonWebhookImporter().run('[{"email":"LUIS@DEV.IO","externalId":"wh_1"},{"email":"NOID@DEV.IO"}]');
```

```python [Python]
import json
from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass
class Lead:
    email: str
    external_id: str | None = None


class DataImporter(ABC):
    def run(self, raw: str) -> list[Lead]:
        parsed = self.parse(raw)
        normalized = self.normalize(parsed)
        valid = [lead for lead in normalized if self.validate(lead)]
        self.persist(valid)
        return valid

    @abstractmethod
    def parse(self, raw: str) -> list[Lead]: ...

    def normalize(self, leads: list[Lead]) -> list[Lead]:
        return [Lead(l.email.strip().lower(), l.external_id) for l in leads]

    def validate(self, lead: Lead) -> bool:
        return "@" in lead.email

    def persist(self, leads: list[Lead]) -> None:
        print(f"[Audit] Persisted {len(leads)} leads")


class CsvLeadImporter(DataImporter):
    def parse(self, raw: str) -> list[Lead]:
        lines = [line for line in raw.splitlines()[1:] if line.strip()]
        return [Lead(email=line.split(",")[0]) for line in lines]


class JsonWebhookImporter(DataImporter):
    def parse(self, raw: str) -> list[Lead]:
        return [Lead(**item) for item in json.loads(raw)]

    def validate(self, lead: Lead) -> bool:
        return super().validate(lead) and bool(lead.external_id)


CsvLeadImporter().run("email,name\n  ANA@DEV.IO ,Ana\nbad,Bob")
```

```go [Go]
package main

import (
	"encoding/json"
	"fmt"
	"strings"
)

type Lead struct {
	Email      string `json:"email"`
	ExternalID string `json:"external_id"`
}

// Go no tiene herencia clásica; Template Method se expresa por composición pasando los hooks en una interfaz
type ImporterSteps interface {
	Parse(raw string) []Lead
	Validate(lead Lead) bool
}

func RunImport(raw string, steps ImporterSteps) []Lead {
	parsed := steps.Parse(raw)
	valid := make([]Lead, 0, len(parsed))
	for _, lead := range parsed {
		lead.Email = strings.TrimSpace(strings.ToLower(lead.Email))
		if steps.Validate(lead) {
			valid = append(valid, lead)
		}
	}
	fmt.Printf("[Audit] Persisted %d leads\n", len(valid))
	return valid
}

type JsonWebhookSteps struct{}

func (JsonWebhookSteps) Parse(raw string) []Lead {
	var out []Lead
	_ = json.Unmarshal([]byte(raw), &out)
	return out
}

func (JsonWebhookSteps) Validate(l Lead) bool {
	return strings.Contains(l.Email, "@") && l.ExternalID != ""
}

func main() {
	leads := RunImport(`[{"email":" ANA@DEV.IO ","external_id":"wh_9"}]`, JsonWebhookSteps{})
	fmt.Println(leads)
}
```

```java [Java]
import java.util.*;

record Lead(String email, String externalId) {}

abstract class DataImporter {
    // final garantiza que ninguna subclase altere el orden del pipeline
    public final List<Lead> run(String raw) {
        List<Lead> parsed = parse(raw);
        List<Lead> normalized = parsed.stream()
            .map(l -> new Lead(l.email().trim().toLowerCase(), l.externalId()))
            .toList();
        List<Lead> valid = normalized.stream().filter(this::validate).toList();
        persist(valid);
        return valid;
    }

    protected abstract List<Lead> parse(String raw);

    protected boolean validate(Lead lead) {
        return lead.email().contains("@");
    }

    protected void persist(List<Lead> leads) {
        System.out.println("[Audit] Persisted " + leads.size() + " leads");
    }
}

class CsvLeadImporter extends DataImporter {
    @Override
    protected List<Lead> parse(String raw) {
        return Arrays.stream(raw.split("\n"))
            .skip(1)
            .filter(line -> !line.isBlank())
            .map(line -> new Lead(line.split(",")[0], null))
            .toList();
    }
}
```
::

## Dónde aparece en el mundo real

- **Frameworks de testing (Vitest, Jest, JUnit, pytest):** `beforeAll → beforeEach → test → afterEach → afterAll` es un Template Method donde el runner controla el ciclo de vida y tú solo rellenas los hooks.
- **Ciclo de vida de componentes (Vue, Angular, React):** `onMounted`, `ngOnInit`, `onUnmounted` son hooks llamados por el motor del framework.
- **Spring Framework (`JdbcTemplate`, `AbstractRoutingDataSource`) y Java `HttpServlet`:** abren/cierran recursos y enrutan `doGet`/`doPost` dentro de un flujo fijo.

## Criterio Senior: cuándo usarlo y cuándo NO

::callout{color="warning" icon="i-lucide-alert-triangle"}
**Herencia vs. Composición (Template Method vs. Strategy):** Template Method clásico usa **herencia**, lo cual acopla rígidamente las subclases a la clase padre y dificulta combinar variaciones (ej. CSV + validación estricta + destino S3). Si los pasos empiezan a combinarse en múltiples dimensiones, prefiere la versión de **composición** (como el ejemplo en Go) o **Strategy** inyectando funciones para cada paso.
::

**Úsalo cuando:**
- Tienes un flujo secuencial invariante (ETL, pipelines de validación, ciclos de vida) donde solo cambian 1 o 2 pasos internos.
- Quieres evitar que las subclases olviden pasos críticos de seguridad, auditoría o cierre de recursos.

**Evítalo cuando:**
- Cada variante termina sobrescribiendo casi todos los pasos o necesita saltarse partes del flujo base: eso es señal de que el esqueleto no es realmente compartido.

## Mini-reto práctico

Agrega un hook opcional `afterPersist(leads)` a `DataImporter` para que `JsonWebhookImporter` envíe una notificación solo cuando se haya persistido al menos 1 lead válido, sin afectar a `CsvLeadImporter`.
