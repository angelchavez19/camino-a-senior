---
title: "Arquitectura Hexagonal (Ports & Adapters): guía práctica con criterio senior"
description: "Guía práctica de Arquitectura Hexagonal: desacopla tu dominio de frameworks y bases de datos, ejemplos en TypeScript, Python y Go, errores comunes y cuándo NO usarla."
date: 2026-12-30
locale: es
category: software-architectures
subcategory: hexagonal-architecture
order: 1
difficulty: intermediate
tags: [architecture, hexagonal, ports-and-adapters, solid, clean-architecture, dependency-inversion]
image: /images/software-architectures/hexagonal-architecture.svg
---

**Arquitectura Hexagonal** (*Ports and Adapters*, propuesta por Alistair Cockburn) no trata de dibujar hexágonos ni de crear 15 carpetas para un CRUD. Su objetivo real es mucho más concreto: **aislar las reglas de negocio de los detalles técnicos** (frameworks web, ORMs, bases de datos, colas y SDKs externos) para que tu aplicación pueda **evolucionar y testearse sin depender de infraestructura**.

::content-image{alt="Diagrama de Arquitectura Hexagonal (Ports & Adapters): adaptadores de entrada y salida dependiendo siempre hacia los puertos del núcleo de dominio" src="/images/software-architectures/hexagonal-architecture.svg"}
::

---

## 1. El problema real que resuelve

En muchos proyectos backend, el controlador HTTP importa directamente el ORM (Prisma, TypeORM, SQLAlchemy), el SDK de pagos (Stripe, Culqi) y el cliente de correo. Todo vive mezclado en la misma función o servicio:

```ts
// ❌ Lógica de negocio acoplada al framework HTTP, Prisma y Resend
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

¿Qué dolores aparecen a los 6 meses?
1. **Tests lentos o inexistentes:** probar una regla de negocio simple exige levantar PostgreSQL, mockear módulos globales de Prisma y evitar que salgan correos reales.
2. **Cambiar infraestructura duele:** migrar de Prisma a Drizzle, cambiar de Resend a Amazon SES o disparar el mismo flujo desde un worker SQS/CLI obliga a reescribir lógica de negocio.
3. **El framework dicta tu diseño:** tus entidades terminan llenas de decoradores de ORM y excepciones HTTP (`409`, `400`).

---

## 2. Anatomía de la Arquitectura Hexagonal

La arquitectura gira alrededor de **una sola regla de oro (Dependency Inversion)**: el código externo (adaptadores) depende del núcleo (puertos y dominio), **nunca al revés**.

| Pieza | Responsabilidad | Ejemplo real |
| --- | --- | --- |
| **Dominio (*Domain*)** | Entidades, *Value Objects* y reglas invariantes puras. Cero imports de frameworks o DB. | `User`, `Email`, `Role`, regla de expiración de token. |
| **Aplicación (*Use Cases*)** | Orquesta un flujo completo usando únicamente **puertos** (interfaces). | `RegisterUserUseCase`, `RevokeSessionUseCase`. |
| **Puertos de entrada (*Driving / Input Ports*)** | Contratos que exponen **qué puede hacer** la aplicación hacia afuera. | Interfaz o comando `RegisterUser(input)`. |
| **Puertos de salida (*Driven / Output Ports*)** | Contratos que definen **qué necesita** la aplicación del exterior. | `UserRepository`, `PasswordHasher`, `Mailer`. |
| **Adaptadores de entrada (*Driving Adapters*)** | Traducen eventos externos (HTTP, CLI, SQS, tests) a llamadas al caso de uso. | `AuthController` (NestJS), handler `net/http`, CLI. |
| **Adaptadores de salida (*Driven Adapters*)** | Implementan los puertos de salida con tecnología concreta. | `PrismaUserRepository`, `InMemoryUserRepository`, `SesMailer`. |
| **Composition Root** | Único punto donde se ensamblan adaptadores concretos e inyectan al núcleo. | `app.module.ts`, `main.go`, `app.config.ts`. |

---

## 3. Implementación práctica (caso real: registro de usuarios)

Mira cómo el mismo caso de uso (`RegisterUser`) funciona con una base de datos real en producción y con un adaptador `InMemory` en tests que corren en **< 1 ms**, sin tocar una sola línea del dominio:

::code-group
```ts [TypeScript]
// --- 1. DOMINIO + PUERTOS DE SALIDA (cero frameworks) ---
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

// --- 2. CASO DE USO (Capa de Aplicación) ---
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

// --- 3. ADAPTADORES DE SALIDA (infraestructura intercambiable) ---
export class InMemoryUserRepository implements UserRepository {
  private readonly store = new Map<string, User>();

  async findByEmail(email: string): Promise<User | null> {
    return this.store.get(email) ?? null;
  }

  async save(user: User): Promise<void> {
    this.store.set(user.email, user);
  }
}

// --- 4. COMPOSITION ROOT (ej. test sin Docker ni red) ---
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


# --- 1. DOMINIO + PUERTOS DE SALIDA ---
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


# --- 2. CASO DE USO ---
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


# --- 3. ADAPTADOR IN-MEMORY PARA TESTS ---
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

// --- 1. DOMINIO + PUERTOS DE SALIDA ---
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

// --- 2. CASO DE USO ---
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

## 4. Estructura de carpetas recomendada (por módulo, no por capas globales)

Un error muy frecuente al aprender Hexagonal es agrupar todo el proyecto en carpetas globales gigantes (`src/domain/`, `src/infrastructure/`). En sistemas reales con múltiples dominios (auth, facturación, cursos), **agrupar por feature/módulo** mantiene la cohesión alta:

```text
src/
└── modules/
    └── auth/
        ├── domain/                 # Entidades, Value Objects, errores de dominio
        │   ├── user.entity.ts
        │   └── ports/              # Interfaces (UserRepository, TokenSigner, Mailer)
        ├── application/            # Casos de uso (RegisterUser, Login, RefreshSession)
        │   └── register-user.use-case.ts
        └── infrastructure/
            ├── http/               # Driving adapters (Controllers, DTOs de entrada)
            ├── persistence/        # Driven adapters (Prisma/Drizzle/InMemory repos)
            └── mail/               # Driven adapters (SES, Resend, SMTP)
```

---

## 5. Errores clásicos al empezar con Hexagonal

1. **Contaminar el dominio con decoradores del ORM o del framework:** si tu entidad `User` tiene `@Entity()` de TypeORM o `@Injectable()` de NestJS, tu dominio ya no es independiente. Mapea entre modelo de persistencia y entidad en el adaptador.
2. **Crear interfaces para todo ("abstraction fever"):** no necesitas un puerto para `DateUtils` ni para cada helper interno. Crea puertos únicamente en los **límites con I/O o dependencias externas** (DB, red, colas, reloj/UUID si necesitas determinismo en tests).
3. **Confundir Hexagonal con DDD táctico completo:** puedes usar Puertos y Adaptadores sin meter *Aggregates*, *Domain Events* ni *Event Sourcing* desde el día 1.

---

## 6. Criterio senior: ¿cuándo SÍ y cuándo NO usarla?

::callout{color="warning" icon="i-lucide-shield-alert"}
**Regla de pragmatismo:** Arquitectura Hexagonal es una herramienta excelente, **no una religión**. Aporta muchísimo orden en dominios con reglas ricas, pero agrega indirección, mappers y archivos extra. Meterla a la fuerza en un CRUD simple o un MVP descartable empeora la velocidad sin dar retorno.
::

| Escenario | ¿Usar Hexagonal? | Por qué |
| --- | --- | --- |
| **Servicio de Auth/RBAC, pagos, facturación, reglas multi-tenant** | **Sí** | Alta criticidad, múltiples proveedores externos (SMTP, OAuth, pasarelas) y alto valor en tests rápidos sin infraestructura. |
| **Aplicaciones con múltiples entradas** (HTTP + Cron + Workers SQS) | **Sí** | El mismo caso de uso se reutiliza sin duplicar validaciones ni reglas de negocio. |
| **CRUD administrativo simple / prototipo rápido** | **No** | El costo de mappers y puertos supera el beneficio; una arquitectura en capas limpia basta. |
| **Frontend visual con poca lógica de dominio** | **Parcial (solo donde duele)** | Útil para desacoplar fuentes de datos (ej. patrón Repositorio para alternar `LocalStorage` / `IndexedDB` / API), innecesario para componentes puramente visuales. |

---

## 7. Cómo conecta con Patrones de Diseño

Si ya recorriste la ruta de patrones del blog, verás que Arquitectura Hexagonal es el pegamento que los coordina a nivel de sistema:

- **[Adapter](/es/articles/design-patterns/structural/adapter):** es literalmente la implementación de cada adaptador de entrada y salida que traduce entre tu puerto y un SDK/ORM externo.
- **[Facade](/es/articles/design-patterns/structural/facade):** los casos de uso actúan como una fachada limpia sobre entidades y puertos.
- **[Abstract Factory](/es/articles/design-patterns/creational/abstract-factory) / DI:** el *Composition Root* ensambla familias compatibles de adaptadores (ej. adaptadores AWS en producción vs `LocalStack` / `InMemory` en tests).
- **[Observer](/es/articles/design-patterns/behavioral/observer):** permite publicar eventos de dominio tras completar un caso de uso sin acoplar efectos secundarios.
