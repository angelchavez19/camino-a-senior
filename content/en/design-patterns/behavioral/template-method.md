---
title: "Template Method: Lock an Algorithm Skeleton and Delegate Only Varying Steps"
description: "Learn the Template Method behavioral pattern from scratch by building a CSV/JSON lead import pipeline in TypeScript, Python, Go, and Java."
date: 2026-12-29
locale: en
category: design-patterns
subcategory: behavioral
order: 21
difficulty: beginner
tags: [design-patterns, behavioral, template-method, inheritance, etl]
image: /images/design-patterns/behavioral/template-method.svg
---

**Template Method** defines the **fixed skeleton of an algorithm** in a base method (`run()`) and delegates specific variable steps to subclasses (or injected hooks), letting you customize parts of a workflow **without changing its overall order or duplicating shared steps**.

::content-image{alt="Template Method diagram showing DataImporter.run with fixed steps and CsvLeadImporter / JsonWebhookImporter overrides" src="/images/design-patterns/behavioral/template-method.svg"}
::

## The Real Problem

Your CRM imports contacts (leads) from two sources: **CSV** uploads from sales reps and **JSON** webhook payloads. Although the input format differs, every import must execute in the exact same order:
1. **Parse** raw input into structured lead records.
2. **Normalize** emails (lowercase, trimmed).
3. **Validate** each lead (with optional extra checks per source).
4. **Persist** valid records and emit an audit log.

### The Naive Approach (the Pain)

Writing `CsvLeadImporter` and `JsonWebhookImporter` as two standalone classes that duplicate normalization, persistence, and auditing. A month later someone adds deduplication to the CSV importer and forgets to add it to the JSON importer.

## The Pattern from Scratch

1. In the base **`DataImporter`**, define the **template method** `run(raw)` (marked `final` in Java) enforcing the 4-step sequence.
2. Shared steps (`normalize`, `persist`) live once in the base class.
3. Varying steps (`parse`) are declared **abstract** (required), while optional customization points (`validate`) become **hooks** with sensible defaults.

This is the *Hollywood Principle*: **"Don't call us, we'll call you"**—the base template orchestrates when each step runs.

## Multi-Language Implementation

::code-group
```ts [TypeScript]
interface Lead {
  email: string;
  externalId?: string;
}

abstract class DataImporter {
  // Template Method: enforces exact pipeline order
  run(raw: string): Lead[] {
    const parsed = this.parse(raw);
    const normalized = this.normalize(parsed);
    const valid = normalized.filter((lead) => this.validate(lead));
    this.persist(valid);
    return valid;
  }

  // Required varying step
  protected abstract parse(raw: string): Lead[];

  // Shared invariant step
  protected normalize(leads: Lead[]): Lead[] {
    return leads.map((l) => ({ ...l, email: l.email.trim().toLowerCase() }));
  }

  // Optional hook with default behavior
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
      .slice(1) // skip header row
      .filter(Boolean)
      .map((line) => ({ email: line.split(",")[0] ?? "" }));
  }
}

class JsonWebhookImporter extends DataImporter {
  protected parse(raw: string): Lead[] {
    return JSON.parse(raw) as Lead[];
  }

  // Override hook to require externalId for webhooks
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

// Go avoids class inheritance; Template Method is expressed cleanly via composition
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
    // final guarantees subclasses cannot alter the pipeline order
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

## Where It Shows Up in Real Life

- **Test runners (Vitest, Jest, JUnit, pytest):** `beforeAll → beforeEach → test → afterEach → afterAll` is a Template Method where the runner owns execution order and you fill in the hooks.
- **Component lifecycles (Vue, Angular, React):** `onMounted`, `ngOnInit`, `onUnmounted` are hooks invoked by the framework runtime.
- **Spring Framework (`JdbcTemplate`) & Java `HttpServlet`:** handle connection/transaction setup and dispatch `doGet`/`doPost` inside a locked flow.

## Senior Judgment: When to Use It (and When Not To)

::callout{color="warning" icon="i-lucide-alert-triangle"}
**Inheritance vs. Composition (Template Method vs. Strategy):** Classic Template Method relies on **inheritance**, tightly coupling subclasses to the base class and making multi-axis combinations (e.g., CSV + strict validation + S3 sink) awkward. When steps vary along several independent axes, prefer **composition** (like the Go example) or **Strategy** with injected functions.
::

**Use it when:**
- You have an invariant sequential workflow (ETL pipelines, lifecycle hooks) where only 1–2 internal steps vary.
- You want to guarantee subclasses cannot skip critical auditing, cleanup, or security steps.

**Skip it when:**
- Every concrete implementation overrides almost every method or needs to skip steps in the base skeleton—that means the workflow is not truly shared.

## Practice Challenge

Add an optional `afterPersist(leads)` hook to `DataImporter` so `JsonWebhookImporter` logs a webhook summary only when at least 1 valid lead was persisted, without affecting `CsvLeadImporter`.
