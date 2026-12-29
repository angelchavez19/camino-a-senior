---
title: "Singleton: una única instancia global (y por qué usarlo con cuidado)"
description: "Aprende el patrón creacional Singleton desde cero con ejemplos thread-safe en TypeScript, Python, Go y Java, sus riesgos en testing y cuándo preferir Inyección de Dependencias."
date: 2026-12-29
locale: es
category: design-patterns
subcategory: creational
order: 1
difficulty: beginner
tags: [design-patterns, creational, singleton, di]
image: /images/design-patterns/creational/singleton.svg
---

**Singleton** es probablemente el primer patrón que aprende todo desarrollador — y también el que más fácil se abusa. Su objetivo es doble:

1. Garantizar que una clase tenga **una única instancia** en todo el proceso.
2. Proveer un **punto de acceso global** a esa instancia.

::content-image{alt="Diagrama del patrón Singleton" src="/images/design-patterns/creational/singleton.svg"}
::

## El problema real

Imagina un backend con varios servicios (`AuthService`, `BillingService`, `WorkerJob`) que necesitan leer variables de configuración o compartir un pool de conexiones a PostgreSQL.

Si cada servicio crea su propio cliente o vuelve a leer y parsear archivos de configuración desde disco:
- Desperdicias memoria y abres decenas de pools de conexiones que saturan la base de datos.
- Un cambio de configuración en tiempo de ejecución deja estados inconsistentes entre módulos.

## El enfoque ingenuo

```ts
// Cada módulo crea su propia instancia: 3 pools distintos para la misma app
const authConfig = new ConfigRegistry();
const billingConfig = new ConfigRegistry();
const workerConfig = new ConfigRegistry();
```

No hay ningún límite técnico que impida llamar a `new ConfigRegistry()` veinte veces por accidente.

## La idea del patrón Singleton

Para restringir la creación a una sola instancia:
1. Haces el **constructor privado** (o no exportado) para bloquear la instanciación libre desde fuera.
2. Guardas la instancia única en una variable privada estática (o de paquete).
3. Expones un método estático (`getInstance()` / `GetInstance()`) que crea la instancia **solo la primera vez** (*lazy initialization*) y devuelve siempre la misma referencia en llamadas posteriores.

## Implementación en varios lenguajes

Fíjate en un detalle clave: en lenguajes con concurrencia multi-hilo real (**Go**, **Java**, **Python** con threads), el check `if (instance == null)` sin sincronización puede crear **dos instancias** si dos hilos entran al mismo milisegundo. Por eso cada lenguaje tiene su forma idiomática y segura:

::code-group
```ts [TypeScript]
class ConfigRegistry {
  private static instance: ConfigRegistry | null = null;
  private readonly values = new Map<string, string>();

  // Constructor privado: impide `new ConfigRegistry()` desde fuera
  private constructor() {
    this.values.set("APP_ENV", process.env.NODE_ENV ?? "development");
    this.values.set("DB_POOL_MAX", "10");
  }

  public static getInstance(): ConfigRegistry {
    if (!ConfigRegistry.instance) {
      ConfigRegistry.instance = new ConfigRegistry();
    }
    return ConfigRegistry.instance;
  }

  public get(key: string): string | undefined {
    return this.values.get(key);
  }
}

// Uso: ambas variables apuntan a la misma referencia en memoria
const a = ConfigRegistry.getInstance();
const b = ConfigRegistry.getInstance();
console.log(a === b); // true
console.log(a.get("APP_ENV"));
```

```python [Python]
import os
import threading
from typing import Optional


class ConfigRegistry:
    _instance: Optional["ConfigRegistry"] = None
    _lock = threading.Lock()

    def __new__(cls) -> "ConfigRegistry":
        # Double-checked locking para seguridad con hilos
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    instance = super().__new__(cls)
                    instance._values = {
                        "APP_ENV": os.getenv("APP_ENV", "development"),
                        "DB_POOL_MAX": "10",
                    }
                    cls._instance = instance
        return cls._instance

    def get(self, key: str) -> Optional[str]:
        return self._values.get(key)


a = ConfigRegistry()
b = ConfigRegistry()
assert a is b  # Misma instancia en memoria
```

```go [Go]
package config

import (
	"os"
	"sync"
)

type Registry struct {
	values map[string]string
}

var (
	instance *Registry
	once     sync.Once
)

// sync.Once garantiza inicialización exactamente una vez y thread-safe
func GetInstance() *Registry {
	once.Do(func() {
		env := os.Getenv("APP_ENV")
		if env == "" {
			env = "development"
		}
		instance = &Registry{
			values: map[string]string{
				"APP_ENV":     env,
				"DB_POOL_MAX": "10",
			},
		}
	})
	return instance
}

func (r *Registry) Get(key string) string {
	return r.values[key]
}
```

```java [Java]
import java.util.Map;

public final class ConfigRegistry {
    private final Map<String, String> values;

    private ConfigRegistry() {
        String env = System.getenv().getOrDefault("APP_ENV", "development");
        this.values = Map.of(
            "APP_ENV", env,
            "DB_POOL_MAX", "10"
        );
    }

    // Initialization-on-demand holder: lazy y 100% thread-safe en la JVM
    private static class Holder {
        private static final ConfigRegistry INSTANCE = new ConfigRegistry();
    }

    public static ConfigRegistry getInstance() {
        return Holder.INSTANCE;
    }

    public String get(String key) {
        return values.get(key);
    }
}
```
::

## Dónde lo ves en el mundo real

- **Contenedores de Inyección de Dependencias (NestJS, Spring, Angular):** por defecto registran los servicios con alcance *singleton* dentro del contenedor, pero sin que tú escribas `getInstance()` a mano.
- **Módulos de ES / Node.js y Python:** importar un módulo en Node.js o Python se evalúa una sola vez y queda cacheado, comportándose en la práctica como un singleton de módulo.
- **Clientes de infraestructura:** un `Pool` de PostgreSQL, un cliente de Redis o un logger centralizado.

## Por qué muchos seniors lo consideran un antipatrón (y cuándo evitarlo)

::callout{icon="i-lucide-alert-triangle" color="warning"}
**El lado oscuro del Singleton:** introduce **estado global oculto**. Si `BillingService` llama internamente a `ConfigRegistry.getInstance()`, su constructor no declara que depende de `ConfigRegistry`. En pruebas unitarias paralelas, un test que modifica el estado del Singleton contamina a los demás tests y te dificulta reemplazarlo por un mock.
::

### Cuándo SÍ usarlo
- Recursos verdaderamente únicos y de solo lectura o sin estado mutable de negocio (ej. configuración inmutable cargada al inicio, métricas de proceso).
- Cuando trabajas en un entorno pequeño sin contenedor de DI y necesitas garantizar una sola inicialización (`sync.Once` en Go).

### Cuándo NO usarlo (alternativa recomendada)
- En servicios de negocio, repositorios o clientes HTTP: crea **una sola instancia en el punto de entrada (`main`)** e inyéctala por constructor (**Inyección de Dependencias**). Obtienes exactamente el mismo beneficio (una sola instancia en producción) sin acoplar tus clases a un punto global estático.

## Mini-reto práctico

Toma el ejemplo de `ConfigRegistry` en tu lenguaje favorito y:
1. Modifícalo para que acepte una dependencia inyectada por constructor en un `DatabaseService` en lugar de llamar a `getInstance()` dentro del servicio.
2. Escribe dos tests unitarios: uno con configuración `"production"` y otro con `"test"`, comprobando que ninguno afecta al otro.
