---
title: "Abstract Factory: Create Complete Families of Compatible Objects"
description: "Learn Abstract Factory from scratch using a real Cloud Infrastructure scenario (AWS vs Local) in TypeScript, Python, Go, and Java, and how it differs from Factory Method."
date: 2026-12-29
locale: en
category: design-patterns
subcategory: creational
order: 3
difficulty: intermediate
tags: [design-patterns, creational, abstract-factory, aws]
image: /images/design-patterns/creational/abstract-factory.svg
---

While **Factory Method** creates *a single product*, **Abstract Factory** goes one level higher: it creates **entire families of related objects** while guaranteeing they belong to the same variant and work together—without coupling client code to concrete classes.

::content-image{alt="Abstract Factory pattern diagram with AWS vs Local cloud infrastructure" src="/images/design-patterns/creational/abstract-factory.svg"}
::

## The Real Problem

Imagine a cloud file-storage app (like a minimalist Google Drive) that relies on two infrastructure components working hand in hand:
1. An **ObjectStorage** to upload and retrieve files.
2. A **MessageQueue** to enqueue async jobs (such as thumbnail generation).

In **production**, you run on **AWS (`S3Storage` + `SqsQueue`)**. In **local development or tests**, you want local equivalents (`DiskStorage` + `InMemoryQueue`) with zero cloud cost or network dependency.

## The Naive Approach

```ts
// Real bug waiting to happen: mixing incompatible environments
const storage =
  env === "prod" ? new S3Storage("prod-bucket") : new DiskStorage("./tmp");
const queue =
  env === "prod" ? new SqsQueue("https://sqs...") : new InMemoryQueue();
```

As infrastructure pieces grow (Storage, Queue, Auth, Cache, Mailer), those `if (env === "prod")` checks scatter across the codebase, and someone eventually wires `DiskStorage` to `SqsQueue` by mistake.

## How Abstract Factory Works

Group the creation of the entire family behind a single factory contract (**`CloudInfraFactory`**):
- **`AwsFactory`** produces only AWS implementations (`S3Storage` + `SqsQueue`).
- **`LocalFactory`** produces only local implementations (`DiskStorage` + `InMemoryQueue`).
- Your **`UploadPipeline`** receives a `CloudInfraFactory` and calls `createStorage()` and `createQueue()` without knowing whether it runs on AWS or your laptop.

## Multi-Language Implementation

::code-group
```ts [TypeScript]
// 1. Product family contracts
interface ObjectStorage {
  put(key: string, data: string): void;
}

interface MessageQueue {
  publish(event: string): void;
}

// 2. Abstract Factory interface
interface CloudInfraFactory {
  createStorage(): ObjectStorage;
  createQueue(): MessageQueue;
}

// 3. Family A: Production (AWS)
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

// 4. Family B: Local Development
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

// 5. Client depends only on abstractions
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


# AWS Family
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


# Local Family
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

// AWS Family
type S3Storage struct{}
func (S3Storage) Put(key, data string) { fmt.Printf("[S3] Uploaded %s (%d bytes)\n", key, len(data)) }

type SqsQueue struct{}
func (SqsQueue) Publish(event string) { fmt.Printf("[SQS] Enqueued event: %s\n", event) }

type AwsFactory struct{}
func (AwsFactory) CreateStorage() ObjectStorage { return S3Storage{} }
func (AwsFactory) CreateQueue() MessageQueue    { return SqsQueue{} }

// Local Family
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

| Aspect | Factory Method | Abstract Factory |
| --- | --- | --- |
| **Creates** | One product | A **family** of related products that must match |
| **Typical mechanism** | Inheritance (method override) or factory function | Composition (injecting a factory object with multiple methods) |
| **Complexity** | Low | Medium-high (more interfaces/classes per added product) |

## When to Use It (and When Not To)

::callout{icon="i-lucide-alert-triangle" color="warning"}
**Key trade-off:** Adding a **new family** (e.g. `GcpFactory` with GCS + Pub/Sub) is effortless, but adding a **new product type** (e.g. `createCache()`) forces you to edit the abstract interface and *every* concrete factory.
::

- **Use it** when product families **must** stay consistent together (Cloud vs Local environments, cross-platform UI kits, database driver suites).
- **Skip it** if you only swap one isolated component—a simple Factory Method or constructor-injected interface is much cleaner.

## Practice Challenge

Add a third family **`GcpFactory`** (`GcsStorage` + `PubSubQueue`) and verify that `UploadPipeline` works without changing a single line of its code.
