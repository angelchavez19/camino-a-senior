---
title: "Abstract Factory: crea familias completas de objetos compatibles entre sí"
description: "Aprende Abstract Factory desde cero con un caso real de infraestructura Cloud (AWS vs Local) en TypeScript, Python, Go y Java, y en qué se diferencia de Factory Method."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: creational
order: 3
difficulty: intermediate
tags: [design-patterns, creational, abstract-factory, aws]
image: /images/design-patterns/creational/abstract-factory.svg
---

Si **Factory Method** crea *un solo producto*, **Abstract Factory** da un paso más: te permite crear **familias completas de objetos relacionados** garantizando que todos pertenezcan a la misma variante y sean compatibles entre sí, sin que el cliente conozca sus clases concretas.

::content-image{alt="Diagrama del patrón Abstract Factory con infraestructura AWS vs Local" src="/images/design-patterns/creational/abstract-factory.svg"}
::

## El problema real

Imagina una aplicación de almacenamiento de archivos (como un clon de Google Drive) que necesita dos piezas de infraestructura que trabajan juntas:
1. Un **ObjectStorage** para subir y leer archivos.
2. Un **MessageQueue** para encolar trabajos asíncronos (por ejemplo, generar miniaturas cuando se sube una imagen).

En **producción** usas **AWS (`S3Storage` + `SqsQueue`)**. En **desarrollo local o tests** quieres usar implementaciones locales (`DiskStorage` + `InMemoryQueue`) para no gastar dinero ni depender de internet.

## El enfoque ingenuo

```ts
// Riesgo real: mezclar piezas incompatibles entre entornos
const storage =
  env === "prod" ? new S3Storage("prod-bucket") : new DiskStorage("./tmp");
const queue =
  env === "prod" ? new SqsQueue("https://sqs...") : new InMemoryQueue();
```

Cuando el número de componentes de infraestructura crece (Storage, Queue, Auth, Cache, Mailer), esos `if (env === "prod")` se repiten en diez archivos distintos y alguien inevitablemente termina conectando `DiskStorage` con `SqsQueue` por error.

## La idea del patrón Abstract Factory

Agrupas la creación de toda la familia en una sola interfaz (**`CloudInfraFactory`**):
- **`AwsFactory`** produce únicamente piezas de AWS (`S3Storage` + `SqsQueue`).
- **`LocalFactory`** produce únicamente piezas locales (`DiskStorage` + `InMemoryQueue`).
- Tu servicio **`UploadPipeline`** recibe un `CloudInfraFactory` y pide `createStorage()` y `createQueue()` sin saber si está corriendo en AWS o en tu laptop.

## Implementación en varios lenguajes

::code-group
```ts [TypeScript]
// 1. Interfaces de los productos de la familia
interface ObjectStorage {
  put(key: string, data: string): void;
}

interface MessageQueue {
  publish(event: string): void;
}

// 2. Interfaz de la Abstract Factory
interface CloudInfraFactory {
  createStorage(): ObjectStorage;
  createQueue(): MessageQueue;
}

// 3. Familia A: Producción (AWS)
class S3Storage implements ObjectStorage {
  put(key: string, data: string): void {
    console.log(`[S3] Uploaded ${key} (${data.length} bytes)`);
  }
}

class SqsQueue implements MessageQueue {
  publish(event: string): void {
    console.log(`[SQS] Enqueued event: ${event}`);
  }
}

class AwsFactory implements CloudInfraFactory {
  createStorage(): ObjectStorage {
    return new S3Storage();
  }
  createQueue(): MessageQueue {
    return new SqsQueue();
  }
}

// 4. Familia B: Desarrollo Local
class DiskStorage implements ObjectStorage {
  put(key: string, data: string): void {
    console.log(`[DISK] Saved ./tmp/${key} (${data.length} bytes)`);
  }
}

class InMemoryQueue implements MessageQueue {
  publish(event: string): void {
    console.log(`[MEM-QUEUE] Pushed event: ${event}`);
  }
}

class LocalFactory implements CloudInfraFactory {
  createStorage(): ObjectStorage {
    return new DiskStorage();
  }
  createQueue(): MessageQueue {
    return new InMemoryQueue();
  }
}

// 5. Cliente desacoplado de las implementaciones concretas
class UploadPipeline {
  private readonly storage: ObjectStorage;
  private readonly queue: MessageQueue;

  constructor(factory: CloudInfraFactory) {
    this.storage = factory.createStorage();
    this.queue = factory.createQueue();
  }

  upload(filename: string, content: string): void {
    this.storage.put(filename, content);
    this.queue.publish(`thumbnail:${filename}`);
  }
}

const factory: CloudInfraFactory =
  process.env.NODE_ENV === "production" ? new AwsFactory() : new LocalFactory();

new UploadPipeline(factory).upload("diagram.png", "binary-bytes");
```

```python [Python]
from abc import ABC, abstractmethod


class ObjectStorage(ABC):
    @abstractmethod
    def put(self, key: str, data: str) -> None: ...


class MessageQueue(ABC):
    @abstractmethod
    def publish(self, event: str) -> None: ...


class CloudInfraFactory(ABC):
    @abstractmethod
    def create_storage(self) -> ObjectStorage: ...

    @abstractmethod
    def create_queue(self) -> MessageQueue: ...


# Familia AWS
class S3Storage(ObjectStorage):
    def put(self, key: str, data: str) -> None:
        print(f"[S3] Uploaded {key} ({len(data)} bytes)")


class SqsQueue(MessageQueue):
    def publish(self, event: str) -> None:
        print(f"[SQS] Enqueued event: {event}")


class AwsFactory(CloudInfraFactory):
    def create_storage(self) -> ObjectStorage:
        return S3Storage()

    def create_queue(self) -> MessageQueue:
        return SqsQueue()


# Familia Local
class DiskStorage(ObjectStorage):
    def put(self, key: str, data: str) -> None:
        print(f"[DISK] Saved ./tmp/{key} ({len(data)} bytes)")


class InMemoryQueue(MessageQueue):
    def publish(self, event: str) -> None:
        print(f"[MEM-QUEUE] Pushed event: {event}")


class LocalFactory(CloudInfraFactory):
    def create_storage(self) -> ObjectStorage:
        return DiskStorage()

    def create_queue(self) -> MessageQueue:
        return InMemoryQueue()


class UploadPipeline:
    def __init__(self, factory: CloudInfraFactory) -> None:
        self._storage = factory.create_storage()
        self._queue = factory.create_queue()

    def upload(self, filename: str, content: str) -> None:
        self._storage.put(filename, content)
        self._queue.publish(f"thumbnail:{filename}")


UploadPipeline(LocalFactory()).upload("diagram.png", "binary-bytes")
```

```go [Go]
package infra

import "fmt"

type ObjectStorage interface {
	Put(key, data string)
}

type MessageQueue interface {
	Publish(event string)
}

type CloudInfraFactory interface {
	CreateStorage() ObjectStorage
	CreateQueue() MessageQueue
}

// Familia AWS
type S3Storage struct{}
func (S3Storage) Put(key, data string) { fmt.Printf("[S3] Uploaded %s (%d bytes)\n", key, len(data)) }

type SqsQueue struct{}
func (SqsQueue) Publish(event string) { fmt.Printf("[SQS] Enqueued event: %s\n", event) }

type AwsFactory struct{}
func (AwsFactory) CreateStorage() ObjectStorage { return S3Storage{} }
func (AwsFactory) CreateQueue() MessageQueue    { return SqsQueue{} }

// Familia Local
type DiskStorage struct{}
func (DiskStorage) Put(key, data string) { fmt.Printf("[DISK] Saved ./tmp/%s (%d bytes)\n", key, len(data)) }

type InMemoryQueue struct{}
func (InMemoryQueue) Publish(event string) { fmt.Printf("[MEM-QUEUE] Pushed event: %s\n", event) }

type LocalFactory struct{}
func (LocalFactory) CreateStorage() ObjectStorage { return DiskStorage{} }
func (LocalFactory) CreateQueue() MessageQueue    { return InMemoryQueue{} }

type UploadPipeline struct {
	storage ObjectStorage
	queue   MessageQueue
}

func NewUploadPipeline(factory CloudInfraFactory) *UploadPipeline {
	return &UploadPipeline{
		storage: factory.CreateStorage(),
		queue:   factory.CreateQueue(),
	}
}

func (p *UploadPipeline) Upload(filename, content string) {
	p.storage.Put(filename, content)
	p.queue.Publish("thumbnail:" + filename)
}
```

```java [Java]
interface ObjectStorage {
    void put(String key, String data);
}

interface MessageQueue {
    void publish(String event);
}

interface CloudInfraFactory {
    ObjectStorage createStorage();
    MessageQueue createQueue();
}

class S3Storage implements ObjectStorage {
    public void put(String key, String data) {
        System.out.println("[S3] Uploaded " + key + " (" + data.length() + " bytes)");
    }
}

class SqsQueue implements MessageQueue {
    public void publish(String event) {
        System.out.println("[SQS] Enqueued event: " + event);
    }
}

class AwsFactory implements CloudInfraFactory {
    public ObjectStorage createStorage() { return new S3Storage(); }
    public MessageQueue createQueue() { return new SqsQueue(); }
}

class DiskStorage implements ObjectStorage {
    public void put(String key, String data) {
        System.out.println("[DISK] Saved ./tmp/" + key + " (" + data.length() + " bytes)");
    }
}

class InMemoryQueue implements MessageQueue {
    public void publish(String event) {
        System.out.println("[MEM-QUEUE] Pushed event: " + event);
    }
}

class LocalFactory implements CloudInfraFactory {
    public ObjectStorage createStorage() { return new DiskStorage(); }
    public MessageQueue createQueue() { return new InMemoryQueue(); }
}

class UploadPipeline {
    private final ObjectStorage storage;
    private final MessageQueue queue;

    UploadPipeline(CloudInfraFactory factory) {
        this.storage = factory.createStorage();
        this.queue = factory.createQueue();
    }

    void upload(String filename, String content) {
        storage.put(filename, content);
        queue.publish("thumbnail:" + filename);
    }
}
```
::

## Factory Method vs. Abstract Factory

| Dimensión | Factory Method | Abstract Factory |
| --- | --- | --- |
| **Qué crea** | Un único producto | Una **familia** de productos relacionados que deben combinar entre sí |
| **Mecanismo típico** | Herencia (sobrescribir un método) o función fábrica | Composición (inyectar un objeto fábrica con varios métodos) |
| **Complejidad** | Baja | Media-alta (más interfaces y clases por cada producto nuevo) |

## Cuándo usarlo y cuándo NO

::callout{icon="i-lucide-alert-triangle" color="warning"}
**Trade-off clave:** Con Abstract Factory es muy fácil agregar una **nueva familia completa** (ej. `GcpFactory` con GCS + Pub/Sub), pero es costoso agregar un **nuevo tipo de producto** (ej. `createCache()`), porque te obliga a modificar la interfaz base y *todas* las fábricas existentes.
::

- **Úsalo** cuando tienes familias de componentes que **deben** coincidir entre sí (entornos Cloud vs Local, kits UI por plataforma, drivers de bases de datos con conexión + transacción + query builder).
- **Evítalo** si solo necesitas intercambiar un objeto aislado: con Factory Method o inyección directa de la interfaz es más que suficiente.

## Mini-reto práctico

Agrega una tercera familia **`GcpFactory`** (`GcsStorage` + `PubSubQueue`) y comprueba que `UploadPipeline` funciona sin cambiar ni una línea de su código.
