# 2. Mapa Funcional del Sistema y Matriz de Roles (RBAC)

## 2.1 Mapa de Módulos Operativos y Comerciales

Cada módulo del sistema tiene una implementación funcional en la Beta GAS y su contraparte modular en React (`frontend-react/src/features/`):

| Módulo | Propósito Operativo | Backend GAS (Raíz) | Frontend React (`frontend-react/src/`) |
|---|---|---|---|
| **Centro de Control (Dashboard BI)** | KPIs de cumplimiento ANSI/ESD S20.20, Pareto 80/20 (por estación, planta, turno y tiempo de ciclo), Heatmap de fallas, alertas predictivas $\log_{10}$ y visor lateral de estación. | `6_Mod_Dashboard.js`<br>`View_Dashboard.html`<br>`Logic_Dashboard.html` | `features/dashboard/OperationalDashboardView.tsx`<br>`features/dashboard/hooks/biAnalyticsCore.ts`<br>`features/dashboard/components/*` |
| **Auditorías y Kiosco** | Ejecución ágil en piso de producción (escaneo QR / selección de activo), captura de mediciones científicas ($M \times 10^n$) y evaluación inmediata CUMPLE/FALLA con apertura automática de ticket CAPA. | `3_Mod_Operacion.js`<br>`View_Kiosco.html`<br>`Logic_Kiosco.html` | Integrado mediante `IKioskRepository` y rutas operativas del shell |
| **Gestión de Fallas CAPA** | Ciclo de vida de tickets correctivos (`ABIERTO` → `CERRADO`), sugerencias semánticas de Causa Raíz (RCA), carga de evidencias fotográficas y auditoría de verificación post-reparación idempotente. | `4_Mod_CAPA.js`<br>`View_CAPA.html`<br>`Logic_CAPA.html` | `features/capa/CapaTicketsView.tsx`<br>`features/capa/components/CapaRcaSuggestionsPanel.tsx` |
| **Inventario de Activos y Estructura** | Gestión jerárquica de Plantas, Áreas EPA y Estaciones ESD, asignación de protocolos y editor de coordenadas sobre planos espaciales 2D. | `1_Mod_Estructura.js`<br>`View_Estructura.html`<br>`Logic_Estructura.html` | `features/estructura/AssetsInventoryView.tsx` |
| **Motor de Calidad y Protocolos** | Catálogo EAV de preguntas técnicas (`CIENTIFICA`, `NUMERICA`, `PASA_FALLA`, `MULTIPLE`, `MATRIZ`), umbrales normativos y armado de formularios por tipo de activo. | `2_Mod_Calidad.js`<br>`View_Calidad.html`<br>`Logic_Calidad.html` | `features/calidad/QualityEngineView.tsx` |
| **DataHub ETL y Certificados** | Exportación de sábanas planas pivoteadas (Auditorías EAV, Inventario, Tickets CAPA, Bitácora ISO) y generación de certificados segmentados por estación (PDF/XLSX). | `5_Mod_Admin.js`<br>(`exportFlatReport`, `exportSegmentedStationReport`) | `core/context/EnterpriseProviders.tsx`<br>(perfiles ETL guardados por módulo) |
| **Copiloto IA en Cascada** | Asistente técnico para planta (RAG jerárquico + herramientas *sandboxed* de solo lectura) y motor ejecutivo B2B multi-LLM (Claude, OpenAI, DeepSeek, Vertex Gemini) en el Control Plane. | `8_Mod_IA.js` | `features/copilot/AgenticCopilotDrawer.tsx`<br>`src/domain/services/AgenticCopilotService.ts`<br>`src/core/ai/B2BIntelligenceGateway.ts` |
| **Administración, Branding y Suscripciones** | Gestión de usuarios RBAC por tenant, personalización de tema/tokens por cliente, feature flags, facturación/suscripción (`TRIAL`/`ACTIVO`/`PAST_DUE`) y paneles exclusivos de Control Plane. | `5_Mod_Admin.js`<br>`8_Mod_IA.js`<br>`View_Admin.html`<br>`Logic_Admin.html` | `features/admin/TenantBillingPanel.tsx`<br>`features/admin/FeatureFlagsManager.tsx`<br>`features/admin/SaaSGlobalPainDashboard.tsx`<br>`features/admin/CustomerSuccessRadarPanel.tsx`<br>`features/admin/SsoFederationGovernancePanel.tsx` |
| **Superficie Comercial (Onboarding)** | Planes multi-moneda (USD/MXN/EUR), registro Trial 14 días con *Clickwrap* legal SHA-256 y flujo de Checkout. | `Commercial_Onboarding.html`<br>`8_Mod_IA.js` | `features/commercial/CommercialOnboardingPortal.tsx`<br>`landing-site/` |

---

## 2.2 Matriz de Roles y Permisos (RBAC)

La autorización sigue el principio **Fail-Closed**: sin sesión o JWT válido, el sistema deniega acceso a todos los sitios y módulos. La fuente de verdad está definida en `1_Config.js` (`SYS_CONFIG.ROLES`) y `frontend-react/src/core/security/IdentityBrokerService.ts`.

| Capacidad / Módulo | `SAAS_OWNER` | `CLIENT_ADMIN` *(alias `ADMIN`)* | `SUPERVISOR` | `TECNICO_CAPA` | `AUDITOR` |
|---|:---:|:---:|:---:|:---:|:---:|
| **Plano de Ejecución** | `CONTROL` | `TENANT` | `TENANT` | `TENANT` | `TENANT` |
| **Alcance de Tenant** | Multi-Tenant Global | Solo su `tenant_id` | Solo su `tenant_id` | Solo su `tenant_id` | Solo su `tenant_id` |
| **Alcance de Plantas** | Todas (`*`) | Plantas de su tenant | Plantas asignadas | Plantas asignadas | Planta asignada |
| **Control Plane (Mapa Dolor Global, CS Radar, Catálogo B2B)** | Total | Denegado | Denegado | Denegado | Denegado |
| **Dashboard BI y Alertas Predictivas** | Total | Total | Lectura / Drill-down | Lectura | Lectura |
| **Kiosco de Auditorías ESD** | Total | Total | Total | Ejecución | Ejecución |
| **Gestión de Fallas CAPA (Ver / Resolver)** | Total | Total | Ver y Resolver | Ver y Resolver | Denegado |
| **Inventario de Activos y Planos 2D** | Total | Total | Lectura y Edición | Solo Lectura | Solo Lectura |
| **Motor de Calidad (Preguntas y Formularios)** | Total | Total | Lectura y Edición | Denegado | Denegado |
| **DataHub ETL y Reportes** | Total (incl. hojas sistema) | Total (solo datos operativos) | Exportación operativa | Generación de reportes | Denegado |
| **Copiloto IA (RAG Operativo)** | Total | Total | Total | Total | Total |
| **Administración de Usuarios y Branding** | Global (puede crear roles Control Plane) | Solo usuarios/branding de su propio tenant | Denegado | Denegado | Denegado |
| **Suscripción y Facturación (`billing`)** | Gestión global de suscripciones | Gestión de su propio tenant | Denegado | Denegado | Denegado |

> [!CAUTION]
> **Candados de Seguridad Activos:**
> - Un `CLIENT_ADMIN` **no puede** asignar roles del Control Plane (`SAAS_OWNER`, `SAAS_CS_ANALYST`, `SAAS_SUPPORT`) ni crear/editar usuarios en otro `tenant_id`.
> - Cuando una suscripción entra en estado `PAST_DUE`, `SUSPENDIDO` o `CANCELADO`, `assertSubscriptionWritable_()` activa el **modo solo lectura** en las operaciones de escritura del Tenant Plane.
> - En `exportFlatReport` (Dataset 5), las tablas sensibles del sistema (`Seguridad_Usuarios`, `Config_IA`, `DB_Audit_Trail`, `Cat_Clientes`, `DB_IA_LOGS`) están bloqueadas para cualquier rol fuera del Control Plane.
