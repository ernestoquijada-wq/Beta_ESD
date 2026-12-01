# 2. Mapa Funcional del Sistema y Matriz de Roles (RBAC)

## 2.1 Mapa de Módulos Operativos y Comerciales (`v3.1.0 Cloud-Native`)

Todos los módulos operan en la SPA modular de React (`frontend-react/src/features/`) conectados al backend REST (`cloud-simulator-api/server.mjs` en local / AWS API Gateway + PostgreSQL en producción) mediante `AwsPostgresRestAdapter.ts`:

| Módulo | Propósito Operativo | Implementación Frontend (`frontend-react/src/`) | Servicios / API (`src/` y `cloud-simulator-api/`) |
|---|---|---|---|
| **Centro de Control (Dashboard BI + Planos 2D/3D)** | KPIs ANSI/ESD S20.20, Pareto 80/20, Heatmap dinámico por turnos de planta, alertas predictivas $\log_{10}$, Plano CAD 2D con mouse UX (Zoom/Pan/Drag/Resize de zonas), vista 3D isométrica y Glosario visual interactivo. | `features/dashboard/OperationalDashboardView.tsx`<br>`features/dashboard/components/FloorplanCad2DTab.tsx`<br>`features/dashboard/components/DashboardBiTab.tsx`<br>`features/dashboard/hooks/biAnalyticsCore.ts` | `cloud-simulator-api/server.mjs`<br>`src/domain/services/ZeroPiiPrivacyFunnel.ts` |
| **Auditorías y Kiosco (Full-Width 40/60)** | Escaneo QR/Code 128 con Deep-Link directo, medición científica ($M \times 10^n$), evaluación en vivo, captura multimedia en vivo (**foto/video/archivo/nube + Lightbox**) y apertura automática de ticket CAPA ante falla. | `features/kiosco/KioskAuditView.tsx`<br>`features/kiosco/components/EvidenceCaptureField.tsx`<br>`features/kiosco/evidenceHelpers.ts` | `IKioskRepository` → `getAssetForKiosk`, `saveKioskAudit` |
| **Gestión de Fallas CAPA** | Ciclo de vida (`ABIERTO` → `CERRADO`), sugerencias semánticas RCA, evidencia fotográfica y verificación post-reparación idempotente. | `features/capa/CapaTicketsView.tsx`<br>`features/capa/components/CapaRcaSuggestionsPanel.tsx` | `ICapaRepository` → `getTicketsData`, `resolveTicket` |
| **Inventario de Activos y Etiquetas QR/Code 128** | Plantas, Áreas EPA y Estaciones ESD con **Visual Icon Picker Grid (10 categorías, incl. Lupa y Stencil)**, consecutivo atómico `ESD-XXXX`, 3 plantillas base + Editor Visual de etiquetas (**QR / Code 128 / Híbrido**) e impresión en lote PDF. | `features/estructura/AssetsInventoryView.tsx`<br>`features/estructura/components/LabelTemplateEditorModal.tsx`<br>`features/estructura/labelPrintEngine.ts` | `IAssetRepository` + `database/migrations/006_sequences_and_qr_templates.sql` |
| **Motor de Calidad, Recurrencia y Evidencia** | Banco EAV de preguntas, configuración de modos de captura multimedia (`QualityEvidenceConfig`), recurrencia configurable por turno (`POR_TURNO` / horario fijo `HH:mm`) y notificaciones idempotentes. | `features/calidad/QualityEngineView.tsx`<br>`features/calidad/recurrenceHelpers.ts` | `IQualityRepository` + `database/migrations/005_zones_icons_shifts_recurrence.sql` |
| **DataHub ETL, BI Builder y Webhooks Salientes** | Exportación `CSV`/`XLSX`/`PDF`, constructor visual de reportes/widgets operativos y **Webhooks salientes (`HMAC-SHA256` + SSRF Guard)** para eventos `audit.*`, `capa.*` y `predictive.alert` con prueba en vivo y log de entregas. | `features/datahub/DataHubView.tsx` | `cloud-simulator-api/webhookEngine.mjs` + `database/migrations/007_icons_and_webhooks.sql` |
| **Copiloto IA en Cascada** | Asistente técnico de planta (RAG jerárquico + herramientas *sandboxed* de solo lectura) y motor ejecutivo B2B multi-LLM (Claude, OpenAI, DeepSeek, Vertex Gemini) en el Control Plane. | `features/copilot/AgenticCopilotDrawer.tsx` | `cloud-simulator-api/copilotEngine.mjs`<br>`src/domain/services/AgenticCopilotService.ts`<br>`src/core/ai/B2BIntelligenceGateway.ts` |
| **Administración, Turnos, Branding y Control Plane** | Usuarios RBAC, configuración de turnos con timezone IANA, branding dinámico por tenant, suscripciones (`TRIAL`/`ACTIVO`/`PAST_DUE`) y paneles exclusivos de Control Plane. | `features/admin/AdminGovernanceView.tsx`<br>`features/admin/TenantBillingPanel.tsx`<br>`features/admin/SaaSGlobalPainDashboard.tsx`<br>`features/admin/CustomerSuccessRadarPanel.tsx` | `IAdminRepository` + `IBillingRepository` |
| **Superficie Comercial (Onboarding)** | Planes multi-moneda (USD/MXN/EUR), registro Trial 14 días con *Clickwrap* legal SHA-256 y flujo de Checkout. | `features/commercial/CommercialOnboardingPortal.tsx`<br>`landing-site/` | `IBillingRepository` |

---

## 2.2 Matriz de Roles y Permisos (RBAC)

La autorización sigue el principio **Fail-Closed**: sin sesión o JWT válido, el sistema deniega acceso a todos los sitios y módulos. La fuente de verdad está definida en `src/auth/AuthService.ts`, `frontend-react/src/core/security/IdentityBrokerService.ts` y las políticas `FORCE RLS` de PostgreSQL.

| Capacidad / Módulo | `SAAS_OWNER` | `CLIENT_ADMIN` *(alias `ADMIN`)* | `SUPERVISOR` | `TECNICO_CAPA` | `AUDITOR` |
|---|:---:|:---:|:---:|:---:|:---:|
| **Plano de Ejecución** | `CONTROL` | `TENANT` | `TENANT` | `TENANT` | `TENANT` |
| **Alcance de Tenant** | Multi-Tenant Global | Solo su `tenant_id` | Solo su `tenant_id` | Solo su `tenant_id` | Solo su `tenant_id` |
| **Alcance de Plantas** | Todas (`*`) | Plantas de su tenant | Plantas asignadas | Plantas asignadas | Planta asignada |
| **Control Plane (Mapa Dolor Global, CS Radar, Catálogo B2B)** | Total | Denegado | Denegado | Denegado | Denegado |
| **Dashboard BI, Planos 2D/3D y Alertas Predictivas** | Total | Total | Lectura / Drill-down | Lectura | Lectura |
| **Kiosco de Auditorías ESD (incl. Evidencia Multimedia)** | Total | Total | Total | Ejecución | Ejecución |
| **Gestión de Fallas CAPA (Ver / Resolver)** | Total | Total | Ver y Resolver | Ver y Resolver | Denegado |
| **Inventario de Activos, Planos 2D y Etiquetas QR/Code 128** | Total | Total | Lectura y Edición | Solo Lectura | Solo Lectura |
| **Motor de Calidad (Preguntas, Recurrencia y Formularios)** | Total | Total | Lectura y Edición | Denegado | Denegado |
| **DataHub ETL, BI Builder y Webhooks Salientes** | Total | Total (solo su tenant) | Exportación operativa | Generación de reportes | Denegado |
| **Copiloto IA (RAG Operativo)** | Total | Total | Total | Total | Total |
| **Administración de Usuarios, Turnos y Branding** | Global (incl. roles Control Plane) | Solo su propio tenant | Denegado | Denegado | Denegado |
| **Suscripción y Facturación (`billing`)** | Gestión global de suscripciones | Gestión de su propio tenant | Denegado | Denegado | Denegado |

> [!CAUTION]
> **Candados de Seguridad Activos:**
> - Un `CLIENT_ADMIN` **no puede** asignar roles del Control Plane (`SAAS_OWNER`, `SAAS_CS_ANALYST`, `SAAS_SUPPORT`) ni operar sobre otro `tenant_id`.
> - Cuando una suscripción entra en estado `PAST_DUE`, `SUSPENDIDO` o `CANCELADO`, se activa el **modo solo lectura** en las operaciones de escritura del Tenant Plane.
> - Todos los Webhooks salientes exigen `HTTPS`, bloquean destinos privados (`localhost`, `127.0.0.1`, `169.254.169.254`, `10.x`, `192.168.x`) y nunca devuelven secretos en texto plano (`auth_secret_masked`).
