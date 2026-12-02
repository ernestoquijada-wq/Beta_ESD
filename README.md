# ESD Control SaaS — Plataforma Enterprise ANSI/ESD S20.20 (Local & Cloud-Native)

Plataforma SaaS multi-tenant para gestión normativa **ANSI/ESD S20.20**, trazabilidad inmutable **ALCOA+ / WORM** (FDA 21 CFR Part 11, ISO 13485, AS9100D, IATF 16949), auditorías en notación científica ($M \times 10^n\;\Omega$), **Biblioteca SOP aislada por `FORCE RLS` + RAG Híbrido de 4 Niveles (`N1`–`N4`)**, cierre estructurado **CAPA con AI Quality Gatekeeper**, **Triaje Público QR `/report`**, **Hoja de Vida Predictiva (`RUL` / `MTBF`)**, **Motor RTLS IoT en vivo (`BLE` / `RFID UHF` / `UWB`)**, Webhooks salientes firmados (`HMAC-SHA256`) y **Radar Comercial B2B Dual** con privacidad **Zero-PII** y $k$-anonimato ($k \ge 3$).

> **Línea Oficial (`main` — Ola 4 Completa):** **100% Local & Cloud-Native** (**React 18 + TypeScript + REST API + PostgreSQL 16 / `pgvector` + `FORCE RLS`**), con `AwsPostgresRestAdapter.ts` / `HttpRestClient.ts` como único canal oficial de transporte, **cero `<select>` nativos** (`<EnterpriseSelect />` unificado), **cero `any`** en contratos/servicios y **134 pruebas unitarias en verde (`unit1`–`unit17`)**.

---

## Mapa de Módulos y Capacidades (Olas 1–4)

| Plano | Módulo / Superficie | Capacidades Clave |
|---|---|---|
| **Tenant Plane** | **Centro de Control (`Operativa`, `Hotspots Live`, `Plano CAD 2D/3D`, `BI`)** | Monitoreo EPA en tiempo real, zonas responsivas 2D/3D con edición directa, Pareto y Heatmap por turno IANA, **Capa RTLS en Vivo** (Gateways/Portales RFID/BLE/UWB + posición animada + alertas de salida de zona) y acceso 1-clic a la **Hoja de Vida RUL/MTBF**. |
| **Tenant Plane** | **Auditorías y Kiosco** | Escaneo QR/Code 128, captura científica ($M \times 10^n\;\Omega$), interlocks de calibración/UTC/Step-Up MFA y **evidencia multimedia en vivo** (cámara foto/video, archivo local, nube y Lightbox con vista previa). |
| **Tenant Plane** | **Gestión CAPA + Triaje Inter-Áreas** | Cierre estructurado obligatorio en **4 campos** (causa raíz, componente afectado, acción correctiva, lectura post-reparación), **AI Quality Gatekeeper** (bloquea textos vagos), **redacción técnica en 1 clic** con cita de autoridad `N1`/`N2`, y **Bandeja de Hallazgos QR** con conversión a Ticket CAPA en 1 clic. |
| **Tenant Plane** | **Inventario de Activos + Hoja de Vida (`RUL` / `MTBF`)** | Consecutivo atómico `ESD-XXXX`, etiquetas **QR / Code 128 / Híbrido** en lote, **Expediente Predictivo (`getAssetLifecycleProfile`)** con regresión $\log_{10}$ (*Estimated Days to Failure / RUL*), **MTBF por componente**, órdenes preventivas idempotentes, línea de tiempo unificada y pestaña **`📡 RTLS / RFID / BLE`**. |
| **Tenant Plane** | **Procesos y SOPs Internos (`N1`–`N4`) + Copiloto IA** | Carga e indexación vectorial (`pgvector halfvec(768)`) de SOPs internos (`PDF`, `DOCX`, `Markdown`, `TEXT`) con aislamiento **`FORCE RLS`**. El Copiloto IA cruza y cita explícitamente 4 niveles de autoridad (**N1 SOP Interno → N2 ANSI/ESD S20.20 → N3 CAPA Planta → N4 Mejores Prácticas Curadas**) y registra silenciosamente *Knowledge Gaps* Zero-PII. |
| **Tenant Plane** | **DataHub ETL, Webhooks y Motor RTLS IoT** | Exportación CSV/JSON con perfiles ETL, constructor BI, Webhooks `HMAC-SHA256` con guardia SSRF (`audit.*`, `capa.*`, `predictive.alert`, `asset.found_external`, `rtls.geofence_breach`, `rtls.low_battery`, `rtls.signal_lost`), gestión de Gateways/Tags (`POST /v1/telemetry/rtls` con `X-Gateway-Key`) y **Simulador RTLS sin hardware**. |
| **Tenant Plane** | **Configuración, SSO, BYOS WORM y Suscripción** | Mapeo de grupos Entra ID / Google Workspace (JIT + SCIM), custodia **BYOS AWS S3 / Azure Blob** con Object Lock WORM, interruptor InfoSec por tenant **`require_sso_for_qr_report`** para `/report`, turnos por planta y facturación SaaS. |
| **Público Ligero** | **Triaje Rápido QR (`/report`)** | Vista móvil aislada (`/report?asset=ESD-XXXX&t=<HMAC>` o `?module=report`) sin sidebar ni exposición de auditorías/SOPs. Política híbrida: **QR firmado HMAC sin login** + *rate-limiting* anti-spam por defecto, o **sesión SSO obligatoria** si el tenant activa el interruptor InfoSec. |
| **Control Plane** | **Inteligencia B2B (`SAAS_OWNER`) — Radar Comercial Dual** | 100% aislado del `Tenant Plane` bajo privacidad **Zero-PII + $k \ge 3$ clientes únicos**. Clasifica oportunidades en dos motores: **Motor 1 · Consumibles / Hardware / RTLS** (desgaste por componente + extravíos) y **Motor 2 · Consultoría Normativa & SOPs** (*Knowledge Gaps* del Copiloto + recurrencia de rechazos). |

---

## Prueba los Flujos Clave en Local en 3 Minutos

### Paso 0: Levantar API REST (`:4000`) + Frontend (`:5174`)
```powershell
# Primera vez: copiar plantillas de entorno e instalar dependencias
Copy-Item .env.example .env
Copy-Item frontend-react\.env.example frontend-react\.env
Copy-Item landing-site\.env.example landing-site\.env
npm run install:frontend
npm run install:landing

# Levantar todo en 1 clic (Windows: API :4000 + App :5174 + Landing :5175)
.\scripts\start-cloud-local.cmd

# O en dos terminales separadas:
npm run dev:api        # API REST Local (http://localhost:4000/v1)
npm run dev:frontend   # Enterprise React App (http://localhost:5174)
```
**Requisitos base:** Node.js `>= 22.0.0`, npm `>= 10.0.0`, Git `>= 2.40`.

---

### Flujo 1 (45 s) — Simular un Cruce de Portal RFID en el Plano 2D/3D (RTLS en Vivo)
1. Abre **`http://localhost:5174`** en **Centro de Control → Plano CAD 2D/3D**.
2. Verifica que el botón **`📡 Capa RTLS en Vivo`** esté activo: verás los Gateways/Portales (`GW-SMT-BLE-01`, `Portal RFID UHF Acceso EPA Norte`, `Ancla UWB`) y los activos etiquetados con pulso animado y badge `RFID` / `BLE` / `UWB`.
3. Haz clic en **`🚨 Simular Cruce Portal RFID`** en la barra RTLS del plano (o entra a **DataHub ETL → `📡 RTLS IoT & Simulador`** / **Inventario de Activos → `📡 RTLS / RFID / BLE`** para probar los 5 escenarios: Movimiento, Cruce de Portal, Batería `<15%`, Sin Señal y Retorno a EPA).
4. **Resultado esperado:** el activo (`ESD-0005`) se desplaza al portal RFID, se enciende en rojo pulsante con badge **`🚨 SALIDA EPA`**, se notifica al supervisor y se dispara el webhook `rtls.geofence_breach`.

### Flujo 2 (45 s) — Cierre Estructurado CAPA con AI Quality Gatekeeper y Cita SOP N1
1. Ve a **Gestión CAPA** y haz clic en cualquier ticket **`ABIERTO`** (ej. `TKT-101` en `ESD-0003`).
2. Intenta escribir una descripción vaga como `"equipo reparado"` o `"listo"`: el **AI Quality Gatekeeper** bloqueará el cierre mostrando el puntaje de calidad y las observaciones normativas.
3. Completa los **4 campos obligatorios** (Categoría RCA, Componente Afectado, Tipo de Acción y Lectura Científica $M \times 10^n\;\Omega$) y haz clic en **`✨ Redactar Reporte Técnico en 1 Clic`**.
4. **Resultado esperado:** el asistente muestra el badge **`N1 · SOP Interno`** (`SOP-ION-008 §4.1`) si existe procedimiento interno (o **`N2 · Norma S20.20`** en caso contrario), redacta la nota auditable y habilita el botón **Certificar y Cerrar CAPA**.

### Flujo 3 (45 s) — Portal Público Ligero `/report` (Triaje QR) y Hoja de Vida RUL/MTBF
1. Ve a **Inventario de Activos** (o haz clic en una estación del **Plano CAD 2D/3D** → **Hoja de Vida**) y pulsa **`RUL/MTBF`** en cualquier estación (ej. `ESD-0003` o `ESD-0005`).
2. Revisa en el drawer la proyección **RUL (días antes de falla)**, **MTBF por componente**, la alerta de mantenimiento preventivo y la **Línea de Tiempo Unificada**.
3. Haz clic en **`Probar /report`** (abre `/report?asset=ESD-XXXX&t=<HMAC>` con firma criptográfica válida y sin sidebar).
4. Selecciona motivo (*Activo extraviado / fuera de zona*), captura ubicación y nombre, y envía el reporte. Luego regresa a **Gestión CAPA** para ver el hallazgo en la **Bandeja de Hallazgos Inter-Áreas** y probar **`Devolver a Estación`** o **`Convertir a CAPA (1 Clic)`**.
   - *Opcional InfoSec:* en **Configuración y SSO → SSO Entra ID & BYOS**, activa el interruptor **`Exigir SSO Corporativo`** para comprobar el bloqueo de reportes anónimos cuando la política estricta está habilitada.

### Flujo 4 (45 s) — Biblioteca SOP `N1`–`N4` y Radar Comercial B2B Dual (`SAAS_OWNER`)
1. Ve a **Ingeniería y Datos → Procesos y SOPs** para subir un procedimiento interno (`WI-ESD-04`) en Markdown/Texto/PDF/DOCX y observa la fragmentación automática en *chunks* `pgvector` bajo `FORCE RLS`.
2. Abre el **Copiloto IA** desde la barra superior y consulta un procedimiento cubierto (citará **`N1 · SOP Interno`** primero) y uno sin SOP interno (ej. *"manejo de stencils SMT"*, que citará **`N4 · Ref. Industria`** y registrará un *Knowledge Gap* Zero-PII silencioso).
3. En el selector de persona demo de la barra superior, cambia a **`SAAS_OWNER`** para abrir **Control Plane B2B** y visualizar el **Radar Comercial B2B Dual** (Motor 1 Hardware/RTLS vs. Motor 2 Consultoría SOP, protegido por $k \ge 3$).

---

## Arquitectura Cloud-Native (`main`)

| Componente | Entorno Local de Desarrollo | Infraestructura Cloud Productiva |
|---|---|---|
| **Backend REST & IoT** | Simulador REST local (`cloud-simulator-api/server.mjs` en `:4000`: `/v1/rpc/*`, `/v1/triaje/*`, `/v1/telemetry/rtls`) + Webhooks `HMAC-SHA256` | API **Node.js / AWS Lambda + API Gateway** |
| **Base de Datos** | Esquema base + **10 migraciones SQL** (`database/migrations/001..010`: `pgvector`, `FORCE RLS`, WORM ALCOA+, BYOS S3/Azure, Triaje/SOPs/RUL `009`, RTLS IoT `010`) | **AWS Aurora / RDS PostgreSQL 16+** (`pgvector` + `FORCE RLS` + Triggers WORM) |
| **Frontend** | Workspace **React 18 + TypeScript** (`frontend-react/`) + **Landing** (`landing-site/`) | CDN productivo (**AWS CloudFront + S3** / Vercel) |
| **Transporte Oficial** | `AwsPostgresRestAdapter.ts` / `HttpRestClient.ts` (`VITE_API_PROVIDER=AWS_POSTGRES_REST`) | REST/JSON autenticado con JWT OIDC + `X-Tenant-ID` / `X-Gateway-Key` |
| **Identidad / Storage / Pagos** | `IdentityBrokerService.ts` (Fail-Closed + PKCE) + Persona Switcher local | **AWS Cognito / Auth0 / WorkOS** (Entra ID / Google SSO), **AWS S3 / Azure Blob** y **Stripe** |

---

## Estructura del Repositorio

```text
.
├── src/                                  # Servicios Core TypeScript (Auth, Zero-PII, RAG N1-N4, CAPA Gatekeeper, Triaje HMAC, RUL/MTBF, RTLS IoT, WORM/BYOS)
├── frontend-react/                       # SPA corporativa modular (React 18 + TS + Tailwind + <EnterpriseSelect /> + Plano 2D/3D RTLS + /report)
├── landing-site/                         # Sitio público de marketing desacoplado (React + Vite)
├── cloud-simulator-api/                  # Servidor REST local (:4000) + motores Copilot RAG4, Triaje/RUL/Radar, RTLS IoT, Webhooks HMAC y Compliance
├── database/migrations/                  # Migraciones SQL 001..010 (pgvector, FORCE RLS, WORM ALCOA+, Triaje/SOPs/CAPA/RUL 009, RTLS IoT 010)
├── scripts/                              # Utilidades locales y gates ub-mode (start-cloud-local.cmd, audit-ub.mjs, mutate-critical.mjs)
├── tests/                                # Suite automatizada Cloud-Native (unit1..unit17 — 134 pruebas)
├── docs/                                 # Glosario oficial (GLOSSARY.md) y paquete de handover (docs/handover/01..06)
├── .github/workflows/ub-mode-gate.yml    # CI Gate automático (Typecheck, Builds, Coverage, DRYer, Mutation Testing)
└── .env.example                          # Plantilla de variables backend / Cloud-Native
```

---

## Rama Histórica de Google Apps Script (`legacy/gas-edition`)

La edición híbrida anterior sobre **Google Apps Script + Google Sheets** se conservó intacta en una rama y etiqueta dedicadas:

```bash
git fetch origin
git checkout legacy/gas-edition   # o git checkout v1.0-gas-beta
git checkout main                 # regresar a la línea oficial Local & Cloud-Native
```

---

## Documentación Técnica (`docs/`)

- **[Glosario Oficial del Dominio](docs/GLOSSARY.md)** — Lenguaje ubicuo de la plataforma (Multi-Tenant, S20.20, CAPA/Gatekeeper, RAG N1–N4, Triaje `/report`, RUL/MTBF, RTLS IoT y Radar B2B Dual).
- **[01 — Arquitectura Local & Cloud-Native y 3 Planos](docs/handover/01-arquitectura-hibrida-y-cloud.md)**
- **[02 — Mapa Funcional y Matriz RBAC](docs/handover/02-mapa-funcional-y-rbac.md)**
- **[03 — Instalación y Pruebas Locales](docs/handover/03-instalacion-y-pruebas-locales.md)**
- **[04 — Hoja de Ruta y Buenas Prácticas](docs/handover/04-hoja-de-ruta-y-buenas-practicas.md)**
- **[05 — Guía de Flujo Git y Checklist Pre-Push](docs/handover/05-guia-git-y-publicacion.md)**
- **[06 — Arquitectura Enterprise SSO, JIT, Break-Glass, BYOS y Blindaje WORM/ALCOA+ (Migración 008)](docs/handover/06-arquitectura-sso-jit-byos-enterprise.md)**

---

## Comandos Principales

| Comando | Descripción |
|---|---|
| `npm run dev` / `npm run dev:frontend` | Levanta la aplicación React Enterprise en `http://localhost:5174` |
| `npm run dev:api` | Levanta la API REST/IoT local en `http://localhost:4000` (`/v1/health`, `/v1/rpc/*`, `/v1/triaje/*`, `/v1/telemetry/rtls`) |
| `npm run dev:landing` | Levanta la Landing Comercial en `http://localhost:5175` |
| `npm test` | Ejecuta las **134 pruebas** (`unit1`–`unit17`: Core TS, React, Cloud API, WORM/BYOS y Ola 4 Sprints 1–4) |
| `npm run audit:ub` | Gate de complejidad ciclomática y duplicación DRYer (`0` duplicados `>= 0.80`) |
| `npm run test:mutate` | Pruebas de mutación en seguridad y matemáticas críticas (`>= 90%` mutantes eliminados) |
| `npm run typecheck:core` | Verifica tipos estrictos TypeScript en `src/` |
| `npm run typecheck:frontend` | Verifica tipos estrictos TypeScript en `frontend-react/` |
| `npm run typecheck:landing` | Verifica tipos estrictos TypeScript en `landing-site/` |
| `npm run build:frontend` | Compila el bundle productivo Vite de `frontend-react/` |
| `npm run build:landing` | Compila el bundle productivo Vite de `landing-site/` |
