# Glosario Oficial del Dominio — ESD Control SaaS

> **Propósito:** Establecer un lenguaje ubicuo (*Ubiquitous Language*) entre Producto, Ingeniería, Operación Industrial (`ANSI/ESD S20.20`) y Modelo Comercial B2B.  
> **Fuente única de verdad en código:** [`src/domain/contracts/sharedDomain.ts`](../src/domain/contracts/sharedDomain.ts) (re-exportado por [`frontend-react/src/core/types/domain.ts`](../frontend-react/src/core/types/domain.ts)) y los planos SQL en [`database/`](../database/).

---

## 1. Jerarquía Multi-Tenant y Planos Arquitectónicos

| Término Oficial | Definición Operativa y de Negocio | Representación en Código / SQL | Invariantes Críticas |
| :--- | :--- | :--- | :--- |
| **Organización** | Entidad jurídica/corporativa contratante (cliente B2B) que agrupa uno o más tenants, contratos legales (*Clickwrap* / DPA) y facturación consolidada. | `org_id` (`CorporateJwtClaims['custom:org_id']`, `TenantEntitlements.org_id`, `saas_control.organizaciones`) | Una Organización puede poseer múltiples Tenants o Sites, pero nunca comparte datos operativos con otra Organización. |
| **Tenant** | Frontera lógica y criptográfica de aislamiento de datos de un entorno cliente. Toda lectura y escritura operativa se acota obligatoriamente a un `tenant_id`. | `tenant_id` / `id_cliente` (`CorporateUserSession.tenant_id`, `SET LOCAL app.current_tenant_id`, políticas `FORCE RLS`) | **Zero Cross-Tenant Leakage:** ninguna consulta SQL o RPC puede omitir ni confiar en un `tenant_id` enviado libremente por el navegador; se deriva exclusivamente del JWT/sesión firmada. |
| **Site (Planta)** | Instalación física de manufactura, ensamble o laboratorio perteneciente a un Tenant (ej. `PLT-MTY-01`). Es el alcance operativo de los roles de planta y del mapeo de grupos SSO. | `id_planta` / `site_id` (`WorkspacePlantCatalogItem`, `CorporateJwtClaims['custom:id_planta']`, `SsoGroupMapping.mapped_site_id`) | En el `Tenant Plane`, `id_planta` es **obligatorio** (*fail-closed* en `AuthService`). Solo el `Control Plane` o perfiles explícitamente multi-planta pueden operar con alcance `GLOBAL`. |
| **EPA (Área Protegida ESD)** | *Electrostatic Protected Area*: zona física delimitada dentro de un **Site (Planta)** donde se manipulan dispositivos sensibles a descargas electrostáticas (`ESDS`) bajo controles normativos `ANSI/ESD S20.20` (pisos, tapetes, ionizadores, estaciones de tierra). | `id_area` (`WorkspaceAreaCatalogItem`, `DashboardStationDto.id_area`, `DB_Areas`, `FloorplanConfigPayload.zones`) | Toda estación o activo ESD (`id_activo`) pertenece a una única EPA dentro de un Site, permitiendo mapas de calor por zona/turno y alertas prescriptivas focalizadas. |
| **Control Plane** | Plano de gobierno exclusivo del propietario del SaaS (`SAAS_OWNER`, `SAAS_CS_ANALYST`, `SAAS_SUPPORT`) para suscripciones, entitlements, radar de salud (*Customer Success*), catálogo de soluciones B2B, gestión de leads y telemetría global agregada. | `PlaneScope = 'CONTROL'`, `ControlPlaneRole`, `ISuperAdminAnalyticsRepository`, esquema `saas_control` y `saas_analytics` | Bloqueado por guardián *fail-closed* (`AuthService.canAccessModule(..., 'CONTROL')`). Nunca expone PII de planta a modelos externos. |
| **Tenant Plane** | Plano operativo aislado donde los ingenieros, supervisores, auditores y técnicos de cada cliente ejecutan auditorías en kiosco, gestionan activos EPA, cierran tickets CAPA y consultan el Copiloto IA con sus propios SOPs. | `PlaneScope = 'TENANT'`, `TenantPlaneRole`, `EnterpriseRepositories`, rol SQL `app_tenant_runtime` con `FORCE RLS` | Sin privilegios sobre `saas_analytics` ni `BYPASSRLS`. Todas las herramientas del Copiloto Agéntico corren en transacciones `READ ONLY` acotadas a `tenant_id` + `id_planta`. |

---

## 2. Dominio Normativo `ANSI/ESD S20.20`, Analítica Predictiva y Calidad

| Término Oficial | Definición Operativa y de Negocio | Representación en Código / SQL | Invariantes Críticas |
| :--- | :--- | :--- | :--- |
| **TTF (Time-To-Failure / Deriva log10)** | Tiempo estimado en días (`dias_estimados_ttf`) antes de que un activo ESD cruce su límite normativo (`umbral_min_log10` o `umbral_max_log10`), calculado de forma determinista mediante regresión lineal sobre mediciones de resistencia normalizadas a escala logarítmica $\log_{10}(\Omega)$ (rango típico $10^4$ a $10^{11}\ \Omega$). | `computeLog10DriftSummary()` en [`ZeroPiiPrivacyFunnel.ts`](../src/domain/services/ZeroPiiPrivacyFunnel.ts), `PredictiveAssetRisk`, `PredictiveRiskLevel` (`ESTABLE`, `OBSERVACION`, `ALTO_PREVENTIVO`, `CRITICO_INMINENTE`) | Cálculo **100% determinista sin LLMs**; si `umbral_min_log10 > umbral_max_log10`, lanza `RangeError` inmediatamente. |
| **CAPA** | *Corrective and Preventive Action*: flujo formal de contención, corrección y prevención disparado cuando una inspección o auditoría ESD resulta en `FALLA` fuera de especificación normativa. | `CapaTicketDto`, `ICapaRepository`, `CapaTicketsView`, `DB_Tickets` (`ABIERTO` → `EN_PROCESO` → `CERRADO`) | Un ticket CAPA `CERRADO` exige causa raíz, acción correctiva y validación/evidencia; solo los CAPA validados alimentan el RAG de nivel 3 (`VALIDATED_CAPA`). |
| **RCA** | *Root Cause Analysis* (Análisis de Causa Raíz): diagnóstico técnico estructurado que identifica el origen físico o procedimental de una no conformidad ESD (ej. pérdida de continuidad a tierra, suciedad en tapete disipativo, emisor de ionizador degradado) para evitar reincidencia. | `CapaRcaSuggestionRequest`, `CapaRcaSuggestion`, `IAiIntelligenceRepository.suggestCapaRootCause()` | El Copiloto sugiere causas raíz históricas del propio tenant usando búsqueda híbrida (`pgvector halfvec(768)` + similitud coseno) priorizando historial validado. |

---

## 3. Privacidad, Inteligencia B2B y Cumplimiento de Datos

| Término Oficial | Definición Operativa y de Negocio | Representación en Código / SQL | Invariantes Críticas |
| :--- | :--- | :--- | :--- |
| **Zero-PII** | Arquitectura de saneamiento unidireccional que elimina cualquier dato personal o identificador propietario del cliente (correos, teléfonos, IPs, URLs, folios `TNT-*`/`PLT-*`/`ESD-*`/`TKT-*`, nombres de plantas/líneas y claves prohibidas) **antes** de consolidar telemetría global o despachar payloads a proveedores LLM del Control Plane. | `scrubTechnicalTextPii()`, `buildZeroPiiTelemetryEnvelope()` en [`ZeroPiiPrivacyFunnel.ts`](../src/domain/services/ZeroPiiPrivacyFunnel.ts) y `assertZeroPiiContract()` en [`B2BIntelligenceGateway.ts`](../src/core/ai/B2BIntelligenceGateway.ts) | Ningún payload sale hacia LLMs B2B sin `zeroPiiVerified: true` y validación recursiva de claves/valores; toda violación bloquea la ejecución (*fail-closed*). |
| **k-anonimato** | Garantía estadística de privacidad aplicada a la telemetría global del Control Plane (`GlobalPainTelemetryCluster`): un patrón o clúster de fallas solo puede hacerse visible en el mapa de calor global cuando agrupa al menos $k$ tenants distintos (por defecto $k = 3$), impidiendo inferir la identidad de una planta individual. | `DEFAULT_K_ANONYMITY = 3` en [`ZeroPiiPrivacyFunnel.ts`](../src/domain/services/ZeroPiiPrivacyFunnel.ts), `conteo_clientes_unicos >= 3` en `GlobalPainTelemetryCluster` y `blind_tenant_hmac` (HMAC con clave secreta) en [`PostgresAiPipelineService.ts`](../src/domain/services/PostgresAiPipelineService.ts) | El conteo de clientes únicos utiliza HMAC con secreto rotativo (`blind_tenant_hmac`) para deduplicar sin almacenar `tenant_id` en claro dentro de `saas_analytics`. |

---

## 4. Convenciones de Nomenclatura de Código y Contratos

1. **Una sola definición por concepto (*Laziness Protocol*):** todo tipo compartido entre backend/dominio (`src/`) y frontend (`frontend-react/src/`) se declara exclusivamente en [`src/domain/contracts/sharedDomain.ts`](../src/domain/contracts/sharedDomain.ts).
2. **Cero `any` en fronteras (*Type System Discipline*):** los puertos de transporte (`ITransportClient`, `ITransportAdapter`), repositorios (`IRepositories.ts`) y adaptadores (`GasBridgeAdapter`, `AwsPostgresRestAdapter`) usan tipos de dominio explícitos o `unknown` con *type guards*.
3. **Certificados autoritativos (*Boundary Discipline*):** la emisión de certificados `ANSI/ESD S20.20` recibe exclusivamente `id_activo` (`CertificateRequestPayload`) y calcula el dictamen y el historial desde las tablas autoritativas en servidor.
