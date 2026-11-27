# 4. Hoja de Ruta: Módulos Pendientes, Transición a la Nube y Buenas Prácticas

## 4.1 Estado de la Versión Beta vs. Pendientes para Producción Cloud

| Área | Estado en Versión Beta (Listo hoy) | Pendiente para Fase Cloud Productiva |
|---|---|---|
| **Operación ESD en Planta (GAS)** | Estable: Kiosco, Dashboard BI, CAPA idempotente, Calidad EAV, Estructura/Planos, DataHub ETL, Copiloto IA y multi-tenancy endurecido. | Retiro gradual de Google Sheets/GAS una vez migrado el primer cliente piloto a AWS Aurora. |
| **Landing Page Comercial (`landing-site/`)** | Estable (`tsc --noEmit` limpio): Hero, Beneficios, Bento, Seguridad SSO, Pricing multi-moneda y Footer desacoplado. | Despliegue en dominio público independiente (CloudFront/S3 o Vercel) y conexión de analítica/CRM. |
| **Frontend Enterprise (`frontend-react/`)** | Módulos, adaptadores, `IdentityBrokerService` fail-closed, `biAnalyticsCore` y providers construidos y probados. | Completar entrypoint `index.html` + `src/main.tsx`, instalar `node_modules` en CI y ejecutar pruebas E2E de navegación completa. |
| **Base de Datos Cloud (`database/`)** | Esquema base y 4 migraciones SQL (`pgvector` + `FORCE RLS` + Control Plane + Billing) escritos. | Aprovisionar instancia **AWS Aurora/RDS PostgreSQL 16+** (o Supabase), ejecutar migraciones `001`–`004` y crear rol runtime sin `BYPASSRLS`. |
| **Capa API / Compute** | Servicios Core TS listos en `src/` (`AuthService`, `ZeroPiiPrivacyFunnel`, `PostgresAiPipelineService`, `AgenticCopilotService`, `B2BIntelligenceGateway`). | Construir servidor HTTP **Node.js / AWS Lambda + API Gateway** que exponga `/v1/rpc/*`, valide JWT en middleware y abra transacciones `BEGIN READ ONLY` / `SET LOCAL app.current_tenant_id`. |
| **SSO Corporativo (OIDC / SAML 2.0)** | Home Realm Discovery y soporte PKCE/state/nonce listos en `IdentityBrokerService.ts`. | Configurar **AWS Cognito / Auth0 / WorkOS** con Pre-Token Hook inyectando `custom:tenant_id`, `custom:rol_asignado`, `custom:allowed_sites` y federación Microsoft Entra ID / Google Workspace. |
| **Almacenamiento de Evidencias (S3)** | Subida segura restringida al dominio en Google Drive (`4_Mod_CAPA.js`). | Conectar **AWS S3** con URLs prefirmadas de corta duración y soporte BYOS por tenant. |
| **Facturación Multi-Moneda (Stripe)** | Flujo comercial, catálogo de planes y Clickwrap SHA-256 funcionales en Beta. | Integrar **Stripe Checkout + Customer Portal + Webhooks** firmados para transiciones automáticas `TRIAL` → `ACTIVO` / `PAST_DUE` / `SUSPENDIDO`. |
| **Refactor Estructural Continuo** | 30 pruebas de regresión protegiendo seguridad, analítica y contratos clave. | Descomponer funciones monolíticas (`exportFlatReport`, `getDashboardData`, `EnterpriseRootProvider`, `OperationalDashboardView`) manteniendo CRAP < 10. |

---

## 4.2 Buenas Prácticas Obligatorias del Equipo

### 1. Metodología de Ingeniería (`ub-mode` / Vibecoding Disciplinado)
- **First Make it Work → Then Make it Right → Practice:** Toda corrección o nueva funcionalidad parte de una prueba que reproduzca el comportamiento esperado (*TDD RED → GREEN*).
- **Disciplina de Fronteras (*Boundary Discipline*):** Valida y parsea toda entrada externa en el borde (HTTP/RPC/Sheets); mantén la lógica de negocio en funciones puras testables (ejemplo: `biAnalyticsCore.ts`, `ZeroPiiPrivacyFunnel.ts`).
- **Idempotencia:** Toda mutación crítica (`resolveTicket`, `indexClosedCapaTicket`, `captureB2BCommercialLead`, webhooks de pago) debe tolerar reintentos sin duplicar registros ni archivos.
- **Sin `any` silencioso ni fallbacks fail-open:** Ante ausencia de sesión, secreto o tenant, el sistema **siempre debe denegar acceso o lanzar error explícito**.

### 2. Sistema de Diseño y Design Tokens
- Centraliza colores, tipografía, espaciado y radios en `frontend-react/src/shared/styles/tokens.css` y `landing-site/src/styles/tokens.css`.
- Nunca hardcodees colores de marca por cliente dentro de componentes; usa variables CSS (`--token-*`) hidratadas dinámicamente por el branding del tenant.

### 3. Estrategia de Ramas en Git
- `main`: Rama protegida, siempre estable y desplegable. Solo recibe cambios vía Pull Request con `npm test` en verde.
- `staging`: Rama de integración para pruebas en entorno GAS `DEMO` y validación QA antes de pasar a `main`.
- `feature/<ticket>-<descripcion>` y `fix/<ticket>-<descripcion>`: Ramas efímeras de trabajo diario.
- **Commits atómicos y descriptivos:** Cada commit debe indicar *por qué*, *qué cambió* y *cómo se probó*.

### 4. Candados de Seguridad No Negociables (`FORCE RLS` y Zero-PII)
- En PostgreSQL, **nunca** otorgues `BYPASSRLS` al rol de aplicación (`app_tenant_runtime`).
- Toda consulta operativa debe correr dentro de una transacción con `SET LOCAL app.current_tenant_id = $1`.
- Ningún payload que salga hacia LLMs del Control Plane puede omitir `ZeroPiiPrivacyFunnel` ni `assertZeroPiiContract`.
- Ninguna API key de LLM debe viajar en query strings (`?key=`); usa siempre headers (`x-goog-api-key`, `x-api-key`, `Authorization: Bearer`).
