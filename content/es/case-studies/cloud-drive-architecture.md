---
title: "Arquitectura de CloudDrive: diseñando un clon de Google Drive sobre AWS, Go y Next.js"
description: "Caso de estudio de CloudDrive: subidas directas a S3 (presigned y multipart), DynamoDB Single-Table con TTL, Cognito anti pre-hijacking y colas SQS + DLQ sin Redis."
date: 2026-12-30
locale: es
category: case-studies
subcategory: cloud-architecture
order: 1
difficulty: advanced
tags: [aws, go, nextjs, dynamodb, s3, sqs, cognito, cdk, architecture, case-study]
image: /images/case-studies/cloud-drive-architecture.svg
---

Construir un "clon de Google Drive" es fácil si solo subes archivos por un endpoint `multipart/form-data` y guardas rutas en PostgreSQL. El problema aparece cuando diseñas el sistema como si realmente fuera a correr en producción: **subidas de gigabytes sin tumbar la RAM del servidor**, control de cuotas que el cliente no pueda falsificar, autenticación híbrida sin vulnerabilidades de *account pre-hijacking*, generación asíncrona de miniaturas sin pagar un clúster de Redis en idle, versionado de archivos y pruebas E2E reproducibles en CI.

**CloudDrive** ([repositorio en GitHub](https://github.com/angelchavez19/cloud-drive)) es el proyecto que construí para aterrizar esas decisiones sobre **AWS CDK**, un backend en **Go** casi sin dependencias externas y un frontend en **Next.js 16 + React 19**. En este caso de estudio repaso las decisiones clave (documentadas en sus 9 ADRs), los trade-offs reales y qué mejoraría en una siguiente iteración.

::content-image{alt="Arquitectura event-driven de CloudDrive sobre AWS: subidas directas a S3, DynamoDB Single-Table con TTL, Cognito PKCE y pipelines asíncronos con SQS + DLQ" src="/images/case-studies/cloud-drive-architecture.svg"}
::

---

## 1. Subidas directas a S3: por qué el backend nunca toca los bytes del archivo

El primer cuello de botella clásico al construir almacenamiento en la nube es usar el backend como proxy de subida (`Browser → API → S3`). Si 20 usuarios suben archivos de 500 MB al mismo tiempo, el servidor agota memoria, ancho de banda y conexiones activas solo haciendo de puente.

En CloudDrive, el backend en Go **solo firma URLs con SigV4 y valida metadatos**:

- **Archivos `< 20 MB`:** el navegador solicita una URL prefirmada (`PUT`) con expiración de 5 minutos y sube directo al bucket privado de **Amazon S3** (`BLOCK_ALL`, cifrado `S3_MANAGED`, `enforceSSL: true`), aislado bajo `users/<userSub>/<itemId>/<sanitizedFilename>`.
- **Archivos grandes (hasta `2 GB`):** se utiliza **S3 Multipart Upload** en bloques de `8 MB`, hasta 3 partes concurrentes, reintentos por parte y cancelación limpia con `AbortMultipartUpload`. Además, S3 tiene una regla de lifecycle que aborta subidas incompletas automáticamente a las 24 horas para evitar pagar por fragmentos huérfanos.

### Nunca confiar en el tamaño que reporta el cliente

Al confirmar una subida, el cliente podría enviar un JSON diciendo que subió `1 KB` cuando en realidad subió `1.5 GB` para burlar su cuota. Por eso, antes de marcar el archivo como `ACTIVE` o sumar bytes a la cuota del usuario, el backend ejecuta un **`HeadObject` autoritativo contra S3** para leer el tamaño real almacenado.

Un detalle sutil que apareció en pruebas de concurrencia: como el evento `S3 ObjectCreated` dispara el pipeline de miniaturas en paralelo, el worker de thumbnails puede terminar *antes* de que el cliente llame al endpoint de confirmación. Por eso `ActivateUpload` hace un `UpdateItem` atómico sobre `status`, `size` e índices sin sobrescribir `thumbnailKey` ni `thumbnailStatus`.

---

## 2. DynamoDB Single-Table + TTL: metadatos, permisos y seguridad sin Redis

Una tentación común en proyectos cloud es sumar un servicio por cada necesidad (PostgreSQL para archivos, Redis para rate limiting, otra tabla para permisos). Para mantener **costo `$0` en idle** en la capa de datos y simplificar la operación, todo vive en una única tabla de **Amazon DynamoDB** (`cloud-drive-items`) en modo On-Demand con **`timeToLiveAttribute: "ttl"`** y dos índices globales (`GSI1` y `GSI2`):

| Entidad | `PK` | `SK` | Índice / Uso principal |
| --- | --- | --- | --- |
| **Archivos y carpetas** | `USER#<sub >` | `ITEM#<itemId>` | `GSI1` (`USER#<sub>#PARENT#<parentId>`) ordena carpetas antes que archivos (`0_FOLDER` / `1_FILE`); `GSI2` lista recientes y papelera. |
| **Colaboradores** | `GRANT#<ownerSub>#<itemId>` | `EMAIL#<recipient>` | `GSI1PK = SHARED_WITH#<recipient>` lista todo lo compartido con un usuario. |
| **Tokens step-up OAuth** | `PWSETUP#<sha256(token)>` | `META` | `ttl` de 5 min; consumo estricto de un solo uso vía `DeleteItem` condicional. |
| **Rate limiter distribuido** | `RATELIMIT#<action>:<ip>` | `W#<windowBucket>` | `UpdateItem` condicional atómico (`ADD #count :one`) con expiración automática por `ttl`. |

### Estado multi-instancia sin pagar ElastiCache

Al inicio, los tokens temporales de cambio de contraseña y el rate limiter vivían en memoria del proceso Go. Eso falla apenas escalas a 2 réplicas detrás de un Load Balancer: el callback OAuth puede caer en la instancia A y el `POST /auth/password/setup` en la instancia B.

Mover ambos a la misma tabla DynamoDB con `ttl` dejó el backend **100% stateless**:

- **Step-up tokens:** se almacena el **SHA-256** del token (si alguien leyera la tabla no podría reutilizarlo) y el consumo ejecuta un `DeleteItem` condicional (`attribute_exists(PK) AND expiresAt >= :now AND #sub = :sub AND email = :email`), garantizando uso único incluso bajo *race conditions* entre réplicas.
- **Rate limiter:** usa ventana fija con `UpdateItem` condicional (`attribute_not_exists(#count) OR #count < :limit`), y si DynamoDB sufriera una indisponibilidad transitoria cae con gracia a un limitador local en memoria (*fail-safe*).

---

## 3. Autenticación híbrida sin *account pre-hijacking*

Combinar **Google OAuth2** (`Authorization Code + PKCE S256`) y **email/password** sobre **Amazon Cognito** suele introducir un fallo de seguridad clásico: un atacante registra una cuenta sin confirmar con el correo de la víctima antes de que esta inicie sesión con Google, o intenta fijar una contraseña sobre una cuenta OAuth existente.

CloudDrive cierra ambos vectores con dos reglas explícitas:

1. **Vinculación controlada en `PreSignUp` (Lambda):** cuando un usuario inicia sesión con Google (`email_verified = true`), un trigger Lambda verifica si existe una cuenta nativa confirmada para enlazarla con `AdminLinkProviderForUser`, y **elimina cualquier cuenta nativa `UNCONFIRMED`** (*squatter*) antes de completar el registro.
2. **Flujo *OAuth-first* para configurar contraseña:** si el correo ya existe vía OAuth y alguien intenta registrar una contraseña desde el formulario tradicional, el backend **descarta la contraseña inmediatamente** y exige una autenticación OAuth fresca para emitir el token step-up de 5 minutos atado a `(sub, email)` antes de habilitar `POST /auth/password/setup`.

En el frontend, las sesiones viajan en cookies **`HttpOnly`** verificadas contra **JWKS** en el backend, y el `proxy.ts` de **Next.js 16** detecta la expiración del `id_token` en SSR para refrescar automáticamente contra `/auth/refresh` y rotar las cookies antes de renderizar Server Components (evitando cierres de sesión inesperados al recargar tras 1 hora).

---

## 4. Pipelines asíncronos con `S3 → SQS (+ DLQ) → Go` (sin Redis)

En la vista de cuadrícula (*Grid View*), renderizar 30 fotos originales de smartphone (`4000×3000` px, 5–10 MB cada una) obliga al navegador a bajar cientos de megabytes y decodificar ~360 megapíxeles en GPU/RAM. Los thumbnails reducidos (`400×400` JPEG, ~15 KB) son 100×–500× más livianos.

Para generarlos de forma asíncrona, evalué cuatro alternativas:

| Criterio | Redis + Worker | S3 → Lambda directo | S3 → SQS (+ DLQ) → Go *(Elegida)* | On-Demand (CloudFront) |
| --- | --- | --- | --- | --- |
| **Costo idle AWS** | ~$15–$50/mes | `$0` | **`$0`** | `$0` |
| **Picos (100+ subidas)** | Bueno | Riesgo de throttling | **Excelente** (buffering + concurrencia controlada) | Latencia en primera apertura |
| **Aislamiento de fallos** | Reintentos en librería | Poca visibilidad | **Visibility Timeout + DLQ + Alarma** | Errores llegan al usuario |
| **Paridad con LocalStack** | Requiere contenedor extra | Inestable (DinD) | **Total** (`S3 → SQS` nativo + poller Go) | No soportado limpiamente |

### Tres detalles que evitan bugs de producción en el pipeline

1. **Cero recursión infinita:** la notificación de S3 filtra estrictamente por el prefijo `users/`, mientras los thumbnails se escriben en `thumbnails/<userSub>/<itemId>.jpg`. Guardar una miniatura nunca puede disparar otro evento.
2. **Detección en 3 capas (no confiar en la extensión ni en el MIME):**
   - *Capa 1 (pre-descarga):* allowlist normalizada de MIME/extensión para ignorar `.zip`, `.mp4` o `.exe` sin gastar un `GetObject` en S3.
   - *Capa 2 (magic bytes y contenedor):* tras descargar (limitado a `25 MB` con `io.LimitReader`), se inspeccionan bytes reales (`FF D8 FF`, `89 50 4E 47`, `%PDF-`, o `PK 03 04` más entrada interna obligatoria como `word/document.xml` para distinguir `.docx` de un `.zip` cualquiera).
   - *Capa 3 (protección anti decompression-bomb):* `image.DecodeConfig` valida dimensiones antes de decodificar píxeles y rechaza imágenes que superen `40 megapíxeles` o `10000×10000` px.
3. **Sin problema N+1:** `GET /api/items` embebe directamente una URL prefirmada de 15 minutos en cada ítem con `thumbnailStatus == READY`, para que el frontend pinte la grilla en paralelo en una sola llamada.

El mismo patrón **`SQS + DLQ + Alarma CloudWatch`** se reutilizó para los correos de invitación al compartir archivos o carpetas: el permiso se guarda primero en DynamoDB, la notificación se encola de forma asíncrona (`< 30 ms` en la API) y el worker entrega vía **Amazon SES v2** (con IAM Task Role) o SMTP con `wneessen/go-mail`, cayendo automáticamente a un pool acotado en memoria con *graceful shutdown* en entornos locales sin SQS.

---

## 5. Compartición recursiva, versionado S3 y clientes AWS en Go puro

Otros tres pilares hicieron que el sistema se sintiera completo y coherente:

- **Herencia de permisos en carpetas sin duplicar filas:** en vez de clonar filas de permisos por cada archivo hijo al compartir una carpeta, `resolveSharedAccess` sube por la cadena de padres (con límite de 64 niveles y detección de ciclos), toma el rol más alto (`editor > viewer`), revoca el acceso al subárbol si cualquier ancestro entra a la papelera y construye *breadcrumbs* acotados a la carpeta compartida para no filtrar nombres de carpetas externas.
- **Enlaces públicos con contraseña segura:** las contraseñas se hashean con **PBKDF2-HMAC-SHA256** (120,000 iteraciones, salt aleatorio de 16 bytes, comparación en tiempo constante) y se verifican siempre en el body de un `POST`, nunca por query string.
- **Versionado nativo en S3:** `CloudDriveFilesBucket` tiene `versioned: true` con retención de hasta 10 versiones previas durante 90 días. Restaurar una versión antigua usa `CopyObjectVersion` (no destructivo), y vaciar la papelera purga todas las versiones y *delete markers* con `DeleteAllObjectVersions`.
- **SigV4 en Go estándar (`backend/internal/awsclient`):** todas las llamadas a Cognito, DynamoDB, S3, SQS y SES v2 se firman con un cliente propio sobre `net/http` y `crypto/hmac` (soporta credenciales estáticas en LocalStack, ECS Container Credentials e IMDSv2 con caché thread-safe y refresco automático). El resultado es un `go.mod` con **una única dependencia directa** (`github.com/wneessen/go-mail` para manejar TLS/STARTTLS y MIME en SMTP).

---

## 6. Infraestructura como código, CI real con LocalStack y qué mejoraría hoy

Todo el stack se define en **AWS CDK** (`aws/cloud-drive/lib/cloud-drive-stack.ts`) con guardrails de producción: bandera `RETAIN_DATA=true` para proteger S3/DynamoDB/Cognito y activar Point-in-Time Recovery, certificados ACM validados por DNS, alarmas CloudWatch (DLQ de thumbnails y emails, errores de `PreSignUp`, throttles de DynamoDB y 5xx del ALB) enrutadas a un tópico **SNS con TLS obligatorio**, y un script `pnpm cdk:preflight` que valida credenciales y configuración antes de desplegar.

En **GitHub Actions**, cada push corre:
1. `go vet`, `go test -race` y build del backend.
2. Biome, typecheck, tests de CDK y build de Next.js.
3. Un job **`e2e-localstack`** que levanta `localstack/localstack:3.8` (`s3,dynamodb,sqs`), ejecuta 11 suites contra APIs AWS reales y luego corre **Playwright en Chromium** cubriendo registro, recarga SSR, subida directa a S3, versionado/restauración, compartición de carpetas y enlaces públicos con contraseña.

::callout{color="warning" icon="i-lucide-wrench"}
**Crítica honesta — qué mejoraría en una v2:** ninguna arquitectura es perfecta, y documentar los trade-offs pendientes también es parte del criterio senior:
1. **Costo fijo de cómputo en ECS Fargate:** la capa de datos y colas cuesta `$0` en idle, pero activar `deployBackend=true` + `deployFrontend=true` levanta 1 NAT Gateway, 2 ALBs y 4 tareas Fargate (~$90–$100/mes fijos). Para una demo pública económica, migraría el frontend a Vercel/Cloudflare y el API a **AWS App Runner** o **Lambda Web Adapter** (o usaría subredes públicas sin NAT + 1 solo ALB para staging).
2. **Aislamiento del worker de thumbnails:** hoy los pollers SQS corren como goroutines dentro del mismo contenedor HTTP (`256 CPU / 512 MiB`). En producción real, un pico de imágenes de 25 MB competiría por CPU/RAM con las peticiones HTTP; separarlo en un servicio worker dedicado o en una **AWS Lambda** con event source mapping de SQS elimina esa contención.
3. **Secretos en CDK:** el `clientSecret` de Google OAuth se pasa hoy vía `cdk.SecretValue.unsafePlainText(...)`. En un entorno productivo debería leerse desde **AWS Secrets Manager** (`SecretValue.secretsManager`).
::

---

## Conclusión

Lo más valioso de construir **CloudDrive** no fue tener otro clon visual de Google Drive, sino obligarme a resolver los problemas de borde que rara vez aparecen en tutoriales: cuotas autoritativas contra S3, consistencia multi-instancia sin Redis, seguridad real en account linking, prevención de *decompression bombs* y pruebas E2E contra servicios AWS reales en CI.

Puedes explorar el código fuente completo y los 9 ADRs originales en [github.com/angelchavez19/cloud-drive](https://github.com/angelchavez19/cloud-drive).
