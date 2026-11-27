# ESD Control SaaS — Plataforma Enterprise ANSI/ESD S20.20 (Versión Beta Híbrida)

Plataforma SaaS multi-tenant para gestión normativa **ANSI/ESD S20.20**, trazabilidad de auditorías en notación científica ($M \times 10^n\;\Omega$), analítica predictiva determinística de deriva $\log_{10}$, gestión de fallas **CAPA**, Copiloto IA con RAG jerárquico y motor comercial B2B con privacidad **Zero-PII**.

> **Estado del Repositorio:** Versión **Beta Operativa Híbrida** lista para transferencia técnica (*Handover*). Funciona hoy sobre **Google Apps Script + Google Sheets** e incluye la arquitectura desacoplada en **React + TypeScript** y los planos SQL completos para migrar a **AWS Aurora PostgreSQL + pgvector + FORCE RLS**.

---

## Inicio Rápido (3 minutos)

```powershell
# 1. Copiar plantillas de entorno (sin credenciales reales)
Copy-Item .env.example .env
Copy-Item frontend-react\.env.example frontend-react\.env
Copy-Item landing-site\.env.example landing-site\.env

# 2. Ejecutar la suite automatizada completa (30 pruebas: Core TS + Frontend + GAS VM)
npm test

# 3. Levantar la Landing Comercial local (puerto 5175)
cd landing-site && npm install && npm run dev
```

**Requisitos base:** Node.js `>= 22.0.0`, npm `>= 10.0.0`, Git `>= 2.40`, PowerShell `5.1+/7+`, `@google/clasp` (solo para entornos GAS).

---

## Arquitectura Híbrida: Qué Incluye Este Repo vs. Cloud Externo

| Componente | Incluido en este Repositorio (Beta Actual) | Infraestructura Cloud Target (Externa / Fase Final) |
|---|---|---|
| **Backend** | Google Apps Script (`0_Setup_Database.js` – `8_Mod_IA.js`) + puente JSON-RPC `doPost(e)` | API intermedia **Node.js / AWS Lambda + API Gateway** |
| **Base de Datos** | Operación en Google Sheets + **5 scripts SQL** (`database/`) para PostgreSQL 16+ (`pgvector` + `FORCE RLS`) | **AWS Aurora / RDS PostgreSQL** o **Supabase** |
| **Frontend** | Workspace **React + TypeScript** (`frontend-react/`) + **Landing Page** (`landing-site/`) | CDN productivo (**AWS CloudFront + S3** / Vercel) |
| **Desacoplamiento** | Repository Pattern (`IRepositories.ts`, `GasBridgeAdapter.ts`, `AwsPostgresRestAdapter.ts`) + Core TS (`src/`) | Pipeline CI/CD en nube |
| **Identidad / Storage / Pagos** | `IdentityBrokerService.ts` (Fail-Closed + PKCE), Drive restringido al dominio, flujo comercial Beta | **AWS Cognito / Auth0 / WorkOS** (Entra ID / Google SSO), **AWS S3** y **Stripe** |

---

## Estructura del Repositorio

```text
.
├── 0_Setup_Database.js .. 8_Mod_IA.js   # Backend operativo Beta (Google Apps Script)
├── Index.html, View_*.html, Logic_*.html # Vistas operativas Beta integradas en GAS
├── src/                                  # Servicios Core TypeScript (Auth, Zero-PII, AI Pipeline, Copilot, Gateway)
├── frontend-react/                       # SPA corporativa modular (React 18 + TS + Tailwind + Adapters)
├── landing-site/                         # Sitio público de marketing desacoplado (React + Vite)
├── database/                             # Esquema PostgreSQL multi-tenant + migraciones 001..004 (pgvector + FORCE RLS)
├── scripts/provision-preview.ps1         # Aprovisionador aislado de entornos GAS (DEMO / CLEAN)
├── tests/                                # Suite TDD (30 pruebas: unit1-core, unit2-frontend, unit3-gas)
├── docs/handover/                        # Paquete completo de transferencia técnica
├── .gitignore                            # Bloqueo estricto de secretos, .env, .clasp.json, node_modules y previews
├── .env.example                          # Plantilla de variables backend / Cloud Target
└── clasp.example.json                    # Plantilla segura para vinculación local de clasp
```

---

## Paquete de Transferencia Técnica (`docs/handover/`)

Lee estos 5 documentos en orden si estás llegando al proyecto desde cero:

1. **[01 — Arquitectura Híbrida, 3 Planos y Destino Cloud](docs/handover/01-arquitectura-hibrida-y-cloud.md)**
   Problema industrial ANSI/ESD S20.20, comparativa explícita Beta vs. Cloud Target, Control Plane / Tenant Plane / Superficie Comercial y catálogo de migraciones SQL.
2. **[02 — Mapa Funcional y Matriz RBAC](docs/handover/02-mapa-funcional-y-rbac.md)**
   Detalle de los 8 módulos operativos + tabla exacta de permisos por rol (`SAAS_OWNER`, `CLIENT_ADMIN`, `SUPERVISOR`, `TECNICO_CAPA`, `AUDITOR`).
3. **[03 — Instalación y Pruebas Locales](docs/handover/03-instalacion-y-pruebas-locales.md)**
   Prerrequisitos, levantamiento de Vite (`landing-site/` y `frontend-react/`), ejecución de `npm test` y creación de entornos aislados GAS en modo `DEMO` con `provision-preview.ps1`.
4. **[04 — Hoja de Ruta y Buenas Prácticas](docs/handover/04-hoja-de-ruta-y-buenas-practicas.md)**
   Qué está estable en Beta, qué falta construir para AWS/Stripe/SSO, metodología `ub-mode`, Design Tokens, ramas `main` vs. `staging` y candados `FORCE RLS`.
5. **[05 — Guía de Conexión a Git y Checklist Pre-Push](docs/handover/05-guia-git-y-publicacion.md)**
   Checklist de higiene de secretos y comandos exactos para inicializar y subir el repositorio.

---

## Comandos Principales

| Comando | Descripción |
|---|---|
| `npm test` | Ejecuta las 30 pruebas automatizadas (Core TS + Frontend React Core + GAS Backend en VM) |
| `npm run test:core` | Pruebas de `AuthService`, `ZeroPiiPrivacyFunnel`, `PostgresAiPipelineService`, `B2BIntelligenceGateway` y `AgenticCopilotService` |
| `npm run test:frontend` | Pruebas de `IdentityBrokerService` (fail-closed), analítica Pareto `CICLO` y política de reintentos |
| `npm run test:gas` | Pruebas de `doPost` JWT, aislamiento multi-tenant RLS, CAPA idempotente, ETL y branding |
| `npm run dev:landing` | Levanta la Landing Comercial en `http://localhost:5175` |
| `npm run typecheck:landing` | Verifica tipos TypeScript de `landing-site/` |
| `.\scripts\provision-preview.ps1 -Mode DEMO -EnvName "DEMO-LOCAL"` | Crea un entorno GAS + Sheets 100% aislado sin tocar producción |
