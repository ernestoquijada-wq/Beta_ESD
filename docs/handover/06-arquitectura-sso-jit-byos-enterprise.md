# 6. Arquitectura Enterprise de Identidad (SSO), JIT Provisioning, Break-Glass, BYOS y Aislamiento Dedicado

> **Documento vivo de arquitectura de seguridad (`v3.2.0` — Migración `008` activa):** Este documento describe de forma operativa y técnica cómo opera la seguridad corporativa y el blindaje normativo de **ESD Control SaaS** sobre nuestra base actual ([IdentityBrokerService.ts](../../frontend-react/src/core/security/IdentityBrokerService.ts), [AuthService.ts](../../src/auth/AuthService.ts), [StorageBrokerService.ts](../../src/domain/services/StorageBrokerService.ts), [ComplianceInterlocksService.ts](../../src/domain/services/ComplianceInterlocksService.ts), [SsoFederationGovernancePanel.tsx](../../frontend-react/src/features/admin/SsoFederationGovernancePanel.tsx), [003_control_plane_sso_byos_agentic.sql](../../database/migrations/003_control_plane_sso_byos_agentic.sql) y [008_compliance_worm_byos_and_audit_immutability.sql](../../database/migrations/008_compliance_worm_byos_and_audit_immutability.sql)).
>
> **Regla de mantenimiento:** Cada vez que se modifique un claim JWT, una tabla en `saas_control.*`, una política `FORCE RLS`, un proveedor BYOS o la lógica de JIT/SCIM/Break-Glass, este documento debe actualizarse en el mismo cambio.

---

## 1. Flujo de Autenticación Corporativa (Microsoft Entra ID vs. Google Workspace)

### 1.1 Recorrido paso a paso (del clic al `Tenant Plane`)

```text
+-----------------------+     1. Ingresa correo / clic SSO     +----------------------------------+
|  Empleado en Planta   | -----------------------------------> |  Frontend SPA (React)            |
| (Navegador / Tablet)  |                                      |  IdentityBrokerService.ts        |
+-----------------------+                                      +----------------+-----------------+
                                                                                |
                       2. Home Realm Discovery (HRD)                            | consulta dominio_verificado
                          + PKCE (code_challenge S256)                          v
                          + state (anti-CSRF) + nonce          +----------------------------------+
                                                               |  API Gateway + Identity Broker   |
                                                               |  (Cognito / Auth0 / WorkOS)      |
                                                               |  Lee saas_control.sso_connections|
                                                               +----------------+-----------------+
                                                                                |
                                    3. Redirige al IdP Corporativo              |
                         +------------------------------------------------------+
                         |                                                      |
                         v                                                      v
        +----------------------------------+                  +----------------------------------+
        |     Microsoft Entra ID (OIDC)    |                  |    Google Workspace (OIDC)       |
        |  - Login corporativo + MFA       |                  |  - Login corporativo + MFA       |
        |  - Valida Enterprise App Assign  |                  |  - Emite claim `hd` (dominio)    |
        |  - Emite `tid`, `oid`, `groups`  |                  |  - Valida OU / Google Groups     |
        +----------------+-----------------+                  +----------------+-----------------+
                         |                                                      |
                         +--------------------------+---------------------------+
                                                    | 4. Authorization Code (callback /auth/callback)
                                                    v
                               +--------------------------------------------+
                               |  Backend / Pre-Token Hook (Zero-Trust)     |
                               |  1) Intercambia code + code_verifier PKCE  |
                               |  2) Verifica firma JWKS, `iss`, `aud`, exp |
                               |  3) Valida Organización (tid / hd / dominio)|
                               |  4) Resuelve JIT + sso_group_mappings      |
                               |  5) Verifica tokens_revoked_before (SCIM)  |
                               |  6) Emite JWT interno con Custom Claims:   |
                               |     - custom:plane = 'TENANT'              |
                               |     - custom:tenant_id = 'TNT-ACME-01'     |
                               |     - custom:rol_asignado = 'SUPERVISOR'   |
                               |     - custom:id_planta = 'PLT-GDL-01'      |
                               |     - custom:allowed_sites = ['PLT-GDL-01']|
                               +--------------------+-----------------------+
                                                    | 5. JWT firmado -> React SPA
                                                    v
+---------------------------------------------------------------------------------------------------+
|  6. Ejecución en Tenant Plane (Fail-Closed en 3 capas simultáneas)                                |
|                                                                                                   |
|  [Capa UI]   IdentityBrokerService.hydrateFromSession() + AuthService.setSessionFromBackend()     |
|              -> Si falta `custom:tenant_id` o `id_planta`: BLOQUEO INMEDIATO (Fail-Closed)        |
|  [Capa API]  AwsPostgresRestAdapter envía `Authorization: Bearer <JWT>` + `X-Tenant-ID`           |
|              -> El API NUNCA confía en el header sin que coincida con el JWT verificado           |
|  [Capa DB]   Transacción PostgreSQL con rol sin privilegios `app_tenant_runtime`:                 |
|              SET LOCAL app.current_tenant_id = '<tenant_id>';                                     |
|              SET LOCAL app.current_site_scope = '<id_planta>';                                    |
|              -> Políticas `FORCE ROW LEVEL SECURITY` filtran filas en motor SQL                   |
+---------------------------------------------------------------------------------------------------+
```

### 1.2 Cómo garantizamos que SOLO entren usuarios autorizados de esa corporación

La protección contra cuentas personales (`@gmail.com`, `@outlook.com`, `@hotmail.com`) y contra cruces entre empresas (*cross-tenant access*) se aplica en **4 candados independientes en servidor** (nunca solo en frontend):

| Candado | Microsoft Entra ID (Azure AD) | Google Workspace | Qué bloquea |
|---|---|---|---|
| **1. Vínculo de Organización (`saas_control.sso_connections`)** | Cada `tenant_id` registra su `issuer_url` **single-tenant** (`https://login.microsoftonline.com/<AZURE_TENANT_UUID>/v2.0`). El backend rechaza el endpoint genérico `/common` o `/consumers` y exige coincidencia exacta del claim `tid` (Tenant GUID de Microsoft). | El backend exige presencia y coincidencia exacta del claim **`hd` (*Hosted Domain*)** contra `saas_control.sso_connections.dominio_verificado` (ej. `hd === 'electrotech-ems.com'`). Además exige `email_verified === true`. | Impide que una cuenta personal `@gmail.com` / `@outlook.com` o un empleado de otra empresa con Microsoft/Google entre a otro tenant. |
| **2. Asignación de Aplicación Empresarial** | En Entra ID se activa **"Assignment Required = Yes"** (*User assignment required*) en la *Enterprise Application*. Si el empleado no está asignado explícitamente (o vía grupo de seguridad), Microsoft ni siquiera emite token. | En Google Admin Console se restringe la app OAuth/SAML por **Unidad Organizativa (OU)** o **Grupo de Acceso**. | Impide que personal ajeno al programa ESD (ej. nómina, compras o contratistas externos) acceda a la app aunque pertenezca al mismo dominio. |
| **3. Restricción por Grupos + `enforce_sso_only`** | El Pre-Token Hook evalúa los `groups` (Object IDs) del token contra `sso_group_mappings` (protegida por `FORCE RLS` con `tenant_id`). | El Pre-Token Hook consulta los grupos de Google Workspace (vía Directory API / SAML Group Attribute) contra `sso_group_mappings`. | Asegura que el rol y la planta asignada provengan únicamente del directorio corporativo autorizado. |
| **4. Revocación Inmediata (`SCIM 2.0` + `tokens_revoked_before`)** | Al dar de baja o remover de grupo en Entra ID, el conector SCIM desactiva al usuario en `seguridad_usuarios` y actualiza `tokens_revoked_before = NOW()`. | Al suspender cuenta en Google Workspace, el webhook/SCIM actualiza `tokens_revoked_before = NOW()`. | Cualquier JWT emitido antes de la baja (`iat < tokens_revoked_before`) es rechazado de inmediato en el API Gateway sin esperar a que expire el token. |

> [!NOTE]
> **Nota técnica sobre estado actual vs. producción:** En el código local de desarrollo, `IdentityBrokerService.discoverHomeRealm()` utiliza una heurística ligera por dominio para pruebas en localhost. Al conectar el Identity Broker productivo (Cognito / Auth0 / WorkOS), el paso HRD consultará directamente `saas_control.sso_connections` por `dominio_verificado` y aplicará la validación estricta de `tid` / `hd` en el backend antes de emitir el JWT corporativo.

---

## 2. Alta Automática (JIT Provisioning), Mapeo de Grupos y Break-Glass

### 2.1 Qué ocurre cuando un empleado válido entra por primera vez (*Just-In-Time Provisioning*)

Cuando un usuario pasa todas las validaciones de organización en Microsoft Entra ID o Google Workspace, pero todavía no existe en `seguridad_usuarios`:

```text
  Usuario autenticado en IdP (tid / hd válidos)
                     │
                     ▼
   ¿Existe en `seguridad_usuarios` (mismo tenant_id)?
          ├── SÍ ──▶ Re-sincroniza rol/planta según grupos actuales (drift zero)
          │          y verifica `activo = TRUE` + `iat >= tokens_revoked_before`
          │
          └── NO (Primera vez — JIT Provisioning)
                     │
                     ▼
        ¿Pertenece a uno o más grupos mapeados en `sso_group_mappings`?
          ├── SÍ ──▶ Toma el mapeo con MENOR `precedence_order` (mayor prioridad)
          │          Crea usuario en `seguridad_usuarios` con `mapped_role` y `mapped_site_id`
          │
          └── NO (Sin grupo mapeado — Política Least Privilege)
                     │
                     ├── Modo Estricto Enterprise (recomendado plantas críticas):
                     │   RECHAZO FAIL-CLOSED ("Usuario autenticado pero sin grupo ESD asignado.
                     │   Solicita a tu CLIENT_ADMIN acceso a un grupo en AD/Google.")
                     │
                     └── Modo Onboarding Ágil (opcional por tenant):
                         Alta JIT con rol mínimo por defecto: `AUDITOR` en alcance restringido
                         a su planta por defecto (SIN acceso a Admin, Calidad, CAPA, DataHub ni
                         Control Plane; solo lectura operativa / ejecución de auditorías en su site).
```

#### Principio de Mínimo Privilegio (*Least Privilege*) — Rol mínimo por defecto
- **Nunca** se otorga por defecto `CLIENT_ADMIN`, `SUPERVISOR`, `TECNICO_CAPA` ni acceso `GLOBAL` a todas las plantas.
- Si el tenant habilita alta abierta por dominio, el rol mínimo por defecto es **`AUDITOR`** acotado a una planta específica (`id_planta` obligatorio; `AuthService.setSessionFromBackend()` rechaza cualquier sesión `TENANT` que omita `id_planta`!).
- Si el tenant exige **Zero-Trust Estricto**, se configura "Solo usuarios con grupo mapeado": un empleado sin grupo ESD en Active Directory/Google recibe un mensaje claro con el contacto de su `CLIENT_ADMIN` y **no se crea cuenta** hasta que TI lo agregue al grupo correspondiente.

### 2.2 Cómo funciona el Mapeo de Grupos (`sso_group_mappings` + UI de `CLIENT_ADMIN`)

Nuestra arquitectura ya incluye tanto la tabla `sso_group_mappings` (en migración `003`, con `FORCE ROW LEVEL SECURITY` por `tenant_id`) como el panel [SsoFederationGovernancePanel.tsx](../../frontend-react/src/features/admin/SsoFederationGovernancePanel.tsx) para que el `CLIENT_ADMIN` gestione sus vínculos sin intervención de nuestro equipo de soporte:

**Ejemplo práctico de configuración en una planta manufacturera (ej. ACME Electronics):**

| `external_group_id` (OID Entra ID / ID Google Group) | `external_group_label` | `mapped_role` | `mapped_site_id` | `precedence_order` | Resultado al iniciar sesión |
|---|---|---|---|---:|---|
| `a1b2c3d4-...-0001` | `SG-ESD-Corporate-Admins` | `CLIENT_ADMIN` | `GLOBAL` | `10` | Administra usuarios, turnos, webhooks y todas las plantas de su tenant. |
| `a1b2c3d4-...-0002` | `SG-ESD-GDL-Supervisors` | `SUPERVISOR` | `PLT-GDL-01` | `20` | Supervisa BI, Calidad, CAPA y activos **solo** de Planta Guadalajara. |
| `a1b2c3d4-...-0003` | `SG-ESD-MTY-Maint-CAPA` | `TECNICO_CAPA` | `PLT-MTY-02` | `30` | Opera Kiosco y cierra tickets CAPA **solo** en Planta Monterrey. |
| `a1b2c3d4-...-0004` | `SG-ESD-GDL-Floor-Auditors` | `AUDITOR` | `PLT-GDL-01` | `40` | Solo ejecuta auditorías en Kiosco y consulta alertas de Planta Guadalajara. |

**Reglas clave de resolución:**
1. **Precedencia determinística (`precedence_order` ascendente):** Si un ingeniero pertenece a `SG-ESD-GDL-Floor-Auditors` (`40`) y también a `SG-ESD-GDL-Supervisors` (`20`), gana `SUPERVISOR` (`20`), y sus `allowed_sites` acumulan los sitios autorizados.
2. **Prohibición de escalada al Control Plane:** La restricción SQL `CHECK (mapped_role IN ('CLIENT_ADMIN', 'SUPERVISOR', 'TECNICO_CAPA', 'AUDITOR'))` garantiza a nivel de motor de base de datos que **ningún mapeo SSO de cliente puede otorgar `SAAS_OWNER` ni acceso al `CONTROL` plane**.
3. **Resincronización en cada login:** Si TI quita a un empleado de `SG-ESD-Corporate-Admins` en Entra ID, en su siguiente inicio de sesión (o de inmediato vía SCIM 2.0) pierde automáticamente el rol `CLIENT_ADMIN`.

### 2.3 Contingencia ante caída de Microsoft / Google (*Break-Glass Admin Access*)

Si Entra ID o Google Workspace sufre una interrupción regional y `enforce_sso_only = TRUE` está activo, el cliente **no queda bloqueado** gracias a la tabla `saas_control.break_glass_accounts` y el registro criptográfico `saas_control.audit_trail_control_plane`:

1. **Pre-registro controlado:** Durante el onboarding del tenant, se registran máximo 1–2 correos de recuperación de emergencia (`recovery_email`, idealmente fuera del IdP caído o cuenta de bóveda TI) con un secreto **MFA TOTP hardware/app cifrado en KMS** (`totp_secret_kms_arn`).
2. **Ruta aislada de emergencia (`/auth/break-glass`):**
   - No aparece en el login cotidiano de operadores para evitar superficie de ataque.
   - Exige **correo de recuperación + contraseña de bóveda + código TOTP obligatorio + motivo de emergencia**.
   - Tiene rate-limit estricto y bloqueo automático (`bloqueado_hasta`) tras 3 intentos fallidos.
3. **Sesión acotada y auditable:**
   - Emite un JWT de vida corta (**máx. 60 minutos**, sin refresh silencioso) acotado al `tenant_id` del cliente.
   - Registra automáticamente `ultimo_uso_at` e inserta un evento inmutable categoría **`BREAK_GLASS_ACCESS`** en `saas_control.audit_trail_control_plane` con encadenamiento `prev_event_hash` → `event_hash`.
   - Dispara alerta inmediata (correo + Webhook/SIEM) al CISO / `CLIENT_ADMIN` del cliente y al Control Plane avisando que se activó el acceso de emergencia.

---

## 3. Seguridad de Datos para Corporativos: BYOS y Despliegue Dedicado

### 3.1 Modelo BYOS (*Bring Your Own Storage*)

Muchas corporaciones (automotriz, aeroespacial, EMS tier-1) permiten usar un SaaS para metadatos operativos, pero prohíben que **planos de planta CAD, SOPs internos y fotografías/videos de líneas de manufactura** residan en buckets de almacenamiento del proveedor SaaS.

Nuestro modelo **BYOS** (definido en `saas_control.tenant_storage_configs`) separa completamente **metadatos relacionales** de **archivos binarios**:

```text
  [Navegador / Kiosco del Auditor]
        │
        │ 1. Solicita subir foto/video/plano/SOP (envía nombre, MIME y hash SHA-256)
        ▼
  [API ESD Control SaaS] ── consulta `saas_control.tenant_storage_configs`
        │
        ├── Si storage_provider = 'MANAGED_S3_KMS':
        │     Genera URL prefirmada hacia bucket gestionado con clave KMS del cliente (CMK)
        │
        └── Si storage_provider = BYOS ('BYOS_AWS_S3' / 'BYOS_AZURE_BLOB' / 'BYOS_MS_SHAREPOINT' / 'BYOS_GOOGLE_DRIVE'):
              Asume IAM Role / Managed Identity / OAuth (almacenado en KMS `oauth_secret_arn`)
              con permisos mínimos (`s3:PutObject` / `s3:GetObject` SOLO sobre el prefijo acordado)
              y devuelve una URL prefirmada de corta duración (ej. 5 min) apuntando directo al storage del cliente
        │
        │ 2. Subida DIRECTA del binario (Zero-Transit o memoria efímera; nunca se guarda en disco del SaaS)
        ▼
  [Bucket S3 / Azure Blob / SharePoint / Drive PROPIEDAD DEL CLIENTE]
        │
        │ 3. El SaaS solo guarda en PostgreSQL:
        │    - puntero lógico (`storage_key` / URI)
        │    - `sha256_hash` para verificar integridad (`enforce_sha256_integrity = TRUE`)
        └──▶ Si el cliente revoca su IAM Role o llave KMS, los binarios quedan 100% bajo su control físico
             y el SaaS pierde acceso instantáneamente (Crypto-Shredding / Soberanía total).
```

> [!IMPORTANT]
> **Implementado en Migración `008` + `StorageBrokerService.ts`:** `saas_control.tenant_storage_configs` ya soporta oficialmente `MANAGED_S3_KMS`, `BYOS_GOOGLE_DRIVE`, `BYOS_MS_SHAREPOINT`, **`BYOS_AWS_S3`** (`external_role_arn` + `storage_bucket_uri`) y **`BYOS_AZURE_BLOB`**, junto con `regulatory_profile`, `worm_retention_days`, `enforce_worm_object_lock` y `require_step_up_mfa_on_capa`.

### 3.1.1 Blindaje Normativo WORM / ALCOA+ e Interlocks de Cumplimiento (Migración `008`)

Para cumplir con **ANSI/ESD S20.20**, **IEC 61340-5-1**, **IATF 16949** (Automotriz), **FDA 21 CFR Part 11 / ISO 13485** (Médica) y **AS9100D** (Aeroespacial), el sistema aplica cuatro controles técnicos obligatorios en base de datos y backend:

#### A) Matriz de Retención WORM Automática (`StorageBrokerService.ts` + `saas_control.default_worm_retention_days`)

| `regulatory_profile` | Industria / Norma | Retención mínima WORM | Cabeceras inyectadas en URL prefirmada | Step-Up MFA en CAPA/Enmiendas |
|---|---|---:|---|:---:|
| `GENERAL_MANUFACTURING` | Manufactura General (`ANSI/ESD S20.20` / `IEC 61340-5-1`) | **3 años** (`1,095` días) | S3 `x-amz-object-lock-mode: COMPLIANCE` / Azure `x-ms-immutability-policy-mode: Locked` | Opcional (configurable) |
| `AUTOMOTIVE_IATF16949` | Automotriz (`IATF 16949`) | **7 años** (`2,555` días) | S3 Object Lock `COMPLIANCE` / Azure Immutable `Locked` + `SHA-256` | Obligatorio en enmiendas |
| `MEDICAL_ISO13485_P11` | Dispositivos Médicos (`FDA 21 CFR Part 11` / `ISO 13485`) | **10 años** (`3,650` días) | S3 Object Lock `COMPLIANCE` / Azure Immutable `Locked` + `SHA-256` | **Obligatorio** (`<= 300s`) |
| `AEROSPACE_AS9100` | Aeroespacial y Defensa (`AS9100D`) | **15 años** (`5,475` días) | S3 Object Lock `COMPLIANCE` / Azure Immutable `Locked` + `SHA-256` | **Obligatorio** (`<= 300s`) |

#### B) Bóveda Inmutable ALCOA+ (`public.esd_compliance_records_vault`)
- Aislada con **`FORCE ROW LEVEL SECURITY`** por `tenant_id` e `id_planta`.
- **Encadenamiento criptográfico:** cada registro almacena `prev_record_hash` y `record_hash` (SHA-256 canónico) + `evidence_sha256` verificado bit a bit con `crypto.timingSafeEqual` antes de sellar.
- **Trigger `BEFORE UPDATE OR DELETE` (`enforce_esd_vault_worm_immutability`):** prohíbe eliminar o modificar cualquier campo probatorio de un registro cerrado. Solo permite **activar `legal_hold`** o **extender `worm_retain_until`** (nunca acortarlo ni revocar `legal_hold`).
- **Enmiendas sin borrado:** cualquier corrección genera un nuevo registro con `supersedes_record_id` apuntando al original y `amendment_reason` obligatorio (`>= 10` caracteres).

#### C) Interlocks Normativos en Backend (`ComplianceInterlocksService.ts` + `cloud-simulator-api/complianceInterlocks.mjs`)
1. **Bloqueo por calibración vencida (`CALIBRATION_EXPIRED`):** rechaza cualquier auditoría o verificación periódica ESD si `instrument_cal_valid_until <= NOW()` (y exige `instrument_id` + vigencia obligatoria bajo perfiles Médica y Aeroespacial).
2. **Sellado de tiempo confiable UTC en servidor:** ignora completamente la hora del navegador/kiosco y estampa `recorded_at_utc = NOW()` tanto en el servicio como en el trigger SQL `BEFORE INSERT` (`stamp_esd_vault_server_utc`), registrando alertas si el desfase de reloj del cliente supera 300 s.
3. **Step-Up MFA en cierres críticos (`STEP_UP_MFA_REQUIRED` / `STEP_UP_MFA_EXPIRED`):** cuando `require_step_up_mfa_on_capa = TRUE` o bajo perfiles `MEDICAL_ISO13485_P11` / `AEROSPACE_AS9100`, exige autenticación MFA fuerte (`TOTP`, `WEBAUTHN`, `ENTRA_MFA`, `GOOGLE_2SV`) verificada dentro de los últimos **300 segundos** para cerrar tickets CAPA o firmar enmiendas.

### 3.2 Instancia / Base de Datos Dedicada (Single-Tenant / VPC Privada) con el Mismo Código Base

Gracias a `saas_control.tenant_routing_profiles` y al patrón de adaptadores (`AwsPostgresRestAdapter.ts` + `HttpRestClient.ts`), **no necesitamos bifurcar el código ni mantener versiones distintas por cliente**. Existen dos niveles de aislamiento dedicado sobre exactamente el mismo repositorio:

#### Nivel A — Base de Datos Dedicada (`DEDICATED_RDS_CLUSTER` — Silo de Datos)
- El **frontend** y la **capa API stateless** siguen siendo compartidos (un solo despliegue CI/CD).
- En `saas_control.tenant_routing_profiles`, el cliente tiene:
  - `isolation_tier = 'DEDICATED_RDS_CLUSTER'`
  - `db_cluster_endpoint = 'aurora-client-x.cluster-xxx.us-east-1.rds.amazonaws.com'`
  - `kms_db_key_arn = 'arn:aws:kms:...:key/client-x-cmk'` (llave administrada por el cliente — BYOK)
- Un **Connection Pool Router** en la capa API lee el `tenant_id` del JWT verificado, consulta el `tenant_routing_profiles` (cacheado) y despacha la transacción directamente al clúster PostgreSQL exclusivo de ese cliente (manteniendo además `FORCE RLS` activo como defensa en profundidad).
- **Beneficio:** Cero vecinos ruidosos (*noisy neighbor*), backups/retención ISO independientes, cifrado en reposo con llave KMS del cliente y cumplimiento inmediato con auditorías de aislamiento físico de BD.

#### Nivel B — Despliegue Dedicado Completo (Single-Tenant VPC / Cuenta AWS o Azure del Cliente)
- Se despliega el **mismo artefacto compilado** (contenedores Docker / Terraform / Helm de `frontend-react/`, API Node.js y migraciones `database/migrations/001..007`) dentro de una **VPC privada dedicada** (con AWS PrivateLink / Azure Private Endpoint y acceso solo por VPN corporativa o ExpressRoute/Direct Connect).
- El código fuente es **100% idéntico**; únicamente cambian las variables de entorno (`DATABASE_URL`, `OIDC_ISSUER_URL`, `VITE_AWS_API_BASE_URL`, `AWS_S3_EVIDENCE_BUCKET`).
- **Telemetría Zero-PII opcional:** En clientes de Defensa/Aeroespacial/ITAR, se puede desactivar completamente el envío hacia el Control Plane global mediante configuración de despliegue (`ENABLE_GLOBAL_TELEMETRY=false`).

---

## 4. Tabla Comparativa de Modelos de Aislamiento para Clientes Enterprise

| Criterio | Modelo 1: **Multi-Tenant Estándar (`SHARED_AURORA_RLS`)** | Modelo 2: **Híbrido BYOS + DB Dedicada (`DEDICATED_RDS_CLUSTER`)** | Modelo 3: **Single-Tenant Dedicado (VPC Privada / Cuenta Cliente)** |
|---|---|---|---|
| **Código base** | 100% mismo código (`main`) | 100% mismo código (`main`) | 100% mismo código (`main`, desplegado vía IaC/Terraform) |
| **Aislamiento de Base de Datos** | Compartida con **PostgreSQL `FORCE RLS`** + `SET LOCAL app.current_tenant_id` y `app.current_site_scope` | **Clúster Aurora/RDS PostgreSQL exclusivo** + `FORCE RLS` en profundidad | **Clúster PostgreSQL exclusivo dentro de VPC privada** |
| **Aislamiento de Cómputo (API/UI)** | Compartido (stateless, validado por JWT en cada request) | Compartido (enrutado dinámicamente por `tenant_routing_profiles`) | **100% dedicado** (contenedores/Lambda y CDN privados) |
| **Custodia de Evidencias, Planos y SOPs** | `MANAGED_S3_KMS` (bucket cifrado con prefijo por tenant) | **BYOS** (S3 / Azure Blob / SharePoint / Drive del cliente + SHA-256) | **BYOS o S3/Blob dentro de la VPC del cliente** |
| **Cifrado con Llave Propia (BYOK / CMK)** | Opcional en bucket S3 | **Sí** (`kms_db_key_arn` + `kms_key_arn` en storage) | **Sí, control total de KMS / Key Vault** |
| **Conectividad Privada (VPN / PrivateLink)** | HTTPS público + TLS 1.3 + SSO obligatorio | HTTPS público o AWS PrivateLink al API | **100% privado** (PrivateLink / ExpressRoute / Firewall IP) |
| **Tiempo de Aprovisionamiento** | Inmediato (minutos, self-service) | 1–2 días (creación RDS + BYOS IAM Role + registro en `tenant_routing_profiles`) | 1–2 semanas (Terraform en VPC dedicada + revisión InfoSec) |
| **Costo de Infraestructura (COGS)** | Muy bajo (economía de escala SaaS) | Medio (1 clúster RDS extra por cliente Enterprise) | Alto (infraestructura completa dedicada; justificado en contratos Enterprise anuales) |
| **Perfil de Cliente Ideal** | Plantas PyME / Mid-Market y despliegues rápidos multi-sitio | Manufactura Electrónica Tier-1 / Automotriz (IATF 16949 / ISO 27001) | Defensa, Aeroespacial (ITAR/EAR), Gobierno o Corporativos con política *Zero-Shared-Infra* |

---

## 5. Checklist de Configuración para Onboarding Enterprise (Configuration Engineer)

1. **Identidad (SSO):**
   - Crear registro en `saas_control.sso_connections` con `dominio_verificado`, `idp_type`, `issuer_url` (single-tenant), `metadata_kms_secret_arn` y `enforce_sso_only = TRUE`.
   - Confirmar en Entra ID (*Assignment Required = Yes*) o Google Workspace (OU/Grupo permitido) qué grupos tienen acceso a la app.
   - Cargar los mapeos iniciales en `sso_group_mappings` (vía `SsoFederationGovernancePanel.tsx`), verificando `precedence_order` y `mapped_site_id`.
2. **Contingencia (Break-Glass):**
   - Registrar 1–2 cuentas en `saas_control.break_glass_accounts` con TOTP en KMS y validar que el evento `BREAK_GLASS_ACCESS` dispare alerta al SIEM del cliente.
3. **Custodia y Aislamiento (BYOS / DB):**
   - Configurar `saas_control.tenant_storage_configs` (`MANAGED_S3_KMS` o proveedor BYOS con `enforce_sha256_integrity = TRUE`).
   - Configurar `saas_control.tenant_routing_profiles` (`SHARED_AURORA_RLS` o `DEDICATED_RDS_CLUSTER`).
4. **Prueba de Aceptación Zero-Trust:**
   - Intentar login con correo personal (`@gmail.com` / `@outlook.com`) → **debe ser rechazado**.
   - Intentar login con empleado sin grupo mapeado → **debe aplicar política Least Privilege / rechazo configurado**.
   - Verificar que un `SUPERVISOR` de Planta A **no puede** consultar activos/auditorías de Planta B ni acceder a rutas `CONTROL`.
