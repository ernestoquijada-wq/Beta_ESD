# 1. Visión del Proyecto y Arquitectura Local & Cloud-Native (`v3.1.0`)

## 1.1 Qué problema industrial resuelve ESD Control SaaS

Las plantas de manufactura electrónica, automotriz y aeroespacial deben demostrar cumplimiento continuo con la norma **ANSI/ESD S20.20** (control de descargas electrostáticas en Áreas Protegidas contra ESD — *EPAs*). Tradicionalmente esto se gestiona con hojas de cálculo manuales sin trazabilidad, sin validación matemática de lecturas científicas y sin alertas tempranas antes de que una estación salga de norma.

**ESD Control SaaS** resuelve cuatro pilares críticos:

1. **Trazabilidad Normativa ANSI/ESD S20.20:** Captura de mediciones en notación científica ($M \times 10^n\;\Omega$), listas de verificación dinámicas (modelo EAV), captura multimedia en vivo en Kiosco (foto/video/archivo local/enlace nube con visor Lightbox), etiquetas industriales multi-simbología (**QR / Code 128 / Híbrido**), certificados digitales y bitácora inmutable (`DB_Audit_Trail`).
2. **Motor Predictivo Determinístico ($\log_{10}$):** Normaliza lecturas ESD ($10^4$ a $10^{11}\;\Omega$) a escala $\log_{10}$ y calcula regresiones lineales de pendiente diaria y *Time-To-Failure* (TTF) en [ZeroPiiPrivacyFunnel.ts](../../src/domain/services/ZeroPiiPrivacyFunnel.ts) **sin depender de LLMs** (determinístico, auditable y sin alucinaciones).
3. **Resolución CAPA, Webhooks e IA en Cascada:** Cierre de hallazgos con causa raíz (RCA), evidencia multimedia, verificación post-reparación, Webhooks salientes firmados (`HMAC-SHA256` con SSRF Guard) y un Copiloto IA con RAG jerárquico (*SOP del Cliente > Norma Global > CAPA Validado*) más herramientas *sandboxed* de solo lectura.
4. **Modelo Comercial B2B y Prescripción Zero-PII:** Detecta patrones agregados de falla entre clientes (protegidos por $k$-anonimato $\ge 3$ y HMAC-SHA256 ciego semanal) para activar recomendaciones prescriptivas de suministros o asesoría técnica sin exponer datos confidenciales.

---

## 1.2 Arquitectura Oficial en `main` (100% Local & Cloud-Native)

> [!IMPORTANT]
> A partir de **`v3.1.0`**, la rama `main` opera **100% en entorno Local & Cloud-Native** (**React 18 + TypeScript + REST API + PostgreSQL 16 / pgvector + FORCE RLS**). La edición histórica de Google Apps Script se conserva congelada intacta en la rama **`legacy/gas-edition`** y el tag **`v1.0-gas-beta`**.

| Capa | Entorno Local de Desarrollo (Incluido) | Infraestructura Cloud Productiva |
|---|---|---|
| **Backend REST** | Simulador REST local (`cloud-simulator-api/server.mjs` en `:4000`) + motor Webhooks `HMAC-SHA256` + motor Copiloto local. | API gestionada **Node.js / AWS Lambda + API Gateway** (o ECS/Fargate). |
| **Base de Datos** | Esquema base + **7 migraciones SQL** (`database/migrations/001..007`) listas para PostgreSQL 16+ con `pgvector` (`halfvec(768)`) y `FORCE RLS`. | Instancia gestionada (**AWS Aurora / RDS PostgreSQL 16+** o **Supabase**). |
| **Frontend Corporativo** | SPA modular en **React 18 + TypeScript + Tailwind** (`frontend-react/`, puerto `:5174`) + **Landing comercial** desacoplada (`landing-site/`, puerto `:5175`). | Hosting productivo CDN (**AWS CloudFront + S3** o **Vercel/Netlify**). |
| **Transporte Oficial** | Contratos (`IRepositories.ts`), **`AwsPostgresRestAdapter.ts`** y **`HttpRestClient.ts`** (`VITE_API_PROVIDER=AWS_POSTGRES_REST`) + servicios Core TS (`src/`). | Pipeline CI/CD (`ub-mode-gate.yml`) conectado a cuenta Cloud productiva. |
| **Identidad / SSO** | `IdentityBrokerService.ts` (HRD + PKCE + Fail-Closed RBAC) y Persona Switcher local para QA. | **Identity Broker OIDC/SAML real** (**AWS Cognito / Auth0 / WorkOS**) federado con Microsoft Entra ID y Google Workspace. |
| **Almacenamiento y Pagos** | Captura y vista previa local/en vivo de evidencias + flujo comercial SaaS (`CommercialOnboardingPortal.tsx`). | **AWS S3** (buckets privados + URLs prefirmadas / BYOS) e integración productiva con **Stripe** (multi-moneda USD/MXN/EUR). |

---

## 1.3 Diagrama de Arquitectura Cloud-Native

```mermaid
flowchart LR
    subgraph Clients["Superficies Frontend"]
        LP["Landing Site\n(landing-site/ :5175)"]
        SPA["React Enterprise SPA\n(frontend-react/ :5174)"]
    end

    subgraph Adapters["Transporte Oficial Único (Zero-any)"]
        REPO["IRepositories.ts\n+ RepositoryContainer.ts"]
        AWS["AwsPostgresRestAdapter\n+ HttpRestClient"]
    end

    subgraph LocalOrCloud["Backend REST & Datos (Local :4000 / AWS Cloud)"]
        APIGW["cloud-simulator-api (:4000)\n/ AWS API Gateway + Lambda"]
        IDP["Identity Broker OIDC\n(Cognito / Auth0 + Entra ID)"]
        PG["PostgreSQL 16+ (001..007)\npgvector + FORCE RLS"]
        WH["Webhook Engine\nHMAC-SHA256 + SSRF Guard"]
        S3["AWS S3 / BYOS + Stripe"]
    end

    LP -->|"/signup, /pricing"| SPA
    SPA --> REPO
    REPO --> AWS
    AWS -->|"REST JSON + Bearer JWT + X-Tenant-ID"| APIGW
    APIGW --> IDP
    APIGW --> PG
    APIGW --> WH
    APIGW --> S3
```

---

## 1.4 Los 3 Planos Arquitectónicos

1. **Control Plane (`plane: 'CONTROL'` — Exclusivo `SAAS_OWNER`):**
   - Operado por el dueño del SaaS (no visible para clientes).
   - Incluye: *Mapa de Dolor Global Zero-PII* (solo clústeres con $k$-anonimato $\ge 3$), *Customer Success Radar*, *Catálogo de Soluciones Prescriptivas B2B*, *Gobernanza SSO/Federación*, *Multi-LLM Gateway* (`src/core/ai/B2BIntelligenceGateway.ts`) y gestión global de suscripciones.
2. **Tenant Plane (`plane: 'TENANT'` — Operación Industrial por Cliente/Planta):**
   - Aislado por `tenant_id` (`id_cliente`) y alcance de planta (`id_planta` / `allowed_sites`).
   - En PostgreSQL, cada transacción ejecuta `SET LOCAL app.current_tenant_id = $1` bajo el rol sin privilegios `app_tenant_runtime` con `FORCE ROW LEVEL SECURITY`.
3. **Superficie Comercial Desacoplada (`/pricing`, `/signup`, `/checkout` + `landing-site/`):**
   - Marketing público y onboarding *self-service* desacoplados del sidebar operativo, con Trial de 14 días, evidencia criptográfica *Clickwrap* SHA-256 y checkout multi-moneda.

---

## 1.5 Planos de Base de Datos Incluidos (`database/`)

Los scripts SQL están ordenados para ejecutarse secuencialmente en PostgreSQL 16+ con `pgvector`:

1. `database/aws_aurora_multitenant_schema.sql` — Esquema base multi-tenant, tablas operativas y políticas `FORCE RLS`.
2. `database/migrations/001_pgvector_hybrid_ai_predictive.sql` — Extensión `pgvector` (`halfvec(768)`), búsqueda híbrida y deriva $\log_{10}$.
3. `database/migrations/002_b2b_rag_prescriptive_telemetry.sql` — RAG jerárquico, telemetría anonimizada, HMAC ciego semanal y vista $k$-anónima.
4. `database/migrations/003_control_plane_sso_byos_agentic.sql` — Control Plane, mapeo de grupos SSO, BYOS, caché semántico y leads B2B.
5. `database/migrations/004_saas_commercial_billing_clickwrap.sql` — Planes multi-moneda, estados de suscripción, candado *read-only* y *Clickwrap* legal.
6. `database/migrations/005_zones_icons_shifts_recurrence.sql` — Zonas CAD responsivas, iconografía ESD, turnos operativos por planta (timezone IANA), recurrencia configurable por turno/horario y notificaciones idempotentes.
7. `database/migrations/006_sequences_and_qr_templates.sql` — Consecutivo atómico `ESD-XXXX` por tenant y plantillas personalizadas de etiquetas multi-simbología (`QR` / `Code 128` / `Híbrido`).
8. `database/migrations/007_icons_and_webhooks.sql` — Ampliación de catálogo visual (`LUPA`, `STENCIL`), tabla `tenant_webhooks` y bitácora de entregas `tenant_webhook_deliveries` con RLS.
9. `database/migrations/008_compliance_worm_byos_and_audit_immutability.sql` — Extensión BYOS (`BYOS_AWS_S3`, `BYOS_AZURE_BLOB`), perfiles regulatorios (`GENERAL_MANUFACTURING`, `AUTOMOTIVE_IATF16949`, `MEDICAL_ISO13485_P11`, `AEROSPACE_AS9100`), bóveda inmutable ALCOA+ (`esd_compliance_records_vault`) con `FORCE RLS`, encadenamiento criptográfico y triggers WORM.
