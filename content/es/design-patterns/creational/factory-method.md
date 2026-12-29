---
title: "Factory Method: delega la creación de objetos sin acoplarte a clases concretas"
description: "Aprende el patrón Factory Method desde cero refactorizando un sistema real de notificaciones multicanal en TypeScript, Python, Go y Java."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: creational
order: 2
difficulty: beginner
tags: [design-patterns, creational, factory-method, oop]
image: /images/design-patterns/creational/factory-method.svg
---

Cuando tu código usa `new EmailNotifier()` directamente dentro de la lógica de negocio, quedas atado a esa clase concreta. **Factory Method** resuelve exactamente eso: define una interfaz o método para crear un objeto, pero **delega en las subclases (o fábricas concretas) qué implementación instanciar**.

::content-image{alt="Diagrama del patrón Factory Method" src="/images/design-patterns/creational/factory-method.svg"}
::

## El problema real

Tienes un servicio de alertas para tu aplicación. Al principio todo sale por correo electrónico (`EmailNotifier`). Un mes después, negocio pide enviar alertas urgentes por **SMS** y notificaciones in-app por **Push**.

## El enfoque ingenuo (el `if/else` que nunca deja de crecer)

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

¿Qué pasa cuando aparece WhatsApp, Slack o un canal distinto por cliente?
- Tienes que **abrir y modificar `AlertService`** cada vez que nace un canal nuevo (rompiendo el principio Abierto/Cerrado).
- `AlertService` termina conociendo credenciales, constructores y detalles de infraestructura de todos los proveedores.

## La idea del patrón Factory Method

Separas dos responsabilidades:
1. **Product (`Notifier`):** la interfaz común que todos los canales implementan (`send(to, message)`).
2. **Creator (`NotificationService`):** contiene la lógica común (ej. validar el mensaje, formatear, registrar auditoría) y llama a un **método fábrica** (`createNotifier()`) en lugar de usar `new` directamente.
3. **Concrete Creators (`EmailNotificationService`, `SmsNotificationService`):** sobrescriben únicamente `createNotifier()` para devolver el canal correcto.

## Implementación en varios lenguajes

::code-group
```ts [TypeScript]
// 1. Contrato del producto
interface Notifier {
  send(to: string, message: string): void;
}

// 2. Productos concretos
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

// 3. Creator abstracto: lógica común sin acoplarse a `new`
abstract class NotificationService {
  protected abstract createNotifier(): Notifier;

  public notify(to: string, rawMessage: string): void {
    const cleanMessage = rawMessage.trim();
    if (!cleanMessage) throw new Error("Message cannot be empty");

    const notifier = this.createNotifier();
    notifier.send(to, cleanMessage);
  }
}

// 4. Creators concretos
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

// Cliente: trabaja solo con la abstracción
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

// En Go no hay herencia de clases; Factory Method se expresa de forma
// idiomática pasando una función fábrica (NotifierFactory).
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

// Uso:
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

Es muy común confundirlos:
- **Simple Factory:** una sola función o clase con un `switch (type)` que devuelve una instancia (`createNotifier("sms")`). Es útil y suficiente cuando los tipos rara vez cambian.
- **Factory Method:** el patrón GoF real; elimina el `switch` central delegando la creación a subclases o funciones fábrica inyectables, permitiendo agregar nuevos tipos sin modificar código existente.

## Dónde lo ves en el mundo real

- **Java Standard Library:** `Calendar.getInstance()`, `NumberFormat.getInstance()`, `Collection.iterator()`.
- **Frameworks web (NestJS / Angular):** `useFactory` en providers permite construir instancias dinámicas según el entorno sin acoplar los consumidores.
- **Drivers y parsers:** fábricas de exportadores (`PdfExporter`, `ExcelExporter`, `CsvExporter`) compartiendo un flujo común de preparación de datos.

## Cuándo usarlo y cuándo NO

::callout{icon="i-lucide-lightbulb" color="primary"}
**Criterio Senior:** Usa Factory Method cuando **no sabes de antemano** todas las variantes concretas que habrá que crear, o cuando quieres que usuarios/módulos externos puedan extender tu lógica con nuevas implementaciones sin editar tu clase base.
::

- **Evítalo** si solo tienes una única implementación y no hay señal real de que vayan a existir otras: crear una jerarquía de `Creator` + `ConcreteCreator` + `Interface` + `ConcreteProduct` para un solo tipo es complejidad gratis.

## Mini-reto práctico

Agrega un tercer canal **`WhatsAppNotifier`** sin modificar ni una sola línea de `NotificationService` (o `Service` en Go). Luego añade un `MockNotifier` para verificar en un test que `notify()` rechaza mensajes vacíos y limpia espacios en blanco antes de llamar a `send()`.
