---
title: "Hexagonal Architecture (Ports & Adapters): A Practical Senior Guide"
description: "Practical guide to Hexagonal Architecture: isolate business rules from frameworks and databases, multi-language examples in TypeScript, Python, and Go, common traps, and when NOT to use it."
date: 2026-12-30
locale: en
category: software-architectures
subcategory: hexagonal-architecture
order: 1
difficulty: intermediate
tags: [architecture, hexagonal, ports-and-adapters, solid, clean-architecture, dependency-inversion]
image: /images/software-architectures/hexagonal-architecture.svg
---

**Hexagonal Architecture** (*Ports and Adapters*, coined by Alistair Cockburn) isn't about drawing hexagons or creating 15 folders for a basic CRUD endpoint. Its real goal is concrete: **isolate business rules from technical delivery and storage details** (web frameworks, ORMs, databases, queues, and third-party SDKs) so your core logic stays **easy to test and cheap to evolve**.

::content-image{alt="Hexagonal Architecture (Ports & Adapters) diagram: driving and driven adapters both pointing inward toward core domain ports" src="/images/software-architectures/hexagonal-architecture.svg"}
::

---

## 1. The Real Problem It Solves

In many backend codebases, HTTP controllers import the ORM (Prisma, TypeORM, SQLAlchemy), payment SDKs (Stripe, Culqi), and email clients directly — mixing business rules with infrastructure inside the same handler:

```ts
// ❌ Business logic tightly coupled to HTTP framework, Prisma, and Resend
export class AuthController {
  @Post("/register")
  async register(@Body() req: ExpressRequest) {
    const existing = await prisma.user.findUnique({ where: { email: req.body.email } });
    if (existing) throw new HttpException("Email taken", 409);

    const hash = await argon2.hash(req.body.password);
    const user = await prisma.user.create({
      data: { email: req.body.email, passwordHash: hash },
    });

    await resend.emails.send({
      to: user.email,
      subject: "Verify your account",
      html: `<p>Welcome!</p>`,
    });

    return { id: user.id };
  }
}
```

Six months later, three real pains show up:
1. **Slow or missing tests:** verifying a simple rule requires booting PostgreSQL, mocking global ORM singletons, and guarding against real outbound emails.
2. **Painful infrastructure swaps:** migrating from Prisma to Drizzle, switching from Resend to Amazon SES, or triggering the same workflow from an SQS worker/CLI forces rewrites across business logic.
3. **Framework lock-in:** domain entities end up cluttered with ORM decorators and HTTP status codes (`409`, `400`).

---

## 2. Anatomy of Hexagonal Architecture

The entire architecture relies on **one dependency rule (Dependency Inversion)**: outer code (adapters) depends on the inner core (ports and domain), **never the reverse**.

| Building Block | Responsibility | Real-World Example |
| --- | --- | --- |
| **Domain** | Entities, Value Objects, and pure invariants. Zero framework or DB imports. | `User`, `Email`, `Role`, token expiry rules. |
| **Application (Use Cases)** | Orchestrates a workflow exclusively through **ports** (interfaces). | `RegisterUserUseCase`, `RevokeSessionUseCase`. |
| **Driving / Input Ports** | Contracts exposing **what the application can do** to outside callers. | `RegisterUser(input)` interface or command. |
| **Driven / Output Ports** | Contracts defining **what the application needs** from external systems. | `UserRepository`, `PasswordHasher`, `Mailer`. |
| **Driving Adapters** | Translate external triggers (HTTP, CLI, SQS, tests) into use-case calls. | NestJS `AuthController`, Go `net/http` handler, CLI. |
| **Driven Adapters** | Implement output ports using concrete infrastructure. | `PrismaUserRepository`, `InMemoryUserRepository`, `SesMailer`. |
| **Composition Root** | The single wiring point that instantiates concrete adapters and injects them. | `app.module.ts`, `main.go`, `app.config.ts`. |

---

## 3. Hands-On Implementation (User Registration)

Notice how the exact same `RegisterUser` use case runs against a real database in production and against an `InMemory` adapter in **< 1 ms** unit tests — without modifying a single line of business logic:

::code-group
```ts [TypeScript]
// --- 1. DOMAIN + OUTPUT PORTS (zero frameworks) ---
export interface User {
  id: string;
  email: string;
  passwordHash: string;
}

export interface UserRepository {
  findByEmail(email: string): Promise<User | null>;
  save(user: User): Promise<void>;
}

export interface PasswordHasher {
  hash(plain: string): Promise<string>;
}

export interface WelcomeMailer {
  sendWelcome(email: string): Promise<void>;
}

// --- 2. USE CASE (Application Layer) ---
export class RegisterUserUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly mailer: WelcomeMailer
  ) {}

  async execute(input: { email: string; password: string }): Promise<{ id: string }> {
    const email = input.email.trim().toLowerCase();
    const existing = await this.users.findByEmail(email);
    if (existing) throw new Error("EMAIL_ALREADY_REGISTERED");

    const user: User = {
      id: crypto.randomUUID(),
      email,
      passwordHash: await this.hasher.hash(input.password),
    };

    await this.users.save(user);
    await this.mailer.sendWelcome(user.email);
    return { id: user.id };
  }
}

// --- 3. DRIVEN ADAPTER (swappable infrastructure) ---
export class InMemoryUserRepository implements UserRepository {
  private readonly store = new Map<string, User>();

  async findByEmail(email: string): Promise<User | null> {
    return this.store.get(email) ?? null;
  }

  async save(user: User): Promise<void> {
    this.store.set(user.email, user);
  }
}

// --- 4. COMPOSITION ROOT (zero Docker, zero network) ---
const useCase = new RegisterUserUseCase(
  new InMemoryUserRepository(),
  { hash: async (plain) => `hashed:${plain}` },
  { sendWelcome: async () => {} }
);

const created = await useCase.execute({
  email: "angel@example.com",
  password: "super-secret-password",
});
console.log(created.id);
```

```python [Python]
from dataclasses import dataclass
from typing import Protocol
import uuid


# --- 1. DOMAIN + OUTPUT PORTS ---
@dataclass(frozen=True)
class User:
    id: str
    email: str
    password_hash: str


class UserRepository(Protocol):
    def find_by_email(self, email: str) -> User | None: ...
    def save(self, user: User) -> None: ...


class PasswordHasher(Protocol):
    def hash(self, plain: str) -> str: ...


class WelcomeMailer(Protocol):
    def send_welcome(self, email: str) -> None: ...


# --- 2. USE CASE ---
class RegisterUserUseCase:
    def __init__(
        self,
        users: UserRepository,
        hasher: PasswordHasher,
        mailer: WelcomeMailer,
    ) -> None:
        self._users = users
        self._hasher = hasher
        self._mailer = mailer

    def execute(self, email: str, password: str) -> str:
        normalized = email.strip().lower()
        if self._users.find_by_email(normalized) is not None:
            raise ValueError("EMAIL_ALREADY_REGISTERED")

        user = User(
            id=str(uuid.uuid4()),
            email=normalized,
            password_hash=self._hasher.hash(password),
        )
        self._users.save(user)
        self._mailer.send_welcome(user.email)
        return user.id


# --- 3. IN-MEMORY ADAPTER FOR FAST TESTS ---
class InMemoryUserRepository:
    def __init__(self) -> None:
        self._store: dict[str, User] = {}

    def find_by_email(self, email: str) -> User | None:
        return self._store.get(email)

    def save(self, user: User) -> None:
        self._store[user.email] = user
```

```go [Go]
package auth

import (
	"context"
	"errors"
	"strings"
)

var ErrEmailTaken = errors.New("email already registered")

// --- 1. DOMAIN + OUTPUT PORTS ---
type User struct {
	ID           string
	Email        string
	PasswordHash string
}

type UserRepository interface {
	FindByEmail(ctx context.Context, email string) (*User, error)
	Save(ctx context.Context, user User) error
}

type PasswordHasher interface {
	Hash(plain string) (string, error)
}

type WelcomeMailer interface {
	SendWelcome(ctx context.Context, email string) error
}

// --- 2. USE CASE ---
type RegisterUser struct {
	Users  UserRepository
	Hasher PasswordHasher
	Mailer WelcomeMailer
	NewID  func() string
}

func (uc RegisterUser) Execute(ctx context.Context, email, password string) (string, error) {
	normalized := strings.ToLower(strings.TrimSpace(email))
	if existing, err := uc.Users.FindByEmail(ctx, normalized); err != nil {
		return "", err
	} else if existing != nil {
		return "", ErrEmailTaken
	}

	hash, err := uc.Hasher.Hash(password)
	if err != nil {
		return "", err
	}

	user := User{ID: uc.NewID(), Email: normalized, PasswordHash: hash}
	if err := uc.Users.Save(ctx, user); err != nil {
		return "", err
	}
	if err := uc.Mailer.SendWelcome(ctx, user.Email); err != nil {
		return "", err
	}
	return user.ID, nil
}
```
::

---

## 4. Recommended Folder Structure (Feature-First, Not Global Layers)

A common rookie mistake is splitting the entire codebase into giant global layer folders (`src/domain/`, `src/infrastructure/`). In real multi-domain systems (auth, billing, courses), **organizing by module/feature** keeps cohesion high:

```text
src/
└── modules/
    └── auth/
        ├── domain/                 # Entities, Value Objects, domain errors
        │   ├── user.entity.ts
        │   └── ports/              # Interfaces (UserRepository, TokenSigner, Mailer)
        ├── application/            # Use cases (RegisterUser, Login, RefreshSession)
        │   └── register-user.use-case.ts
        └── infrastructure/
            ├── http/               # Driving adapters (Controllers, input DTOs)
            ├── persistence/        # Driven adapters (Prisma/Drizzle/InMemory repos)
            └── mail/               # Driven adapters (SES, Resend, SMTP)
```

---

## 5. Common Mistakes When Adopting Hexagonal

1. **Leaking ORM or framework decorators into the domain:** if your `User` entity carries TypeORM `@Entity()` or NestJS `@Injectable()`, your domain is no longer decoupled. Map between persistence models and domain entities inside the adapter.
2. **Abstraction fever (interfaces for everything):** you don't need a port for pure utilities or internal helpers. Define ports strictly at **I/O and external-dependency boundaries** (DB, network, queues, or clock/ID generation for deterministic tests).
3. **Confusing Hexagonal with full tactical DDD:** you can adopt Ports & Adapters cleanly without forcing Aggregates, Domain Events, or Event Sourcing on day one.

---

## 6. Senior Judgment: When YES and When NO

::callout{color="warning" icon="i-lucide-shield-alert"}
**Pragmatism rule:** Hexagonal Architecture is a powerful tool, **not a religion**. It pays massive dividends in complex domains, but adds indirection, mappers, and extra files. Forcing it onto a throwaway MVP or trivial CRUD table slows teams down with no return.
::

| Scenario | Use Hexagonal? | Why |
| --- | --- | --- |
| **Auth/RBAC service, payments, billing, multi-tenant business rules** | **Yes** | High criticality, multiple external providers (SMTP, OAuth, payment gateways), and high payoff from fast DB-free unit tests. |
| **Multi-entry applications** (HTTP + Cron + SQS Workers) | **Yes** | Reuse the exact same use cases without duplicating validation or rules. |
| **Simple admin CRUD / quick prototype** | **No** | Mapper and port overhead outweighs the benefit; a clean layered structure is enough. |
| **UI-heavy frontend** | **Selective (only at boundaries)** | Great for decoupling persistence/API sources (e.g., Repository pattern switching `LocalStorage` / `IndexedDB` / HTTP), overkill for presentational components. |

---

## 7. How It Connects to Design Patterns

If you finished the Design Patterns track, you will recognize Hexagonal Architecture as the system-level glue connecting them:

- **[Adapter](/articles/design-patterns/structural/adapter):** every driving and driven adapter literally implements this pattern to translate between your port and an external SDK/ORM.
- **[Facade](/articles/design-patterns/structural/facade):** use cases act as a clean entry facade coordinating entities and output ports.
- **[Abstract Factory](/articles/design-patterns/creational/abstract-factory) & DI:** the Composition Root wires matching adapter families (e.g., AWS adapters in production vs `LocalStack` / `InMemory` in tests).
- **[Observer](/articles/design-patterns/behavioral/observer):** publishes domain events after a use case completes without coupling side effects.
