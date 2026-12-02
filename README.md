# ESD Control SaaS — Plataforma Enterprise ANSI/ESD S20.20 (Local & Cloud-Native)

Plataforma SaaS multi-tenant para gestión normativa **ANSI/ESD S20.20**, trazabilidad de auditorías en notación científica ($M \times 10^n\;\Omega$), analítica predictiva determinística de deriva $\log_{10}$, gestión de fallas **CAPA**, etiquetado industrial multi-simbología (**QR / Code 128 / Híbrido**), captura multimedia en vivo en Kiosco, Webhooks salientes firmados (`HMAC-SHA256`), Copiloto IA con RAG jerárquico y motor comercial B2B con privacidad **Zero-PII**.

> **Línea Oficial (`main`):** A partir de `v3.1.0`, la rama **`main`** es **100% Local & Cloud-Native** (**React 18 + TypeScript + REST API + PostgreSQL 16 / pgvector + FORCE RLS**), utilizando exclusivamente `AwsPostgresRestAdapter.ts` / `HttpRestClient.ts` como canal oficial de transporte.

---

## Rama Histórica de Google Apps Script (`legacy/gas-edition`)

La edición híbrida anterior sobre **Google Apps Script + Google Sheets** se conservó intacta en una rama y etiqueta dedicadas por si requieres consultarla, auditarla o retomarla en el futuro:

```bash
# Consultar la rama dedicada de Google Apps Script
git fetch origin
git checkout legacy/gas-edition

# O inspeccionar el punto exacto congelado en el tag anotado
git checkout v1.0-gas-beta

# Regresar a la línea oficial Local & Cloud-Native
git checkout main
```

---

## Inicio Rápido Local (3 minutos)

```powershell
# 1. Copiar plantillas de entorno (sin credenciales reales)
Copy-Item .env.example .env
Copy-Item frontend-react\.env.example frontend-react\.env
Copy-Item landing-site\.env.example landing-site\.env

# 2. Instalar dependencias de frontend y landing (primera vez)
npm run install:frontend
npm run install:landing

# 3. Levantar todo el entorno local en un clic (Windows: API :4000 + App :5174 + Landing :5175)
.\scripts\start-cloud-local.cmd

# O levantar cada servicio por separado:
npm run dev:api        # API REST Local (simula API Gateway + Aurora Postgres en :4000)
npm run dev:frontend   # Enterprise React App en http://localhost:5174
npm run dev:landing    # Landing Comercial Pública en http://localhost:5175
```

**Requisitos base:** Node.js `>= 22.0.0`, npm `>= 10.0.0`, Git `>= 2.40`.

---

## Arquitectura Cloud-Native (`main`)

| Componente | Entorno Local de Desarrollo | Infraestructura Cloud Productiva |
|---|---|---|
| **Backend REST** | Simulador REST local (`cloud-simulator-api/server.mjs` en `:4000`) + Motor Webhooks `HMAC-SHA256` | API **Node.js / AWS Lambda + API Gateway** |
| **Base de Datos** | Esquema base + **8 migraciones SQL** (`database/migrations/001..008`, incl. bóveda WORM ALCOA+ y BYOS S3/Azure) | **AWS Aurora / RDS PostgreSQL 16+** (`pgvector` + `FORCE RLS` + Triggers WORM) |
| **Frontend** | Workspace **React 18 + TypeScript** (`frontend-react/`) + **Landing** (`landing-site/`) | CDN productivo (**AWS CloudFront + S3** / Vercel) |
| **Transporte Oficial** | `AwsPostgresRestAdapter.ts` / `HttpRestClient.ts` (`VITE_API_PROVIDER=AWS_POSTGRES_REST`) | REST/JSON autenticado con JWT OIDC + `X-Tenant-ID` |
| **Identidad / Storage / Pagos** | `IdentityBrokerService.ts` (Fail-Closed + PKCE) + Persona Switcher local | **AWS Cognito / Auth0 / WorkOS** (Entra ID / Google SSO), **AWS S3** y **Stripe** |

---

## Estructura del Repositorio

```text
.
├── src/                                  # Servicios Core TypeScript (Auth, Zero-PII, AI Pipeline, Copilot, HttpRestClient)
├── frontend-react/                       # SPA corporativa modular (React 18 + TS + Tailwind + AwsPostgresRestAdapter)
├── landing-site/                         # Sitio público de marketing desacoplado (React + Vite)
├── cloud-simulator-api/                  # Servidor REST local (:4000) + Motor Webhooks HMAC-SHA256 / SSRF Guard
├── database/                             # Esquema PostgreSQL multi-tenant + migraciones 001..008 (pgvector + FORCE RLS + WORM ALCOA+)
├── scripts/                              # Utilidades locales y gates ub-mode (start-cloud-local.cmd, audit-ub.mjs, mutate-critical.mjs)
├── tests/                                # Suite automatizada Cloud-Native (unit1..unit13)
├── docs/handover/                        # Paquete de documentación y transferencia técnica
├── .github/workflows/ub-mode-gate.yml    # CI Gate automático (Typecheck, Builds, Coverage, DRYer, Mutation Testing)
└── .env.example                          # Plantilla de variables backend / Cloud-Native
```

---

## Documentación Técnica (`docs/handover/`)

1. **[01 — Arquitectura Local & Cloud-Native y 3 Planos](docs/handover/01-arquitectura-hibrida-y-cloud.md)** — Pilares ANSI/ESD S20.20, transporte único REST y catálogo completo de migraciones SQL (`001`..`007`).
2. **[02 — Mapa Funcional y Matriz RBAC](docs/handover/02-mapa-funcional-y-rbac.md)** — Detalle de todos los módulos operativos (incl. Kiosco Multimedia, Etiquetas QR/Code 128 y Webhooks HMAC) y permisos por rol.
3. **[03 — Instalación y Pruebas Locales](docs/handover/03-instalacion-y-pruebas-locales.md)** — Guía paso a paso para levantar `:4000`, `:5174` y `:5175` y ejecutar los 5 gates de calidad.
4. **[04 — Hoja de Ruta y Buenas Prácticas](docs/handover/04-hoja-de-ruta-y-buenas-practicas.md)** — Estado `v3.1.0`, próximos pasos para despliegue AWS/Stripe/SSO y reglas `ub-mode` / `FORCE RLS`.
5. **[05 — Guía de Flujo Git y Checklist Pre-Push](docs/handover/05-guia-git-y-publicacion.md)** — Estrategia de ramas (`main`, `staging`, `legacy/gas-edition`) y verificación pre-push.
6. **[06 — Arquitectura Enterprise SSO, JIT, Break-Glass, BYOS y Blindaje WORM/ALCOA+ (Migración 008)](docs/handover/06-arquitectura-sso-jit-byos-enterprise.md)** — Flujo Entra ID vs. Google Workspace, validación `tid`/`hd`, mapeo de grupos, acceso de contingencia, BYOS S3/Azure con Object Lock, bóveda ALCOA+, interlocks de calibración/UTC/Step-Up MFA y comparativa de aislamiento.

---

## Comandos Principales

| Comando | Descripción |
|---|---|
| `npm run dev` / `npm run dev:frontend` | Levanta la aplicación React Enterprise en `http://localhost:5174` |
| `npm run dev:api` | Levanta la API REST local en `http://localhost:4000` (`/v1/health`, `/v1/rpc/*`) |
| `npm run dev:landing` | Levanta la Landing Comercial en `http://localhost:5175` |
| `npm test` | Ejecuta toda la suite automatizada Cloud-Native (Core TS + React + Cloud API + Olas 1–3) |
| `npm run audit:ub` | Ejecuta el gate de complejidad ciclomática y duplicación DRYer (`0` duplicados `>= 0.80`) |
| `npm run test:mutate` | Ejecuta pruebas de mutación en seguridad y matemáticas críticas (`>= 90%` mutantes eliminados) |
| `npm run typecheck:core` | Verifica tipos estrictos TypeScript en `src/` |
| `npm run typecheck:frontend` | Verifica tipos estrictos TypeScript en `frontend-react/` |
| `npm run typecheck:landing` | Verifica tipos estrictos TypeScript en `landing-site/` |
| `npm run build:frontend` | Compila el bundle productivo Vite de `frontend-react/` |
| `npm run build:landing` | Compila el bundle productivo Vite de `landing-site/` |
