# 1. Visión del Proyecto y Arquitectura Híbrida (Beta Actual vs. Destino Cloud)

## 1.1 Qué problema industrial resuelve ESD Control SaaS

Las plantas de manufactura electrónica, automotriz y aeroespacial deben demostrar cumplimiento continuo con la norma **ANSI/ESD S20.20** (control de descargas electrostáticas en Áreas Protegidas contra ESD — *EPAs*). Tradicionalmente esto se gestiona con hojas de cálculo manuales sin trazabilidad, sin validación matemática de lecturas científicas y sin alertas tempranas antes de que una estación salga de norma.

**ESD Control SaaS** resuelve cuatro pilares críticos:

1. **Trazabilidad Normativa ANSI/ESD S20.20:** Captura de mediciones en notación científica ($M \times 10^n\;\Omega$), listas de verificación dinámicas (modelo EAV), certificados digitales por estación y bitácora inmutable (`DB_Audit_Trail`).
2. **Motor Predictivo Determinístico ($\log_{10}$):** Normaliza lecturas ESD ($10^4$ a $10^{11}\;\Omega$) a escala $\log_{10}$ y calcula regresiones lineales de pendiente diaria y *Time-To-Failure* (TTF) en [ZeroPiiPrivacyFunnel.ts](../../src/domain/services/ZeroPiiPrivacyFunnel.ts) **sin depender de LLMs** (determinístico, auditable y sin alucinaciones).
3. **Resolución CAPA e IA en Cascada:** Cierre de hallazgos con causa raíz (RCA), evidencia fotográfica, verificación post-reparación y un Copiloto IA con RAG jerárquico (*SOP del Cliente > Norma Global > CAPA Validado*) más herramientas *sandboxed* de solo lectura.
4. **Modelo Comercial B2B y Prescripción Zero-PII:** Detecta patrones agregados de falla entre clientes (protegidos por $k$-anonimato $\ge 3$ y HMAC-SHA256 ciego semanal) para activar recomendaciones prescriptivas de suministros o asesoría técnica sin exponer datos confidenciales.

---

## 1.2 Claridad Arquitectónica: Qué incluye este Repo vs. Infraestructura Cloud Externa

> [!IMPORTANT]
> Este repositorio entrega una **Arquitectura Híbrida preparada para migración progresiva**. Hoy es **100% funcional** en modo Beta sobre Google Apps Script + Google Sheets, pero toda su capa frontend y dominio está desacoplada mediante el **Repository Pattern** para migrar a AWS/PostgreSQL sin reescribir la UI.

| Capa | Lo que **SÍ incluye** este repositorio (Versión Beta) | Lo que **NO incluye** (Infraestructura Cloud Target a contratar) |
|---|---|---|
| **Backend Operativo** | Motor completo en **Google Apps Script** (`0_Setup_Database.js` – `8_Mod_IA.js`) + puente JSON-RPC `doPost(e)` + vistas HTML/JS legacy operativas. | Servidores de cómputo gestionados (**AWS Lambda + API Gateway** o **Node.js/NestJS en ECS/Fargate**) que sustituirán a los archivos `.js` de GAS. |
| **Base de Datos** | Operación actual sobre **Google Sheets** + **planos SQL completos** en `database/` listos para PostgreSQL 16+ con `pgvector` (`halfvec(768)`) y `FORCE RLS`. | Instancia gestionada de base de datos (**AWS Aurora / RDS PostgreSQL** o **Supabase**). |
| **Frontend Corporativo** | Nueva SPA modular en **React 18 + TypeScript + Tailwind** (`frontend-react/`) + **Landing Page comercial** desacoplada (`landing-site/`). | Hosting productivo CDN (**AWS CloudFront + S3** o **Vercel/Netlify**) y dominio corporativo configurado. |
| **Desacoplamiento / Adapters** | Contratos (`IRepositories.ts`), `GasBridgeAdapter.ts` (activo en Beta) y `AwsPostgresRestAdapter.ts` (listo para Cloud) + servicios Core TS (`src/`). | Pipeline CI/CD conectado a cuenta AWS productiva. |
| **Identidad / SSO** | `IdentityBrokerService.ts` (HRD + PKCE + Fail-Closed RBAC) y puente JWT HS256 en GAS. | **Identity Broker OIDC/SAML real** (**AWS Cognito / Auth0 / WorkOS**) federado con Microsoft Entra ID y Google Workspace. |
| **Almacenamiento y Pagos** | Subida de evidencias a Google Drive (restringida al dominio) y flujo comercial Beta (`Commercial_Onboarding.html` / `CommercialOnboardingPortal.tsx`). | **AWS S3** (buckets privados + URLs prefirmadas / BYOS) e integración real con **Stripe** (webhooks, cobros multi-moneda USD/MXN/EUR). |

---

## 1.3 Diagrama de Arquitectura Híbrida y Migración

```mermaid
flowchart LR
    subgraph Clients["Superficies Frontend"]
        LP["Landing Site\n(landing-site/)"]
        SPA["React Enterprise SPA\n(frontend-react/)"]
        GASUI["UI GAS Integrada\n(Index.html + View_*.html)"]
    end

    subgraph Adapters["Patrón de Adaptadores (Desacoplamiento)"]
        REPO["IRepositories.ts\n+ RepositoryContainer.ts"]
        GBA["GasBridgeAdapter\n(Activo en Beta)"]
        AWS["AwsPostgresRestAdapter\n(Listo para Cloud)"]
    end

    subgraph BetaBackend["Backend Beta Actual (Incluido)"]
        GAS["Google Apps Script\n1_Config.js .. 8_Mod_IA.js"]
        SHEETS["Google Sheets\n+ Google Drive"]
    end

    subgraph CloudTarget["Cloud Target (Fase Final — Externo)"]
        APIGW["AWS API Gateway\n+ Node.js / Lambda"]
        IDP["Cognito / Auth0\n(OIDC + SAML 2.0)"]
        PG["AWS Aurora PostgreSQL 16+\npgvector + FORCE RLS"]
        S3["AWS S3 + Stripe"]
    end

    LP -->|"/signup, /pricing"| SPA
    SPA --> REPO
    REPO --> GBA
    REPO --> AWS
    GBA --> GAS
    GASUI --> GAS
    GAS --> SHEETS
    AWS -.->|"Cambio de VITE_API_PROVIDER"| APIGW
    APIGW -.-> IDP
    APIGW -.-> PG
    APIGW -.-> S3
```

---

## 1.4 Los 3 Planos Arquitectónicos

El sistema separa estrictamente responsabilidades, datos y rutas en tres planos independientes:

1. **Control Plane (`plane: 'CONTROL'` — Exclusivo `SAAS_OWNER`):**
   - Operado por el dueño del SaaS (no visible para clientes).
   - Incluye: *Mapa de Dolor Global Zero-PII* (solo expone clústeres con $k$-anonimato $\ge 3$ clientes distintos), *Customer Success Radar*, *Catálogo de Soluciones Prescriptivas B2B*, *Gobernanza SSO/Federación*, *Multi-LLM Gateway* (`src/core/ai/B2BIntelligenceGateway.ts`) y gestión global de suscripciones.
2. **Tenant Plane (`plane: 'TENANT'` — Operación Industrial por Cliente/Planta):**
   - Aislado por `tenant_id` (`id_cliente`) y alcance de planta (`id_planta` / `allowed_sites`).
   - En PostgreSQL, cada transacción ejecuta `SET LOCAL app.current_tenant_id = $1` bajo el rol sin privilegios `app_tenant_runtime` con `FORCE ROW LEVEL SECURITY`.
   - En Beta GAS, el aislamiento se aplica mediante validación JWT en `doPost(e)`, `requireRole_()` y filtros por tenant/planta en los módulos `1_Mod_*` a `8_Mod_IA.js`.
3. **Superficie Comercial Desacoplada (`/pricing`, `/signup`, `/checkout` + `landing-site/`):**
   - Marketing público y onboarding *self-service* completamente desacoplados del sidebar operativo.
   - Gestiona comparativa de planes, registro de Trial de 14 días con evidencia criptográfica de aceptación legal (*Clickwrap* SHA-256) y activación de suscripción.

---

## 1.5 Planos de Base de Datos Incluidos (`database/`)

Los scripts SQL están ordenados para ejecutarse secuencialmente en PostgreSQL 16+ con la extensión `pgvector`:

1. `database/aws_aurora_multitenant_schema.sql` — Esquema base multi-tenant, tablas operativas (`cat_clientes`, `seguridad_usuarios`, `cat_plantas`, `cat_areas`, `db_activos`, `db_auditorias`, `db_tickets`) y políticas `FORCE RLS`.
2. `database/migrations/001_pgvector_hybrid_ai_predictive.sql` — Extensión `pgvector` (`halfvec(768)`), búsqueda híbrida léxica + vectorial y cálculo SQL de deriva $\log_{10}$.
3. `database/migrations/002_b2b_rag_prescriptive_telemetry.sql` — RAG jerárquico, tabla `saas_analytics.telemetria_global_anonimizada`, deduplicación semanal por HMAC ciego y vista $k$-anónima (`v_superadmin_mapa_dolor_global`).
4. `database/migrations/003_control_plane_sso_byos_agentic.sql` — Control Plane, mapeo de grupos SSO, almacenamiento BYOS, caché semántico y captura de leads B2B.
5. `database/migrations/004_saas_commercial_billing_clickwrap.sql` — Planes comerciales multi-moneda, estado de suscripción (`TRIAL`, `ACTIVO`, `PAST_DUE`, `SUSPENDIDO`), candado *read-only* y registro inmutable de *Clickwrap* legal.
