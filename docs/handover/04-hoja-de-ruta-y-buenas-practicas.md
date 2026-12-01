# 4. Hoja de Ruta: Estado Cloud-Native, Próximos Pasos y Buenas Prácticas

## 4.1 Estado Actual (`v3.1.0` en `main`) vs. Despliegue Productivo en Nube

| Área | Estado Actual en `main` (`v3.1.0` Listo Hoy) | Siguiente Paso para Despliegue Productivo AWS/Cloud |
|---|---|---|
| **Separación de Arquitectura** | Rama `main` **100% Local & Cloud-Native** (`AwsPostgresRestAdapter` / `HttpRestClient`). Edición GAS congelada en `legacy/gas-edition` (`v1.0-gas-beta`). | Mantener desarrollo exclusivo sobre `main` y `staging`. |
| **Aplicación Enterprise (`frontend-react/`)** | Completa y compilando con `tsc && vite build` en verde: Dashboard BI + Plano CAD 2D/3D interactivo, Kiosco Full-Width 40/60 con **captura multimedia en vivo (foto/video/nube + Lightbox)**, CAPA RCA, Inventario con **10 categorías visuales (incl. Lupa/Stencil)**, Etiquetas **QR/Code 128/Híbrido** + Editor Visual, Calidad con recurrencia por turno, DataHub BI + Webhooks y Control Plane. | Despliegue CDN en **AWS CloudFront + S3** o **Vercel** con dominio corporativo y TLS. |
| **Landing Comercial (`landing-site/`)** | Estable (`tsc && vite build` en verde): Hero, Beneficios, Bento, Seguridad SSO, Pricing multi-moneda y Footer desacoplado. | Publicación en dominio comercial público y conexión de analítica/CRM. |
| **Base de Datos Cloud (`database/`)** | Esquema base + **7 migraciones SQL** (`001`..`007`: `pgvector`, `FORCE RLS`, Control Plane, Billing, Turnos/Recurrencia, Consecutivos/Plantillas QR y Webhooks) listas. | Aprovisionar **AWS Aurora/RDS PostgreSQL 16+** (o Supabase), ejecutar migraciones `001`–`007` y crear rol runtime `app_tenant_runtime` sin `BYPASSRLS`. |
| **Capa API / Compute** | Simulador REST local completo (`cloud-simulator-api/server.mjs`, `webhookEngine.mjs`, `copilotEngine.mjs`) + Servicios Core TS (`src/`). | Empaquetar endpoints `/v1/rpc/*` sobre **AWS Lambda + API Gateway** (o ECS/Fargate) conectados al pool real de PostgreSQL con `SET LOCAL app.current_tenant_id`. |
| **SSO Corporativo (OIDC / SAML 2.0)** | Home Realm Discovery, PKCE/state/nonce y Fail-Closed RBAC en `IdentityBrokerService.ts`. | Configurar **AWS Cognito / Auth0 / WorkOS** con Pre-Token Hook inyectando `custom:tenant_id`, `custom:rol_asignado` y `custom:allowed_sites`. |
| **Almacenamiento (S3) y Pagos (Stripe)** | Captura multimedia en Kiosco/CAPA y portal comercial multi-moneda con Clickwrap SHA-256 operativos en local. | Conectar **AWS S3** (URLs prefirmadas / BYOS) y **Stripe Checkout + Customer Portal + Webhooks** firmados. |
| **Calidad Automatizada (CI Gate)** | `ub-mode-gate.yml` ejecutando 5 gates: `tsc --noEmit`, Vite builds + SQL integrity, 87 pruebas (`npm test`), `audit:ub` (`0` duplicados) y `test:mutate` (**100% — 28/28**). | Integrar pruebas E2E Playwright contra entorno `staging` desplegado en nube. |

---

## 4.2 Buenas Prácticas Obligatorias del Equipo

### 1. Metodología de Ingeniería (`ub-mode`)
- **First Make it Work → Then Make it Right → Follow Practice:** Toda corrección o nueva funcionalidad parte de pruebas automatizadas que protejan fronteras y regresiones.
- **Disciplina de Fronteras (*Boundary Discipline*):** Valida y parsea toda entrada externa en el borde (HTTP/RPC/URLs); mantén la lógica de negocio en funciones puras testables (`biAnalyticsCore.ts`, `ZeroPiiPrivacyFunnel.ts`, `recurrenceHelpers.ts`, `evidenceHelpers.ts`, `webhookEngine.mjs`).
- **Idempotencia:** Toda mutación crítica (`resolveTicket`, `indexClosedCapaTicket`, `captureB2BCommercialLead`, notificaciones programadas, webhooks) debe tolerar reintentos sin duplicar registros.
- **Zero-`any` y Fail-Closed:** Sin `any` explícitos en `src/` ni `frontend-react/src/core/`; ante ausencia de sesión, secreto o `tenant_id`, el sistema siempre deniega acceso explícitamente.

### 2. Sistema de Diseño y Design Tokens
- Centraliza colores, tipografía, espaciado y radios en `frontend-react/src/shared/styles/tokens.css` y `landing-site/src/styles/tokens.css`.
- Usa variables CSS (`--token-*`) hidratadas dinámicamente por el branding del tenant.

### 3. Estrategia de Ramas en Git
- **`main`**: Rama oficial **100% Local & Cloud-Native**, siempre estable y con los 5 gates de CI en verde.
- **`staging`**: Rama de integración y QA previa a producción (sincronizada con `main`).
- **`legacy/gas-edition`** *(y tag `v1.0-gas-beta`)*: Rama histórica de solo referencia para la edición anterior de Google Apps Script.
- **`feature/<ticket>-<descripcion>`** y **`fix/<ticket>-<descripcion>`**: Ramas de trabajo diario vía Pull Request.

### 4. Candados de Seguridad No Negociables (`FORCE RLS`, SSRF Guard y Zero-PII)
- En PostgreSQL, **nunca** otorgues `BYPASSRLS` al rol de aplicación (`app_tenant_runtime`).
- Toda consulta operativa debe correr dentro de una transacción con `SET LOCAL app.current_tenant_id = $1`.
- Todo Webhook saliente debe pasar validación HTTPS + SSRF Guard (`validateWebhookTargetUrl`) y firma `HMAC-SHA256`.
- Ningún payload hacia LLMs del Control Plane puede omitir `ZeroPiiPrivacyFunnel` ni `assertZeroPiiContract`.
- Ninguna API key de LLM debe viajar en query strings (`?key=`); usa siempre headers (`x-goog-api-key`, `x-api-key`, `Authorization: Bearer`).
