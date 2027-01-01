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

**CloudDrive** ([repositorio en GitHub](https://github.com/angelchavez19/cloud-drive)) es el proyecto que construí para aterrizar esas decisiones sobre **AWS CDK**, un backend en **Go** casi sin dependencias externas y un frontend en **Next.js 16 + React 19**. En este caso de estudio repaso las decisiones clave (documentadas en sus 10 ADRs), los perfiles de despliegue desde `$0/mes` hasta alta disponibilidad y los trade-offs reales detrás de cada capa.

::content-image{alt="Arquitectura event-driven de CloudDrive sobre AWS: subidas directas a S3, DynamoDB Single-Table con TTL, Cognito PKCE y pipelines asíncronos con SQS + DLQ" src="/images/case-studies/cloud-drive-architecture.svg"}
::

---

## 1. Por qué elegí este stack (y qué descarté)

Elegir tecnologías en un proyecto real no va de usar lo más popular ni lo que más te gusta: va de **alinear herramientas con restricciones reales** (costo en idle, seguridad, tamaño de despliegue y mantenibilidad) y aceptar conscientemente el *trade-off* de cada elección.

| Capa | Elección | Alternativa evaluada | Por qué ganó | Trade-off aceptado |
| --- | --- | --- | --- | --- |
| **Backend + Workers** | **Go (`net/http`)** | Node.js (NestJS) / Python (FastAPI) | Binario estático pequeño (~10 MB), *cold starts* mínimos en **Lambda ARM64**, memoria acotada al procesar imágenes de 25 MB sin bloquear un *event loop*. | Más boilerplate HTTP y menos "baterías incluidas" que NestJS o FastAPI. |
| **Clientes AWS** | **SigV4 en Go puro** | `aws-sdk-go-v2` | Solo se usan ~20 operaciones puntuales; mantiene `go.mod` en 1 dependencia directa (`go-mail`), builds offline instantáneos y tests HTTP 100% deterministas. | En un equipo grande o con decenas de servicios AWS, `aws-sdk-go-v2` sería más pragmático para no mantener contratos a mano. |
| **Base de datos** | **DynamoDB On-Demand** | PostgreSQL (RDS / Aurora) | **`$0/mes` en idle**, acceso vía HTTPS sin *connection pools* (clave para Lambdas sin VPC) y `TTL` nativo para rate limit y tokens step-up. | Peor ergonomía para filtros arbitrarios o búsqueda *full-text* frente a SQL; funciona porque los patrones de acceso del Drive son fijos. |
| **Frontend** | **Next.js 16 (App Router)** | SPA pura (Vite/React) | El `proxy.ts` en SSR refresca y rota cookies **`HttpOnly`** *server-to-server* sin exponer JWTs en `localStorage` ni sufrir flashes de logout al recargar. | Más complejidad de hidratación y sesión SSR que una SPA pura. |
| **IaC** | **AWS CDK (TypeScript)** | Terraform / CloudFormation YAML | Tipado fuerte, constructos de alto nivel (`grantReadWrite`), **tests unitarios con Jest** sobre el template y guardrails en síntesis en el mismo monorepo que el frontend. | Acoplamiento exclusivo a AWS (para *multi-cloud*, Terraform/OpenTofu ganaría). |

::callout{color="info" icon="i-lucide-scale"}
**Criterio pragmático sobre dependencias:** evitar librerías por orgullo técnico es tan malo como instalar 40 paquetes sin pensar. En CloudDrive firmé AWS SigV4 con la stdlib porque es estable y acotado, pero **sí adopté `wneessen/go-mail`** para SMTP porque lidiar manualmente con `STARTTLS`, TLS implícito, UTF-8 y límites MIME sobre `net/smtp` aporta riesgo real y cero valor diferencial.
::

---

## 2. Subidas directas a S3: por qué el backend nunca toca los bytes del archivo

El primer cuello de botella clásico al construir almacenamiento en la nube es usar el backend como proxy de subida (`Browser → API → S3`). Si 20 usuarios suben archivos de 500 MB al mismo tiempo, el servidor agota memoria, ancho de banda y conexiones activas solo haciendo de puente.

En CloudDrive, el backend en Go **solo firma URLs con SigV4 y valida metadatos**:

- **Archivos `< 20 MB`:** el navegador solicita una URL prefirmada (`PUT`) con expiración de 5 minutos y sube directo al bucket privado de **Amazon S3** (`BLOCK_ALL`, cifrado `S3_MANAGED`, `enforceSSL: true`), aislado bajo `users/<userSub>/<itemId>/<sanitizedFilename>`.
- **Archivos grandes (hasta `2 GB`):** se utiliza **S3 Multipart Upload** en bloques de `8 MB`, hasta 3 partes concurrentes, reintentos por parte y cancelación limpia con `AbortMultipartUpload`. Además, S3 tiene una regla de lifecycle que aborta subidas incompletas automáticamente a las 24 horas para evitar pagar por fragmentos huérfanos.

### Nunca confiar en el tamaño que reporta el cliente (ni en lecturas no atómicas de cuota)

Al confirmar una subida, el cliente podría enviar un JSON diciendo que subió `1 KB` cuando en realidad subió `1.5 GB` para burlar su cuota. Por eso, antes de activar el archivo o sumar bytes, el backend ejecuta un **`HeadObject` autoritativo contra S3** para leer el tamaño real almacenado.

Sin embargo, `HeadObject` por sí solo no protege contra concurrencia: dos subidas simultáneas podrían leer el mismo saldo y sobrepasar el límite (*TOCTOU*), o dos llamadas concurrentes al endpoint de confirmación del mismo archivo podrían cobrar la cuota dos veces. Para cerrar ambos huecos sin salir de la tabla única de DynamoDB:

- `ActivatePendingUpload` hace la transición `PENDING → ACTIVE` con `UpdateItem` condicional (`attribute_exists(PK) AND #status = :pending`), garantizando idempotencia y preservando los campos `thumbnailKey`/`thumbnailStatus` si el worker de miniaturas terminó antes.
- `ConsumeQuota` aplica un `UpdateItem` atómico (`ADD usedBytes :deltaBytes, fileCount :deltaFiles`) con `ConditionExpression: attribute_not_exists(usedBytes) OR usedBytes <= :maxAllowed`; si falla la condición, se borran el objeto en S3 y el ítem en DynamoDB y se devuelve `413`. Al eliminar archivos permanentemente, `ReleaseQuota` también usa `ADD` atómico (con *clamp* condicional a cero) para nunca pisar subidas concurrentes.

---

## 3. DynamoDB Single-Table + TTL: metadatos, permisos y seguridad sin Redis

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

- **Step-up tokens:** se almacena el **SHA-256** del token (si alguien leyera la tabla no podría reutilizarlo) y el consumo ejecuta un `DeleteItem` condicional (`attribute_exists(PK) AND expiresAt >= :now AND #sub = :sub AND email = :email`), garantizando uso único y expiración exacta incluso bajo *race conditions* entre réplicas.
- **Rate limiter:** usa ventana fija con `UpdateItem` condicional (`attribute_not_exists(#count) OR #count < :limit`), y si DynamoDB sufriera una indisponibilidad transitoria cae con gracia a un limitador local en memoria (*fail-safe*).

En ambos casos, el atributo `ttl` de DynamoDB se usa **solo como garbage collection** (su borrado en segundo plano es eventual, nunca un reloj exacto): la validez real siempre la imponen el `ConditionExpression` (`expiresAt >= :now`) y las claves particionadas por ventana (`W#<windowBucket>`), cubiertos con tests de expiración y contención concurrente.

---

## 4. Autenticación híbrida sin *account pre-hijacking*

Combinar **Google OAuth2** (`Authorization Code + PKCE S256`) y **email/password** sobre **Amazon Cognito** suele introducir un fallo de seguridad clásico: un atacante registra una cuenta sin confirmar con el correo de la víctima antes de que esta inicie sesión con Google, o intenta fijar una contraseña sobre una cuenta OAuth existente.

CloudDrive cierra ambos vectores con dos reglas explícitas:

1. **Vinculación controlada en `PreSignUp` (Lambda):** cuando un usuario inicia sesión con Google (`email_verified = true`), un trigger Lambda verifica si existe una cuenta nativa confirmada para enlazarla con `AdminLinkProviderForUser`, y **elimina cualquier cuenta nativa `UNCONFIRMED`** (*squatter*) antes de completar el registro.
2. **Flujo *OAuth-first* para configurar contraseña:** si el correo ya existe vía OAuth y alguien intenta registrar una contraseña desde el formulario tradicional, el backend **descarta la contraseña inmediatamente** y exige una autenticación OAuth fresca para emitir el token step-up de 5 minutos atado a `(sub, email)` antes de habilitar `POST /auth/password/setup`.

En el frontend, las sesiones viajan en cookies **`HttpOnly`** verificadas contra **JWKS** en el backend, y el `proxy.ts` de **Next.js 16** detecta la expiración del `id_token` en SSR para refrescar automáticamente contra `/auth/refresh` y rotar las cookies antes de renderizar Server Components (evitando cierres de sesión inesperados al recargar tras 1 hora).

---

## 5. Pipelines asíncronos con `S3 → SQS (+ DLQ) → Go` (sin Redis)

En la vista de cuadrícula (*Grid View*), renderizar 30 fotos originales de smartphone (`4000×3000` px, 5–10 MB cada una) obliga al navegador a bajar cientos de megabytes y decodificar ~360 megapíxeles en GPU/RAM. Los thumbnails reducidos (`400×400` JPEG, ~15 KB) son 100×–500× más livianos.

Para generarlos de forma asíncrona, evalué cuatro alternativas:

| Criterio | Redis + Worker | S3 → Lambda directo | S3 → SQS (+ DLQ) → Go *(Elegida)* | On-Demand (CloudFront) |
| --- | --- | --- | --- | --- |
| **Costo idle AWS** | ~$15–$50/mes | `$0` | **`$0`** | `$0` |
| **Picos (100+ subidas)** | Bueno | Riesgo de throttling | **Excelente** (buffering + concurrencia controlada) | Latencia en primera apertura |
| **Aislamiento de fallos** | Reintentos en librería | Poca visibilidad | **Visibility Timeout + DLQ + Alarma** | Errores llegan al usuario |
| **Paridad con LocalStack** | Requiere contenedor extra | Inestable (DinD) | **Total** (`S3 → SQS` nativo + poller Go) | No soportado limpiamente |

### Cuatro detalles que evitan bugs de producción en el pipeline

1. **Aislamiento total del API (`ADR-010`):** aunque en desarrollo local con LocalStack el poller puede correr embebido dentro del servidor Go, en AWS el procesamiento de miniaturas corre en un binario dedicado (`backend/cmd/thumbnail-worker`) desplegado como **AWS Lambda ARM64 (`provided.al2023`, `1024 MiB`, timeout `60s`)** conectado a SQS con **Partial Batch Response** (`reportBatchItemFailures: true`) y `maxConcurrency: 5`. Al desplegar con CDK, `ENABLE_EMBEDDED_THUMBNAIL_WORKER=false` desactiva el poller embebido y remueve los permisos de la cola del rol IAM del API: los picos de imágenes de 25 MB nunca degradan la latencia HTTP.
2. **Cero recursión infinita:** la notificación de S3 filtra estrictamente por el prefijo `users/`, mientras los thumbnails se escriben en `thumbnails/<userSub>/<itemId>.jpg`. Guardar una miniatura nunca puede disparar otro evento.
3. **Detección en 3 capas (no confiar en la extensión ni en el MIME):**
   - *Capa 1 (pre-descarga):* allowlist normalizada de MIME/extensión para ignorar `.zip`, `.mp4` o `.exe` sin gastar un `GetObject` en S3.
   - *Capa 2 (magic bytes y contenedor):* tras descargar (limitado a `25 MB` con `io.LimitReader`), se inspeccionan bytes reales (`FF D8 FF`, `89 50 4E 47`, `%PDF-`, o `PK 03 04` más entrada interna obligatoria como `word/document.xml` para distinguir `.docx` de un `.zip` cualquiera).
   - *Capa 3 (protección anti decompression-bomb):* `image.DecodeConfig` valida dimensiones antes de decodificar píxeles y rechaza imágenes que superen `40 megapíxeles` o `10000×10000` px.
4. **Sin problema N+1:** `GET /api/items` embebe directamente una URL prefirmada de 15 minutos en cada ítem con `thumbnailStatus == READY`, para que el frontend pinte la grilla en paralelo en una sola llamada.

El mismo patrón **`SQS + DLQ + Alarma CloudWatch`** se reutilizó para los correos de invitación al compartir archivos o carpetas: el permiso se guarda primero en DynamoDB, la notificación se encola de forma asíncrona (`< 30 ms` en la API) y el worker entrega vía **Amazon SES v2** (con IAM Task Role) o SMTP con `wneessen/go-mail`, cayendo automáticamente a un pool acotado en memoria con *graceful shutdown* en entornos locales sin SQS.

---

## 6. Compartición recursiva, versionado S3 y clientes AWS en Go puro

Otros tres pilares hicieron que el sistema se sintiera completo y coherente:

- **Herencia de permisos en carpetas sin duplicar filas:** en vez de clonar filas de permisos por cada archivo hijo al compartir una carpeta, `resolveSharedAccess` sube por la cadena de padres (con límite de 64 niveles y detección de ciclos), toma el rol más alto (`editor > viewer`), revoca el acceso al subárbol si cualquier ancestro entra a la papelera y construye *breadcrumbs* acotados a la carpeta compartida para no filtrar nombres de carpetas externas.
- **Enlaces públicos con contraseña segura:** las contraseñas se hashean con **PBKDF2-HMAC-SHA256** (120,000 iteraciones, salt aleatorio de 16 bytes, comparación en tiempo constante) y se verifican siempre en el body de un `POST`, nunca por query string.
- **Versionado nativo en S3:** `CloudDriveFilesBucket` tiene `versioned: true` con retención de hasta 10 versiones previas durante 90 días. Restaurar una versión antigua usa `CopyObjectVersion` (no destructivo), y vaciar la papelera purga todas las versiones y *delete markers* con `DeleteAllObjectVersions`.
- **SigV4 y runtimes Lambda en Go estándar (`backend/internal/awsclient`, `backend/internal/lambdahttp`):** todas las llamadas a Cognito, DynamoDB, S3, SQS y SES v2 se firman con un cliente propio sobre `net/http` y `crypto/hmac` (soporta credenciales estáticas en LocalStack, ECS Container Credentials e IMDSv2 con caché thread-safe y refresco automático), y el adaptador HTTP para **Lambda Function URL v2** tampoco requiere SDK externo. El resultado es un `go.mod` con **una única dependencia directa** (`github.com/wneessen/go-mail` para manejar TLS/STARTTLS y MIME en SMTP).

---

## 7. Perfiles de costo en AWS CDK, CI real con LocalStack y próximos pasos

Todo el stack se define en **AWS CDK** (`aws/cloud-drive/lib/cloud-drive-stack.ts`) con guardrails de producción: bandera `RETAIN_DATA=true` para proteger S3/DynamoDB/Cognito y activar Point-in-Time Recovery, certificados ACM validados por DNS, secretos OAuth resueltos dinámicamente desde **AWS Secrets Manager** (`GOOGLE_CLIENT_SECRET_NAME`, con un guardrail en síntesis y preflight que rechaza secretos en texto plano cuando `RETAIN_DATA=true`), alarmas CloudWatch (DLQs, errores de `PreSignUp` y de la Lambda de thumbnails, throttles de DynamoDB y 5xx del ALB) enrutadas a un tópico **SNS con TLS obligatorio**, y `pnpm cdk:preflight` antes de desplegar.

### Arquitectura adaptable al presupuesto (`ADR-010`)

En la primera versión del stack, activar `DEPLOY_BACKEND=true` siempre levantaba NAT Gateway + 2 ALBs + 4 tareas ECS Fargate (~$90–$100/mes fijos), algo excesivo para demos o staging. Con **ADR-010**, la infraestructura soporta cuatro perfiles con solo cambiar variables de entorno:

| Perfil | Flags CDK | Topología de cómputo | Costo idle est. |
| --- | --- | --- | --- |
| **Solo datos y eventos** | `DEPLOY_BACKEND=false` | Cognito, S3, DynamoDB, SQS (+ DLQs), Lambdas `PreSignUp` y Thumbnails | **`$0 / mes`** |
| **Serverless Demo** | `DEPLOY_BACKEND=true`<br/>`BACKEND_COMPUTE=lambda` | API Go ARM64 en **AWS Lambda Function URL** (sin VPC/NAT/ALB) + Next.js en Vercel/Cloudflare | **`$0 / mes`** |
| **Budget ECS** | `BACKEND_COMPUTE=fargate`<br/>`DEPLOYMENT_PROFILE=budget` | Subredes públicas (`0` NAT Gateways), 1 tarea/servicio y **un solo ALB compartido** | **~$25–$35 / mes** |
| **Production HA ECS** | `BACKEND_COMPUTE=fargate`<br/>`DEPLOYMENT_PROFILE=ha` + `RETAIN_DATA=true` | Multi-AZ con subredes privadas, NAT Gateway, ALBs dedicados, 2 tareas/servicio y PITR | **~$90–$100 / mes** |

En **GitHub Actions**, cada push corre:
1. `go vet`, `go test -race` y build del backend (incluyendo `cmd/server` y `cmd/thumbnail-worker`).
2. Biome, typecheck, tests de CDK y build de Next.js.
3. Un job **`e2e-localstack`** que levanta `localstack/localstack:3.8` (`s3,dynamodb,sqs`), ejecuta 11 suites contra APIs AWS reales y luego corre **Playwright en Chromium** cubriendo registro, recarga SSR, subida directa a S3, versionado/restauración, compartición de carpetas y enlaces públicos con contraseña.

::callout{color="info" icon="i-lucide-compass"}
**Siguientes pasos naturales si creciera el tráfico:**
1. **Caché en borde con CloudFront:** servir los thumbnails con *CloudFront Signed Cookies* reduciría los costos de salida directa desde S3 y bajaría la latencia de la vista en cuadrícula a escala global.
2. **Rasterizado visual completo de documentos y video:** gracias a la abstracción del paquete `thumbnail`, se puede pasar de tarjetas generadas en Go puro a una Lambda en contenedor con `poppler`/`libreoffice` o `ffmpeg` sin tocar el pipeline `S3 → SQS (+ DLQ)` ni el esquema de DynamoDB.
3. **Trazabilidad distribuida (OpenTelemetry):** propagar `traceparent` desde el API Go hacia los mensajes SQS y las Lambdas para correlacionar una subida lenta de punta a punta en CloudWatch X-Ray.
::

---

## Conclusión

Lo más valioso de construir **CloudDrive** no fue tener otro clon visual de Google Drive, sino obligarme a resolver los problemas de borde que rara vez aparecen en tutoriales: cuotas autoritativas contra S3, consistencia multi-instancia sin Redis, seguridad real en account linking, aislamiento de workers en Lambda ARM64, perfiles de costo desde `$0/mes` hasta HA y pruebas E2E contra servicios AWS reales en CI.

Puedes explorar el código fuente completo, la guía rápida de arranque y los 10 ADRs originales en [github.com/angelchavez19/cloud-drive](https://github.com/angelchavez19/cloud-drive).
