---
title: "Factory Method: Delegate Object Creation Without Tight Coupling"
description: "Learn the Factory Method design pattern from scratch by refactoring a real multi-channel notification service in TypeScript, Python, Go, and Java."
date: 2026-12-29
locale: en
category: design-patterns
subcategory: creational
order: 2
difficulty: beginner
tags: [design-patterns, creational, factory-method, oop]
image: /images/design-patterns/creational/factory-method.svg
---

When business logic calls `new EmailNotifier()` directly, it becomes tightly coupled to that concrete class. **Factory Method** solves this by defining an interface or method for creating an object, while **letting subclasses (or concrete factories) decide which concrete implementation to instantiate**.

::content-image{alt="Factory Method pattern diagram" src="/images/design-patterns/creational/factory-method.svg"}
::

## The Real Problem

Suppose you maintain an alerting service. On day one, every alert goes out via email (`EmailNotifier`). A month later, product asks for urgent **SMS** alerts and **Push** notifications.

## The Naive Approach (The Growing `if/else`)

```ts
class AlertService {
  sendAlert(channel: "email" | "sms" | "push", to: string, body: string) {
    if (channel === "email") {
      const sender = new EmailNotifier("smtp.company.com");
      sender.send(to, body);
    } else if (channel === "sms") {
      const sender = new SmsNotifier("twilio-api-key");
      sender.send(to, body);
    } else if (channel === "push") {
      const sender = new PushNotifier("firebase-key");
      sender.send(to, body);
    }
  }
}
```

What happens when WhatsApp, Slack, or tenant-specific providers arrive?
- You must **edit `AlertService`** every time a channel is added (violating the Open/Closed Principle).
- `AlertService` ends up knowing credentials, constructors, and SDK details for every provider.

## How Factory Method Works

Split the responsibilities into three clean roles:
1. **Product (`Notifier`):** the shared contract every channel implements (`send(to, message)`).
2. **Creator (`NotificationService`):** owns the shared workflow (validation, trimming, audit logging) and calls a **factory method** (`createNotifier()`) instead of calling `new` directly.
3. **Concrete Creators (`EmailNotificationService`, `SmsNotificationService`):** override only `createNotifier()` to return the right concrete product.

## Multi-Language Implementation

::code-group
```ts [TypeScript]
// 1. Product contract
interface Notifier {
  send(to: string, message: string): void;
}

// 2. Concrete products
class EmailNotifier implements Notifier {
  send(to: string, message: string): void {
    console.log(`[EMAIL] To ${to}: ${message}`);
  }
}

class SmsNotifier implements Notifier {
  send(to: string, message: string): void {
    console.log(`[SMS] To ${to}: ${message}`);
  }
}

// 3. Abstract Creator: shared workflow without hardcoding `new`
abstract class NotificationService {
  protected abstract createNotifier(): Notifier;

  public notify(to: string, rawMessage: string): void {
    const cleanMessage = rawMessage.trim();
    if (!cleanMessage) throw new Error("Message cannot be empty");

    const notifier = this.createNotifier();
    notifier.send(to, cleanMessage);
  }
}

// 4. Concrete Creators
class EmailNotificationService extends NotificationService {
  protected createNotifier(): Notifier {
    return new EmailNotifier();
  }
}

class SmsNotificationService extends NotificationService {
  protected createNotifier(): Notifier {
    return new SmsNotifier();
  }
}

// Client code depends only on the abstraction
function alertUser(service: NotificationService, target: string): void {
  service.notify(target, "Your invoice is ready.");
}

alertUser(new EmailNotificationService(), "ana@example.com");
alertUser(new SmsNotificationService(), "+51999888777");
```

```python [Python]
from abc import ABC, abstractmethod


class Notifier(ABC):
    @abstractmethod
    def send(self, to: str, message: str) -> None:
        pass


class EmailNotifier(Notifier):
    def send(self, to: str, message: str) -> None:
        print(f"[EMAIL] To {to}: {message}")


class SmsNotifier(Notifier):
    def send(self, to: str, message: str) -> None:
        print(f"[SMS] To {to}: {message}")


class NotificationService(ABC):
    @abstractmethod
    def create_notifier(self) -> Notifier:
        pass

    def notify(self, to: str, raw_message: str) -> None:
        clean_message = raw_message.strip()
        if not clean_message:
            raise ValueError("Message cannot be empty")
        notifier = self.create_notifier()
        notifier.send(to, clean_message)


class EmailNotificationService(NotificationService):
    def create_notifier(self) -> Notifier:
        return EmailNotifier()


class SmsNotificationService(NotificationService):
    def create_notifier(self) -> Notifier:
        return SmsNotifier()


def alert_user(service: NotificationService, target: str) -> None:
    service.notify(target, "Your invoice is ready.")


alert_user(EmailNotificationService(), "ana@example.com")
alert_user(SmsNotificationService(), "+51999888777")
```

```go [Go]
package notifications

import (
	"errors"
	"fmt"
	"strings"
)

// Go has no class inheritance; idiomatic Factory Method injects a
// factory function (NotifierFactory).
type Notifier interface {
	Send(to, message string)
}

type NotifierFactory func() Notifier

type EmailNotifier struct{}

func (EmailNotifier) Send(to, message string) {
	fmt.Printf("[EMAIL] To %s: %s\n", to, message)
}

type SmsNotifier struct{}

func (SmsNotifier) Send(to, message string) {
	fmt.Printf("[SMS] To %s: %s\n", to, message)
}

type Service struct {
	createNotifier NotifierFactory
}

func NewService(factory NotifierFactory) *Service {
	return &Service{createNotifier: factory}
}

func (s *Service) Notify(to, rawMessage string) error {
	clean := strings.TrimSpace(rawMessage)
	if clean == "" {
		return errors.New("message cannot be empty")
	}
	notifier := s.createNotifier()
	notifier.Send(to, clean)
	return nil
}

// Usage:
// emailSvc := NewService(func() Notifier { return EmailNotifier{} })
// smsSvc   := NewService(func() Notifier { return SmsNotifier{} })
```

```java [Java]
interface Notifier {
    void send(String to, String message);
}

class EmailNotifier implements Notifier {
    @Override
    public void send(String to, String message) {
        System.out.println("[EMAIL] To " + to + ": " + message);
    }
}

class SmsNotifier implements Notifier {
    @Override
    public void send(String to, String message) {
        System.out.println("[SMS] To " + to + ": " + message);
    }
}

abstract class NotificationService {
    protected abstract Notifier createNotifier();

    public void notifyUser(String to, String rawMessage) {
        String clean = rawMessage.trim();
        if (clean.isEmpty()) {
            throw new IllegalArgumentException("Message cannot be empty");
        }
        Notifier notifier = createNotifier();
        notifier.send(to, clean);
    }
}

class EmailNotificationService extends NotificationService {
    @Override
    protected Notifier createNotifier() {
        return new EmailNotifier();
    }
}

class SmsNotificationService extends NotificationService {
    @Override
    protected Notifier createNotifier() {
        return new SmsNotifier();
    }
}
```
::

## Simple Factory vs. Factory Method

People often mix them up:
- **Simple Factory:** A single helper function with a `switch (type)` returning an instance (`createNotifier("sms")`). Totally fine when the variants rarely change.
- **Factory Method:** The GoF pattern; removes the central `switch` by delegating creation to subclasses or injected factory functions so new types can be added without modifying existing code.

## Where You See It in the Real World

- **Java Standard Library:** `Calendar.getInstance()`, `NumberFormat.getInstance()`, `Collection.iterator()`.
- **Web Frameworks (NestJS / Angular):** `useFactory` providers build environment-specific instances without coupling consumers.
- **Exporters & Parsers:** Report exporters (`PdfExporter`, `ExcelExporter`, `CsvExporter`) sharing a common data-preparation pipeline.

## When to Use It (and When Not To)

::callout{icon="i-lucide-lightbulb" color="primary"}
**Senior Judgment:** Reach for Factory Method when you **cannot know all concrete variants up front**, or when other modules/plugins need to plug in new implementations without modifying your core service.
::

- **Skip it** if you only have one concrete implementation and no real sign that another is coming—an abstract creator hierarchy for a single class is unnecessary ceremony.

## Practice Challenge

Add a third channel **`WhatsAppNotifier`** without editing a single line of `NotificationService` (or `Service` in Go). Then add a `MockNotifier` to test that `notify()` rejects empty strings and trims whitespace before calling `send()`.
