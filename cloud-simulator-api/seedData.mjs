import crypto from 'node:crypto';

export const ROLES = {
  SAAS_OWNER: {
    rol: 'SAAS_OWNER',
    plane: 'CONTROL',
    modulos: ['control_plane', 'dashboard', 'kiosco', 'estructura', 'calidad', 'sops', 'capa', 'datahub', 'admin', 'billing', 'soporte', 'copiloto_ia'],
    permisos: ['*', 'control_plane:*']
  },
  SAAS_CORPORATE_DIRECTOR: {
    rol: 'SAAS_CORPORATE_DIRECTOR',
    plane: 'CONTROL',
    modulos: ['control_plane'],
    permisos: ['control_plane:corporate_finance_demand', 'control_plane:ux_friction_analytics']
  },
  SAAS_SALES_B2B: {
    rol: 'SAAS_SALES_B2B',
    plane: 'CONTROL',
    modulos: ['control_plane'],
    permisos: ['control_plane:radar_b2b']
  },
  SAAS_MARKETING_GROWTH: {
    rol: 'SAAS_MARKETING_GROWTH',
    plane: 'CONTROL',
    modulos: ['control_plane'],
    permisos: ['control_plane:cms_studio', 'control_plane:pricing_plans']
  },
  SAAS_MARKETING: {
    rol: 'SAAS_MARKETING_GROWTH',
    plane: 'CONTROL',
    modulos: ['control_plane'],
    permisos: ['control_plane:cms_studio', 'control_plane:pricing_plans']
  },
  SAAS_SUPPORT_L1: {
    rol: 'SAAS_SUPPORT_L1',
    plane: 'CONTROL',
    modulos: ['control_plane'],
    permisos: ['control_plane:helpdesk_regional', 'control_plane:jit_diag_read']
  },
  SAAS_SUPPORT_L2: {
    rol: 'SAAS_SUPPORT_L2',
    plane: 'CONTROL',
    modulos: ['control_plane'],
    permisos: ['control_plane:helpdesk_regional', 'control_plane:jit_diag_read', 'control_plane:jit_config_assist']
  },
  SAAS_OPS: {
    rol: 'SAAS_SUPPORT_L2',
    plane: 'CONTROL',
    modulos: ['control_plane'],
    permisos: ['control_plane:helpdesk_regional', 'control_plane:jit_diag_read', 'control_plane:jit_config_assist']
  },
  SAAS_PRODUCT_ANALYST: {
    rol: 'SAAS_PRODUCT_ANALYST',
    plane: 'CONTROL',
    modulos: ['control_plane'],
    permisos: ['control_plane:ux_friction_analytics']
  },
  SAAS_SUPPORT: {
    rol: 'SAAS_SUPPORT_L1',
    plane: 'CONTROL',
    modulos: ['control_plane'],
    permisos: ['control_plane:helpdesk_regional', 'control_plane:jit_diag_read']
  },
  SAAS_CS_ANALYST: {
    rol: 'SAAS_PRODUCT_ANALYST',
    plane: 'CONTROL',
    modulos: ['control_plane'],
    permisos: ['control_plane:ux_friction_analytics']
  },
  CLIENT_ADMIN: {
    rol: 'CLIENT_ADMIN',
    plane: 'TENANT',
    modulos: ['dashboard', 'kiosco', 'estructura', 'calidad', 'sops', 'capa', 'datahub', 'admin', 'billing', 'soporte', 'copiloto_ia'],
    permisos: ['tenant:*']
  },
  ADMIN: {
    rol: 'ADMIN',
    plane: 'TENANT',
    modulos: ['dashboard', 'kiosco', 'estructura', 'calidad', 'sops', 'capa', 'datahub', 'admin', 'billing', 'soporte', 'copiloto_ia'],
    permisos: ['tenant:*']
  },
  SUPERVISOR: {
    rol: 'SUPERVISOR',
    plane: 'TENANT',
    modulos: ['dashboard', 'kiosco', 'estructura', 'calidad', 'sops', 'capa', 'datahub', 'soporte', 'copiloto_ia'],
    permisos: ['assets:view', 'assets:write', 'quality:view', 'quality:write', 'sops:write', 'capa:view', 'capa:resolve', 'reports:generate', 'map:edit']
  },
  TECNICO_CAPA: {
    rol: 'TECNICO_CAPA',
    plane: 'TENANT',
    modulos: ['dashboard', 'kiosco', 'sops', 'capa', 'soporte', 'copiloto_ia'],
    permisos: ['assets:view', 'sops:view', 'capa:view', 'capa:resolve', 'reports:generate']
  },
  AUDITOR: {
    rol: 'AUDITOR',
    plane: 'TENANT',
    modulos: ['dashboard', 'kiosco', 'sops', 'soporte', 'copiloto_ia'],
    permisos: ['assets:view', 'sops:view', 'kiosk:execute']
  },
  ADMIN_SSO_TI: {
    rol: 'ADMIN_SSO_TI',
    plane: 'TENANT',
    modulos: ['dashboard', 'admin', 'soporte', 'copiloto_ia'],
    permisos: ['config:sso', 'config:google_workspace', 'config:flags', 'config:usuarios', 'audit:view', 'revisions:view']
  },
  ADMIN_REPORTES: {
    rol: 'ADMIN_REPORTES',
    plane: 'TENANT',
    modulos: ['dashboard', 'datahub', 'admin', 'soporte', 'copiloto_ia'],
    permisos: ['config:reportes', 'config:branding', 'reports:generate', 'datahub:manage', 'revisions:view', 'revisions:export']
  },
  ADMIN_CALIDAD: {
    rol: 'ADMIN_CALIDAD',
    plane: 'TENANT',
    modulos: ['dashboard', 'kiosco', 'calidad', 'sops', 'capa', 'admin', 'soporte', 'copiloto_ia'],
    permisos: ['config:calidad', 'config:instrumentos', 'quality:view', 'quality:write', 'sops:write', 'capa:view', 'capa:resolve', 'revisions:view', 'revisions:export']
  },
  ADMIN_PLANTA: {
    rol: 'ADMIN_PLANTA',
    plane: 'TENANT',
    modulos: ['dashboard', 'kiosco', 'estructura', 'capa', 'admin', 'soporte', 'copiloto_ia'],
    permisos: ['config:jerarquia', 'config:turnos', 'config:etiquetas', 'assets:view', 'assets:write', 'map:edit', 'revisions:view']
  },
  AUDITOR_EXTERNO: {
    rol: 'AUDITOR_EXTERNO',
    plane: 'TENANT',
    modulos: ['dashboard', 'estructura', 'calidad', 'sops', 'capa', 'datahub', 'admin', 'soporte'],
    permisos: ['assets:view', 'quality:view', 'capa:view', 'sops:view', 'audit:view', 'revisions:view', 'revisions:export']
  }
};

export const COMMERCIAL_PLANS = [
  {
    plan_codigo: 'STARTER_EPA',
    nombre_comercial: 'Starter EPA',
    descripcion: 'Control operativo ANSI/ESD S20.20 para 1 planta con Kiosco, CAPA e Inventario.',
    trial_days: 14,
    prices_monthly: { USD: 149, MXN: 2950, EUR: 139 },
    annual_discount_pct: 20,
    max_sites: 1,
    max_users: 25,
    ai_monthly_quota: 1000,
    modules_entitled: {
      dashboard: true, kiosco: true, estructura: true, calidad: true,
      capa: true, datahub: false, copiloto_ia: true, predictive_log10: false, cad_2d: false
    }
  },
  {
    plan_codigo: 'PRO_MULTI_SITE',
    nombre_comercial: 'Pro Multi-Site',
    descripcion: 'Gobernanza multi-planta, DataHub ETL, Mapa CAD 2D y alertas predictivas log10.',
    trial_days: 14,
    prices_monthly: { USD: 399, MXN: 7890, EUR: 369 },
    annual_discount_pct: 20,
    max_sites: 5,
    max_users: 150,
    ai_monthly_quota: 5000,
    recommended: true,
    modules_entitled: {
      dashboard: true, kiosco: true, estructura: true, calidad: true,
      capa: true, datahub: true, copiloto_ia: true, predictive_log10: true, cad_2d: true
    }
  },
  {
    plan_codigo: 'ENTERPRISE_AI',
    nombre_comercial: 'Enterprise AI',
    descripcion: 'SSO SAML/OIDC, BYOS, Copiloto Agéntico RAG v2 y plantas ilimitadas bajo SLA.',
    trial_days: 14,
    prices_monthly: { USD: 899, MXN: 17750, EUR: 829 },
    annual_discount_pct: 20,
    max_sites: 50,
    max_users: 1000,
    ai_monthly_quota: 25000,
    modules_entitled: {
      dashboard: true, kiosco: true, estructura: true, calidad: true,
      capa: true, datahub: true, copiloto_ia: true, predictive_log10: true, cad_2d: true
    }
  }
];

export function createDefaultFeatureFlags() {
  return {
    schema_version: 'saas-tenant-config-v3',
    modules: {
      dashboard: {
        enabled: true,
        locked_core: true,
        label: 'Centro de Control',
        description: 'Indicadores operativos y gráficas en tiempo real',
        sub_features: { bi_analytics: true, predictive_log10: true, cad_2d: true }
      },
      kiosco: {
        enabled: true,
        locked_core: true,
        label: 'Inspecciones y Auditorías',
        description: 'Evaluaciones en piso y verificación de estaciones',
        sub_features: { quick_check: true }
      },
      capa: {
        enabled: true,
        locked_core: false,
        label: 'Acciones Correctivas',
        description: 'Seguimiento de hallazgos, causa raíz y cierres'
      },
      estructura: {
        enabled: true,
        locked_core: false,
        label: 'Inventario de Activos',
        description: 'Equipos, estaciones y ubicaciones de planta'
      },
      calidad: {
        enabled: true,
        locked_core: false,
        label: 'Protocolos y Criterios',
        description: 'Parámetros normativos y listas de verificación'
      },
      sops: {
        enabled: true,
        locked_core: false,
        label: 'Procedimientos (SOP)',
        description: 'Manuales, instructivos vigentes y control de versiones'
      },
      datahub: {
        enabled: true,
        locked_core: false,
        label: 'Reportes e Inteligencia',
        description: 'Exportación Excel/PDF, expedientes de auditoría y tableros'
      },
      copiloto_ia: {
        enabled: true,
        locked_core: false,
        label: 'Asistente Normativo IA',
        description: 'Consultas guiadas sobre tus procedimientos aprobados'
      },
      admin: {
        enabled: true,
        locked_core: true,
        label: 'Configuración Organizacional',
        description: 'Estructura, equipos, turnos y permisos'
      },
      billing: {
        enabled: true,
        locked_core: true,
        label: 'Suscripción y Facturación',
        description: 'Plan contratado, usuarios y comprobantes'
      },
      soporte: {
        enabled: true,
        locked_core: false,
        label: 'Centro de Soporte',
        description: 'Tickets de ayuda y asistencia técnica'
      }
    }
  };
}

export function sanitizeTenantFeatureFlags(rawFlags) {
  const defaults = createDefaultFeatureFlags();
  const sourceModules = rawFlags?.modules && typeof rawFlags.modules === 'object' ? rawFlags.modules : {};
  const sanitized = {};

  for (const [key, def] of Object.entries(defaults.modules)) {
    const incoming = sourceModules[key];
    const enabled = def.locked_core ? true : incoming?.enabled !== false;
    const mergedSubs = def.sub_features
      ? { ...def.sub_features, ...(incoming?.sub_features || {}) }
      : undefined;
    sanitized[key] = {
      enabled,
      locked_core: def.locked_core,
      label: def.label,
      description: def.description,
      ...(mergedSubs ? { sub_features: mergedSubs } : {})
    };
  }

  for (const [key, entry] of Object.entries(sourceModules)) {
    if (!key.startsWith('dyn_') || !entry || typeof entry !== 'object') continue;
    sanitized[key] = {
      enabled: entry.enabled !== false,
      locked_core: false,
      label: String(entry.label || key),
      description: String(entry.description || '')
    };
  }

  return {
    schema_version: 'saas-tenant-config-v3',
    modules: sanitized
  };
}

export function createInitialDatabase() {
  const now = new Date();
  const isoNow = now.toISOString();
  const addDays = (d) => new Date(now.getTime() + d * 86400000).toISOString();

  const defaultClickwrapHash = crypto
    .createHash('sha256')
    .update('TNT-ELECTRO-01|ernesto.quijada@electrotech-ems.com|v2026.11')
    .digest('hex');

  return {
    syncVersion: Date.now(),
    activePersonaEmail: 'ernesto.quijada@electrotech-ems.com',
    personas: [
      {
        email: 'ernesto.quijada@electrotech-ems.com',
        nombre: 'Ernesto Quijada (SaaS Owner)',
        rol: 'SAAS_OWNER',
        tenant_id: 'TNT-ELECTRO-01',
        org_id: 'ORG-ELECTRO-GLOBAL',
        id_planta: 'GLOBAL',
        idp: 'MICROSOFT_ENTRA_OIDC',
        activo: true,
        ultimo_acceso: isoNow
      },
      {
        email: 'carlos.mendoza@electrotech-ems.com',
        nombre: 'Carlos Mendoza (Client Admin)',
        rol: 'CLIENT_ADMIN',
        tenant_id: 'TNT-ELECTRO-01',
        org_id: 'ORG-ELECTRO-GLOBAL',
        id_planta: 'GLOBAL',
        idp: 'MICROSOFT_ENTRA_OIDC',
        activo: true,
        ultimo_acceso: isoNow
      },
      {
        email: 'laura.torres@electrotech-ems.com',
        nombre: 'Laura Torres (Supervisor EPA)',
        rol: 'SUPERVISOR',
        tenant_id: 'TNT-ELECTRO-01',
        org_id: 'ORG-ELECTRO-GLOBAL',
        id_planta: 'PLT-AZT-01',
        idp: 'MICROSOFT_ENTRA_OIDC',
        activo: true,
        ultimo_acceso: isoNow
      },
      {
        email: 'miguel.vega@electrotech-ems.com',
        nombre: 'Miguel Vega (Especialista CAPA)',
        rol: 'TECNICO_CAPA',
        tenant_id: 'TNT-ELECTRO-01',
        org_id: 'ORG-ELECTRO-GLOBAL',
        id_planta: 'PLT-AZT-01',
        idp: 'GOOGLE_WORKSPACE_OIDC',
        activo: true,
        ultimo_acceso: isoNow
      },
      {
        email: 'ana.ruiz@electrotech-ems.com',
        nombre: 'Ana Ruiz (Auditor de Piso)',
        rol: 'AUDITOR',
        tenant_id: 'TNT-ELECTRO-01',
        org_id: 'ORG-ELECTRO-GLOBAL',
        id_planta: 'PLT-AZT-01',
        idp: 'GOOGLE_WORKSPACE_OIDC',
        activo: true,
        ultimo_acceso: isoNow
      },
      {
        email: 'roberto.ti@electrotech-ems.com',
        nombre: 'Roberto Díaz (Admin TI & SSO)',
        rol: 'ADMIN_SSO_TI',
        tenant_id: 'TNT-ELECTRO-01',
        org_id: 'ORG-ELECTRO-GLOBAL',
        id_planta: 'GLOBAL',
        idp: 'MICROSOFT_ENTRA_OIDC',
        activo: true,
        ultimo_acceso: isoNow
      },
      {
        email: 'elena.reportes@electrotech-ems.com',
        nombre: 'Elena Vargas (Admin Plantillas & Reportes)',
        rol: 'ADMIN_REPORTES',
        tenant_id: 'TNT-ELECTRO-01',
        org_id: 'ORG-ELECTRO-GLOBAL',
        id_planta: 'GLOBAL',
        idp: 'GOOGLE_WORKSPACE_OIDC',
        activo: true,
        ultimo_acceso: isoNow
      },
      {
        email: 'javier.calidad@electrotech-ems.com',
        nombre: 'Javier Morales (Admin Calidad S20.20)',
        rol: 'ADMIN_CALIDAD',
        tenant_id: 'TNT-ELECTRO-01',
        org_id: 'ORG-ELECTRO-GLOBAL',
        id_planta: 'GLOBAL',
        idp: 'MICROSOFT_ENTRA_OIDC',
        activo: true,
        ultimo_acceso: isoNow
      },
      {
        email: 'fernando.planta@electrotech-ems.com',
        nombre: 'Fernando Cruz (Admin Planta & Topología)',
        rol: 'ADMIN_PLANTA',
        tenant_id: 'TNT-ELECTRO-01',
        org_id: 'ORG-ELECTRO-GLOBAL',
        id_planta: 'PLT-AZT-01',
        idp: 'MICROSOFT_ENTRA_OIDC',
        activo: true,
        ultimo_acceso: isoNow
      },
      {
        email: 'claudia.iso@tuv-auditor.com',
        nombre: 'Claudia Herrera (Auditor Externo ISO/ANSI)',
        rol: 'AUDITOR_EXTERNO',
        tenant_id: 'TNT-ELECTRO-01',
        org_id: 'ORG-ELECTRO-GLOBAL',
        id_planta: 'GLOBAL',
        idp: 'GOOGLE_WORKSPACE_OIDC',
        activo: true,
        ultimo_acceso: isoNow
      },
      {
        email: 'patricia.vega@esdcloud.io',
        nombre: 'Patricia Vega (Dirección Corporativa SaaS)',
        rol: 'SAAS_CORPORATE_DIRECTOR',
        tenant_id: 'TNT-ELECTRO-01',
        org_id: 'ORG-ELECTRO-GLOBAL',
        id_planta: 'GLOBAL',
        idp: 'MICROSOFT_ENTRA_OIDC',
        activo: true,
        ultimo_acceso: isoNow
      },
      {
        email: 'sofia.ramirez@esdcloud.io',
        nombre: 'Sofía Ramírez (SaaS Ventas B2B)',
        rol: 'SAAS_SALES_B2B',
        tenant_id: 'TNT-ELECTRO-01',
        org_id: 'ORG-ELECTRO-GLOBAL',
        id_planta: 'GLOBAL',
        idp: 'MICROSOFT_ENTRA_OIDC',
        activo: true,
        ultimo_acceso: isoNow
      },
      {
        email: 'diego.castillo@esdcloud.io',
        nombre: 'Diego Castillo (SaaS Marketing & CMS)',
        rol: 'SAAS_MARKETING_GROWTH',
        tenant_id: 'TNT-ELECTRO-01',
        org_id: 'ORG-ELECTRO-GLOBAL',
        id_planta: 'GLOBAL',
        idp: 'MICROSOFT_ENTRA_OIDC',
        activo: true,
        ultimo_acceso: isoNow
      },
      {
        email: 'valeria.soto@esdcloud.io',
        nombre: 'Valeria Soto (SaaS Soporte L1 · MX-BAJIO)',
        rol: 'SAAS_SUPPORT_L1',
        tenant_id: 'TNT-ELECTRO-01',
        org_id: 'ORG-ELECTRO-GLOBAL',
        id_planta: 'GLOBAL',
        idp: 'MICROSOFT_ENTRA_OIDC',
        activo: true,
        ultimo_acceso: isoNow
      },
      {
        email: 'hector.navarro@esdcloud.io',
        nombre: 'Héctor Navarro (SaaS Soporte L2 · MX-NORTE)',
        rol: 'SAAS_SUPPORT_L2',
        tenant_id: 'TNT-ELECTRO-01',
        org_id: 'ORG-ELECTRO-GLOBAL',
        id_planta: 'GLOBAL',
        idp: 'MICROSOFT_ENTRA_OIDC',
        activo: true,
        ultimo_acceso: isoNow
      },
      {
        email: 'camila.morales@esdcloud.io',
        nombre: 'Camila Morales (SaaS Product & UX Analyst)',
        rol: 'SAAS_PRODUCT_ANALYST',
        tenant_id: 'TNT-ELECTRO-01',
        org_id: 'ORG-ELECTRO-GLOBAL',
        id_planta: 'GLOBAL',
        idp: 'MICROSOFT_ENTRA_OIDC',
        activo: true,
        ultimo_acceso: isoNow
      }
    ],
    tenants: {
      'TNT-ELECTRO-01': {
        tenant_id: 'TNT-ELECTRO-01',
        org_id: 'ORG-ELECTRO-GLOBAL',
        razon_social: 'ElectroTech Manufactura S.A. de C.V.',
        brandingTheme: {
          primario: '#1e40af',
          color_primario: '#1e40af',
          nombre_empresa: 'ElectroTech EPA Operations',
          ui: {
            theme_mode: 'light',
            color_primario: '#1e40af',
            report_template_config: {
              companyName: 'ElectroTech EPA Operations',
              documentControlCode: 'FOR-ESD-014 Rev. 04',
              headerColorHex: '#0F4C81',
              footerText: 'Documento controlado · Trazabilidad oficial ANSI/ESD S20.20 & ISO 9001',
              pdfOrientation: 'landscape',
              includeKpiSummary: true,
              includeFilterCriteria: true,
              includeTimestamp: true,
              googleWorkspaceAuthMode: 'PLATFORM_DEFAULT',
              googleDriveApiVersion: 'v3',
              googleAutoCreateFolder: true
            },
            feature_flags: createDefaultFeatureFlags(),
            etl_profiles: [
              {
                profile_id: 'prf_s2020_cloud',
                profile_name: 'Sábana Normativa ANSI/ESD S20.20 (10^n)',
                button_label: 'Exportar S20.20',
                icon: 'fa-shield-halved',
                quick_action_targets: ['dashboard', 'calidad'],
                active_dataset: 'MASTER_EAV_PIVOT',
                output_destination: 'CSV_DOWNLOAD',
                csv_delimiter: ',',
                scientific_format: 'HUMAN_POW',
                null_placeholder: 'N/A',
                date_format: 'ISO_LOCAL',
                report_prefix: 'S2020_Cloud_Audit',
                filters: { period: 'TODO', id_planta: 'TODAS', dictamen: 'TODOS', date_from: '', date_to: '' },
                joins: { include_asset_metadata: true, include_capa_summary: true, include_evaluation_result: true },
                base_columns: [
                  { key: 'id_auditoria', label: 'ID Auditoría', alias: 'ID Auditoría', enabled: true },
                  { key: 'id_activo', label: 'ID Activo', alias: 'ID Activo', enabled: true },
                  { key: 'descripcion', label: 'Estación EPA', alias: 'Estación EPA', enabled: true },
                  { key: 'lectura_log10', label: 'Lectura (Ω)', alias: 'Lectura (Ω)', enabled: true },
                  { key: 'dictamen', label: 'Dictamen', alias: 'Dictamen', enabled: true }
                ],
                selected_question_ids: ['PRG-01', 'PRG-02'],
                auto_include_all_questions: true
              }
            ]
          }
        },
        entitlements: {
          tenant_id: 'TNT-ELECTRO-01',
          org_id: 'ORG-ELECTRO-GLOBAL',
          plan_codigo: 'ENTERPRISE_AI',
          plan_nombre: 'Enterprise AI',
          estado_suscripcion: 'ACTIVO',
          currency_code: 'USD',
          billing_cycle: 'ANNUAL',
          amount_minor_units: 1001126,
          trial_ends_at: null,
          current_period_end: addDays(340),
          payment_brand: 'VISA',
          payment_last4: '4242',
          billing_email: 'finanzas@electrotech-ems.com',
          read_only_mode: false,
          modules_entitled: COMMERCIAL_PLANS[2].modules_entitled,
          ai_monthly_quota: 25000
        },
        clickwrap: {
          id_acceptance: 'CLK-84A9C102',
          org_id: 'ORG-ELECTRO-GLOBAL',
          tenant_id: 'TNT-ELECTRO-01',
          signer_email: 'carlos.mendoza@electrotech-ems.com',
          signer_name: 'Carlos Mendoza Ríos',
          terms_version: 'v2026.11',
          privacy_version: 'v2026.11',
          dpa_version: 'v2026.11',
          accepted_terms: true,
          accepted_privacy: true,
          accepted_dpa: true,
          consent_digest_sha256: defaultClickwrapHash,
          accepted_at: addDays(-25)
        },
        invoices: [
          {
            id_invoice: 'INV-2026-0091',
            tenant_id: 'TNT-ELECTRO-01',
            plan_codigo: 'ENTERPRISE_AI',
            currency_code: 'USD',
            subtotal_minor_units: 863040,
            tax_minor_units: 138086,
            total_minor_units: 1001126,
            status: 'PAID',
            issued_at: addDays(-25),
            paid_at: addDays(-25)
          }
        ],
        storageConfig: {
          tenant_id: 'TNT-ELECTRO-01',
          storage_provider: 'MANAGED_S3_KMS',
          kms_key_arn: 'arn:aws:kms:us-east-1:0192837465:key/esd-tenant-electrotech',
          external_drive_root_id: null,
          external_role_arn: null,
          storage_bucket_uri: 's3://esd-control-managed-worm/evidences',
          regulatory_profile: 'GENERAL_MANUFACTURING',
          worm_retention_days: 1095,
          enforce_worm_object_lock: true,
          require_step_up_mfa_on_capa: false,
          enforce_sha256_integrity: true
        },
        ssoMappings: [
          {
            id_mapping: 'MAP-ENTRA-01',
            id_sso: 'SSO-ENTRA-ELECTRO',
            external_group_id: 'aad-grp-esd-admins',
            external_group_label: 'ESD_Quality_Directors_GDL',
            mapped_role: 'CLIENT_ADMIN',
            mapped_site_id: 'GLOBAL',
            precedence_order: 10,
            activo: true
          },
          {
            id_mapping: 'MAP-ENTRA-02',
            id_sso: 'SSO-ENTRA-ELECTRO',
            external_group_id: 'aad-grp-esd-capa',
            external_group_label: 'SMT_Maintenance_CAPA',
            mapped_role: 'TECNICO_CAPA',
            mapped_site_id: 'PLT-AZT-01',
            precedence_order: 20,
            activo: true
          }
        ],
        plantas: [
          { id_planta: 'PLT-AZT-01', nombre_planta: 'Planta Guadalajara', ubicacion: 'Guadalajara, MX', activo: 'ACTIVO', timezone_iana: 'America/Mexico_City' },
          { id_planta: 'PLT-MYA-02', nombre_planta: 'Planta Monterrey', ubicacion: 'Mérida, MX', activo: 'ACTIVO', timezone_iana: 'America/Merida' }
        ],
        turnos: [
          { id_turno: 'TRN-PLT-AZT-01-T1', id_planta: 'PLT-AZT-01', codigo_turno: 'T1', nombre_turno: 'Matutino', hora_inicio: '06:00', hora_fin: '14:00', cruza_medianoche: false, dias_operacion: [1, 2, 3, 4, 5, 6], orden: 1, activo: true },
          { id_turno: 'TRN-PLT-AZT-01-T2', id_planta: 'PLT-AZT-01', codigo_turno: 'T2', nombre_turno: 'Vespertino', hora_inicio: '14:00', hora_fin: '22:00', cruza_medianoche: false, dias_operacion: [1, 2, 3, 4, 5, 6], orden: 2, activo: true },
          { id_turno: 'TRN-PLT-AZT-01-T3', id_planta: 'PLT-AZT-01', codigo_turno: 'T3', nombre_turno: 'Nocturno', hora_inicio: '22:00', hora_fin: '06:00', cruza_medianoche: true, dias_operacion: [1, 2, 3, 4, 5], orden: 3, activo: true },
          { id_turno: 'TRN-PLT-MYA-02-T1', id_planta: 'PLT-MYA-02', codigo_turno: 'T1', nombre_turno: 'Matutino', hora_inicio: '07:00', hora_fin: '15:00', cruza_medianoche: false, dias_operacion: [1, 2, 3, 4, 5, 6], orden: 1, activo: true },
          { id_turno: 'TRN-PLT-MYA-02-T2', id_planta: 'PLT-MYA-02', codigo_turno: 'T2', nombre_turno: 'Vespertino', hora_inicio: '15:00', hora_fin: '23:00', cruza_medianoche: false, dias_operacion: [1, 2, 3, 4, 5], orden: 2, activo: true }
        ],
        areas: [
          { id_area: 'AREA-SMT-01', id_planta: 'PLT-AZT-01', nombre_area: 'Línea SMT Alta Velocidad', color_etiqueta: '#1e40af', orden_visual: 1 },
          { id_area: 'AREA-ENS-02', id_planta: 'PLT-AZT-01', nombre_area: 'Ensamble Final EPA', color_etiqueta: '#059669', orden_visual: 2 },
          { id_area: 'AREA-ALM-03', id_planta: 'PLT-MYA-02', nombre_area: 'Almacén Componentes Sensibles', color_etiqueta: '#d97706', orden_visual: 1 }
        ],
        formularios: [
          {
            id_formulario: 'FRM-S2020-DIARIO',
            nombre_formulario: 'Verificación Inicio de Turno EPA (S20.20)',
            descripcion: 'Tapetes, muñequeras y puesta a tierra al arranque de cada turno',
            frecuencia_dias: 1,
            recurrencia: {
              frecuencia_tipo: 'POR_TURNO',
              frecuencia_intervalo: 1,
              modo_horario: 'INICIO_TURNO',
              offset_minutos_turno: 15,
              ventana_tolerancia_minutos: 30,
              turnos_aplicables: ['ALL'],
              aviso_previo_minutos: 30,
              notificar_roles: ['AUDITOR', 'SUPERVISOR'],
              notificar_canales: ['IN_APP', 'EMAIL']
            },
            preguntas_ids: ['PRG-01', 'PRG-02', 'PRG-03'],
            activo: true
          },
          {
            id_formulario: 'FRM-S2020-MENSUAL',
            nombre_formulario: 'Auditoría de Ionizadores y Suelos',
            descripcion: 'Balance iónico de voltaje residual e impedancia superficial',
            frecuencia_dias: 30,
            recurrencia: {
              frecuencia_tipo: 'MENSUAL',
              frecuencia_intervalo: 1,
              modo_horario: 'HORA_FIJA',
              hora_programada: '08:00',
              aviso_previo_minutos: 2880,
              notificar_roles: ['SUPERVISOR', 'TECNICO_CAPA'],
              notificar_canales: ['IN_APP', 'EMAIL']
            },
            preguntas_ids: ['PRG-01', 'PRG-04'],
            activo: true
          }
        ],
        preguntas: [
          {
            id_pregunta: 'PRG-01',
            texto_pregunta: 'Resistencia Punto a Tierra de Tapete EPA (RtG)',
            tipo_dato: 'CIENTIFICA',
            valor_min: 1000000,
            valor_max: 1000000000,
            unidad_medida: 'Ω',
            norma_referencia: 'ANSI/ESD S20.20 Tabla 3',
            obligatoria: true,
            candado_capa: true,
            evidencia_config: { permitir_foto: true, permitir_video: true, permitir_archivo: true, obligatoria_en_falla: true, max_archivos: 3 },
            activo: true,
            recurrencia: { frecuencia_tipo: 'SEMANAL', frecuencia_intervalo: 1, modo_horario: 'HORA_FIJA', hora_programada: '07:00', aviso_previo_minutos: 1440, notificar_roles: ['AUDITOR', 'SUPERVISOR'], notificar_canales: ['IN_APP'] }
          },
          {
            id_pregunta: 'PRG-02',
            texto_pregunta: 'Resistencia de Muñequera y Cable a Tierra',
            tipo_dato: 'CIENTIFICA',
            valor_min: 800000,
            valor_max: 35000000,
            unidad_medida: 'Ω',
            norma_referencia: 'ANSI/ESD S20.20 Tabla 1',
            obligatoria: true,
            candado_capa: true,
            evidencia_config: { permitir_foto: true, permitir_video: true, permitir_archivo: true, obligatoria_en_falla: true, max_archivos: 3 },
            activo: true,
            recurrencia: { frecuencia_tipo: 'POR_TURNO', frecuencia_intervalo: 1, modo_horario: 'INICIO_TURNO', offset_minutos_turno: 15, ventana_tolerancia_minutos: 30, turnos_aplicables: ['ALL'], aviso_previo_minutos: 30, notificar_roles: ['AUDITOR', 'SUPERVISOR'], notificar_canales: ['IN_APP', 'EMAIL'] }
          },
          {
            id_pregunta: 'PRG-03',
            texto_pregunta: 'Etiquetado de Área Protegida EPA e Integridad de Broches',
            tipo_dato: 'BOOLEANA',
            valor_min: null,
            valor_max: null,
            unidad_medida: 'Cumple / Falla',
            norma_referencia: 'ESD TR53',
            obligatoria: true,
            activo: true,
            recurrencia: { frecuencia_tipo: 'DIARIA', frecuencia_intervalo: 1, modo_horario: 'HORA_FIJA', hora_programada: '06:30', aviso_previo_minutos: 60, notificar_roles: ['AUDITOR'], notificar_canales: ['IN_APP'] }
          },
          {
            id_pregunta: 'PRG-04',
            texto_pregunta: 'Voltaje Residual (Balance Iónico) de Ionizador',
            tipo_dato: 'NUMERICA',
            valor_min: -35,
            valor_max: 35,
            unidad_medida: 'V',
            norma_referencia: 'ANSI/ESD STM3.1',
            obligatoria: true,
            candado_capa: true,
            evidencia_config: { permitir_foto: true, permitir_video: true, permitir_archivo: true, obligatoria_en_falla: true, max_archivos: 3 },
            activo: true,
            recurrencia: { frecuencia_tipo: 'MENSUAL', frecuencia_intervalo: 1, modo_horario: 'HORA_FIJA', hora_programada: '08:00', aviso_previo_minutos: 2880, notificar_roles: ['SUPERVISOR', 'TECNICO_CAPA'], notificar_canales: ['IN_APP', 'EMAIL'] }
          }
        ],
        activos: [
          { id_activo: 'ESD-0001', id_planta: 'PLT-AZT-01', id_area: 'AREA-SMT-01', nombre_area: 'Línea SMT Alta Velocidad', descripcion: 'Estación Soldadura Reflow SMT-01', tipo_activo: 'CAUTIN', id_formulario_default: 'FRM-S2020-DIARIO', estado: 'ACTIVO', estado_kpi: 'CUMPLE', frecuencia_dias: 7, ultima_lectura: '1.4×10^7 Ω', ultima_auditoria: addDays(-1), proxima_auditoria: addDays(6), coord_x: 20, coord_y: 34 },
          { id_activo: 'ESD-0002', id_planta: 'PLT-AZT-01', id_area: 'AREA-SMT-01', nombre_area: 'Línea SMT Alta Velocidad', descripcion: 'Tapete Pick & Place SMT-04', tipo_activo: 'TAPETE', id_formulario_default: 'FRM-S2020-DIARIO', estado: 'ACTIVO', estado_kpi: 'POR_VENCER', frecuencia_dias: 7, ultima_lectura: '9.2×10^8 Ω', ultima_auditoria: addDays(-6), proxima_auditoria: new Date(now.getTime() + 45 * 60000).toISOString(), coord_x: 38, coord_y: 42 },
          { id_activo: 'ESD-0003', id_planta: 'PLT-AZT-01', id_area: 'AREA-SMT-01', nombre_area: 'Línea SMT Alta Velocidad', descripcion: 'Ionizador de Banco SIMCO-03', tipo_activo: 'IONIZADOR', id_formulario_default: 'FRM-S2020-MENSUAL', estado: 'ACTIVO', estado_kpi: 'FALLA', frecuencia_dias: 30, ultima_lectura: '+58 V', ultima_auditoria: addDays(-2), proxima_auditoria: addDays(0), coord_x: 64, coord_y: 36 },
          { id_activo: 'ESD-0004', id_planta: 'PLT-AZT-01', id_area: 'AREA-ENS-02', nombre_area: 'Ensamble Final EPA', descripcion: 'Carrito Conductivo ICT-02', tipo_activo: 'CARRITO', id_formulario_default: 'FRM-S2020-DIARIO', estado: 'ACTIVO', estado_kpi: 'CUMPLE', frecuencia_dias: 7, ultima_lectura: '2.1×10^7 Ω', ultima_auditoria: addDays(-2), proxima_auditoria: addDays(5), coord_x: 28, coord_y: 66 },
          { id_activo: 'ESD-0005', id_planta: 'PLT-AZT-01', id_area: 'AREA-ENS-02', nombre_area: 'Ensamble Final EPA', descripcion: 'Estación Pulsera Dual ENS-07', tipo_activo: 'PULSERA', id_formulario_default: 'FRM-S2020-DIARIO', estado: 'ACTIVO', estado_kpi: 'VENCIDO', frecuencia_dias: 7, ultima_lectura: '3.2×10^6 Ω', ultima_auditoria: addDays(-10), proxima_auditoria: addDays(-3), coord_x: 72, coord_y: 68 },
          { id_activo: 'ESD-0006', id_planta: 'PLT-MYA-02', id_area: 'AREA-ALM-03', nombre_area: 'Almacén Componentes Sensibles', descripcion: 'Rack Metálico Aterrizado ALM-01', tipo_activo: 'PISO_CONDUCTIVO', id_formulario_default: 'FRM-S2020-DIARIO', estado: 'ACTIVO', estado_kpi: 'CUMPLE', frecuencia_dias: 7, ultima_lectura: '4.8×10^6 Ω', ultima_auditoria: addDays(-1), proxima_auditoria: addDays(6), coord_x: 48, coord_y: 52 }
        ],
        notificaciones: [],
        tickets: [
          { id_ticket: 'TKT-101', id_activo: 'ESD-0003', id_planta: 'PLT-AZT-01', id_area: 'AREA-SMT-01', origen: 'VERIFICACION', estado: 'ABIERTO', prioridad: 'CRITICA', fecha_creacion: addDays(-2), sintoma_notas: 'Ionizador SIMCO-03 registra balance +58 V (fuera de límite ±35 V ANSI/ESD S20.20).', causa_raiz: '', acciones_correctivas: '' },
          { id_ticket: 'TKT-102', id_activo: 'ESD-0002', id_planta: 'PLT-AZT-01', id_area: 'AREA-SMT-01', origen: 'AUDITORIA', estado: 'EN_PROCESO', prioridad: 'ALTA', fecha_creacion: addDays(-4), sintoma_notas: 'Resistencia superficial escalando hacia 9.2 x 10^8 Ω por acumulación de residuo de flux.', causa_raiz: 'Limpieza con solvente no aprobado en turno nocturno.', acciones_correctivas: '' },
          { id_ticket: 'TKT-098', id_activo: 'ESD-0004', id_planta: 'PLT-AZT-01', id_area: 'AREA-ENS-02', origen: 'AUDITORIA', estado: 'CERRADO', prioridad: 'MEDIA', fecha_creacion: addDays(-12), fecha_cierre: addDays(-10), reparado_por: 'miguel.vega@electrotech-ems.com', medicion_cierre: '1.4×10^7 Ω', medicion_cierre_log10: 7.15, sintoma_notas: 'Lectura intermitente en cable banana de mesa ICT-02.', causa_raiz: 'Terminal macho oxidada en punto común de tierra.', acciones_correctivas: 'Reemplazo de cordón de puesta a tierra y verificación RtG 1.4x10^7 Ω.' }
        ],
        auditorias: [
          { id_auditoria: 'AUD-501', id_activo: 'ESD-0001', fecha: addDays(-1), dictamen: 'CUMPLE', auditor: 'ana.ruiz@electrotech-ems.com', valor_log10: 7.15, lectura_resumen: '1.4×10^7 Ω', modo_ejecucion: 'AUDITORIA', turno: 'T1 (Matutino)', minutos_ciclo: 2, motivo: 'Cumplimiento nominal' },
          { id_auditoria: 'AUD-502', id_activo: 'ESD-0002', fecha: addDays(-6), dictamen: 'CUMPLE', auditor: 'ana.ruiz@electrotech-ems.com', valor_log10: 8.96, lectura_resumen: '9.2×10^8 Ω', modo_ejecucion: 'AUDITORIA', turno: 'T2 (Vespertino)', minutos_ciclo: 4, motivo: 'Deriva cercana a 10^9 Ω' },
          { id_auditoria: 'AUD-503', id_activo: 'ESD-0003', fecha: addDays(-2), dictamen: 'FALLA', auditor: 'laura.torres@electrotech-ems.com', valor_log10: 1.76, lectura_resumen: '+58 V', modo_ejecucion: 'VERIFICACION', turno: 'T1 (Matutino)', minutos_ciclo: 3, motivo: 'Balance de voltaje fuera de ±35 V' },
          { id_auditoria: 'AUD-504', id_activo: 'ESD-0004', fecha: addDays(-2), dictamen: 'CUMPLE', auditor: 'ana.ruiz@electrotech-ems.com', valor_log10: 7.32, lectura_resumen: '2.1×10^7 Ω', modo_ejecucion: 'AUDITORIA', turno: 'T1 (Matutino)', minutos_ciclo: 2, motivo: 'Cumplimiento nominal' },
          { id_auditoria: 'AUD-505', id_activo: 'ESD-0005', fecha: addDays(-10), dictamen: 'FALLA', auditor: 'miguel.vega@electrotech-ems.com', valor_log10: 9.48, lectura_resumen: '3.0×10^9 Ω', modo_ejecucion: 'AUDITORIA', turno: 'T3 (Nocturno)', minutos_ciclo: 5, motivo: 'Cable de muñequera abierto' },
          { id_auditoria: 'AUD-506', id_activo: 'ESD-0006', fecha: addDays(-1), dictamen: 'CUMPLE', auditor: 'ana.ruiz@electrotech-ems.com', valor_log10: 6.68, lectura_resumen: '4.8×10^6 Ω', modo_ejecucion: 'AUDITORIA', turno: 'T2 (Vespertino)', minutos_ciclo: 2, motivo: 'Cumplimiento nominal' }
        ],
        auditLogs: [
          { id_evento: 'EVT-INIT01', fecha: addDays(-2), usuario: 'laura.torres@electrotech-ems.com', modulo: 'KIOSCO', accion: 'VERIFICACION_FALLA', detalle: 'AUD-503 en ESD-0003 (+58 V) -> Ticket TKT-101' },
          { id_evento: 'EVT-INIT02', fecha: addDays(-10), usuario: 'miguel.vega@electrotech-ems.com', modulo: 'CAPA', accion: 'RESOLVER_TICKET', detalle: 'TKT-098 (ESD-0004) certificado con 1.4×10^7 Ω' },
          { id_evento: 'EVT-INIT03', fecha: addDays(-12), usuario: 'carlos.mendoza@electrotech-ems.com', modulo: 'ADMIN', accion: 'ACTUALIZAR_BRANDING', detalle: 'Política de reportes S20.20 activada' }
        ],
        iaLogs: [],
        predictiveRisks: [
          { id_activo: 'ESD-0002', descripcion: 'Banco Pick & Place SMT-04', id_area: 'AREA-SMT-01', id_pregunta: 'PRG-01', muestras_analizadas: 14, ultima_lectura_log10: 8.96, umbral_min_log10: 6.0, umbral_max_log10: 9.0, pendiente_log10_dia: 0.042, dias_estimados_ttf: 14, probabilidad_falla_30d: 0.78, nivel_riesgo: 'ALTO_PREVENTIVO', calculado_en: isoNow },
          { id_activo: 'ESD-0003', descripcion: 'Ionizador de Banco SIMCO-03', id_area: 'AREA-SMT-01', id_pregunta: 'PRG-04', muestras_analizadas: 9, ultima_lectura_log10: 1.76, umbral_min_log10: null, umbral_max_log10: 1.54, pendiente_log10_dia: 0.08, dias_estimados_ttf: 0, probabilidad_falla_30d: 0.96, nivel_riesgo: 'CRITICO_INMINENTE', calculado_en: isoNow }
        ],
        recommendations: [
          {
            id_recomendacion: 'REC-001',
            id_solucion: 'SOL-MAT-CLEAN-01',
            categoria: 'PROTOCOLO_LIMPIEZA',
            titulo_prescriptivo: 'Aplicar Protocolo de Rejuvenecimiento Disipativo en Línea SMT',
            mensaje_renderizado: 'Se detectó deriva log10 positiva (+0.042/día) en 2 tapetes de SMT. Solicita kit de limpiador certificado sin silicona.',
            sku_o_servicio_ref: 'ESD-CLN-ACL300',
            cta_label: 'Solicitar Limpiador Certificado',
            id_area: 'AREA-SMT-01',
            estado_ux: 'ACTIVA',
            contexto_disparo_json: { tipo_activo: 'TAPETE_DISIPATIVO', conteo_fallas_30d: 3, similitud_semantica: 0.91, tickets_origen: ['TKT-102'] },
            created_at: isoNow
          }
        ],
        sopDocuments: [
          {
            id_sop_doc: 'SOP-EPA-014-V2',
            tenant_id: 'TNT-ELECTRO-01',
            id_planta: null,
            codigo_documento: 'SOP-EPA-014',
            titulo: 'Control de Superficies Disipativas y Tapetes SMT',
            version_doc: '2.1',
            formato_archivo: 'PDF',
            tipo_activo_target: 'TAPETE',
            storage_uri: 's3://esd-sops/TNT-ELECTRO-01/SOP-EPA-014-V2.pdf',
            content_sha256: '4a7b9f2c8d1e0a34567890abcdef1234567890abcdef1234567890abcdef1234',
            estado_indexacion: 'READY',
            total_chunks: 1,
            vigente_desde: '2026-09-15',
            subido_por: 'admin@electrotech-ems.com',
            updated_at: isoNow,
            chunks_preview: [
              {
                section_ref: '§3.2 Tolerancias S20.20',
                chunk_text: 'Para tapetes de trabajo en línea SMT, la resistencia punto a tierra (RtG) debe permanecer entre 1.0×10^6 Ω y 1.0×10^9 Ω utilizando electrodos de 5 lb (2.27 kg) según ESD STM4.1. Limpiar semanalmente únicamente con limpiador antiestático sin alcohol isopropílico.'
              }
            ]
          },
          {
            id_sop_doc: 'SOP-ION-008-V1',
            tenant_id: 'TNT-ELECTRO-01',
            id_planta: 'PLT-AZT-01',
            codigo_documento: 'SOP-ION-008',
            titulo: 'Calibración y Limpieza de Ionizadores de Banco SIMCO',
            version_doc: '1.4',
            formato_archivo: 'MARKDOWN',
            tipo_activo_target: 'IONIZADOR',
            storage_uri: 's3://esd-sops/TNT-ELECTRO-01/SOP-ION-008-V1.md',
            content_sha256: '9c1d3e5f7a2b4c6d8e0f1234567890abcdef1234567890abcdef1234567890ab',
            estado_indexacion: 'READY',
            total_chunks: 1,
            vigente_desde: '2026-10-01',
            subido_por: 'laura.torres@electrotech-ems.com',
            updated_at: isoNow,
            chunks_preview: [
              {
                section_ref: '§4.1 Limpieza de Emisores',
                chunk_text: 'Si el voltaje de balance (offset voltage) supera ±35 V, limpiar inmediatamente las agujas emisoras de tungsteno con hisopo libre de pelusa y verificar tiempo de descarga (< 5 s de 1000V a 100V).'
              }
            ]
          }
        ],
        sopChunks: [
          {
            id_chunk: 'CHK-01',
            tenant_id: 'TNT-ELECTRO-01',
            id_sop_doc: 'SOP-EPA-014-V2',
            source_doc_id: 'SOP-EPA-014',
            doc_title: 'SOP-EPA-014 Control de Superficies y Tapetes',
            section_ref: '§3.2 Tolerancias S20.20',
            norma_referencia: 'ANSI/ESD S20.20-2021',
            tipo_activo_aplicable: 'TAPETE',
            chunk_text: 'Para tapetes de trabajo en línea SMT, la resistencia punto a tierra (RtG) debe permanecer entre 1.0×10^6 Ω y 1.0×10^9 Ω utilizando electrodos de 5 lb (2.27 kg) según ESD STM4.1. Limpiar semanalmente únicamente con limpiador antiestático sin alcohol isopropílico.'
          },
          {
            id_chunk: 'CHK-02',
            tenant_id: 'TNT-ELECTRO-01',
            id_sop_doc: 'SOP-ION-008-V1',
            source_doc_id: 'SOP-ION-008',
            doc_title: 'SOP-ION-008 Calibración de Ionizadores de Banco',
            section_ref: '§4.1 Limpieza de Emisores',
            norma_referencia: 'ANSI/ESD STM3.1',
            tipo_activo_aplicable: 'IONIZADOR',
            chunk_text: 'Si el voltaje de balance (offset voltage) supera ±35 V, limpiar inmediatamente las agujas emisoras de tungsteno con hisopo libre de pelusa y verificar tiempo de descarga (< 5 s de 1000V a 100V).'
          }
        ],
        quoteRequests: [],
        triajePolicy: {
          tenant_id: 'TNT-ELECTRO-01',
          require_sso_for_qr_report: false,
          rate_limit_max_per_10m: 5,
          updated_at: isoNow,
          updated_by: 'admin@electrotech-ems.com'
        },
        triajeFindings: [
          {
            id_hallazgo: 'TRJ-SEED01',
            tenant_id: 'TNT-ELECTRO-01',
            id_planta: 'PLT-AZT-01',
            id_activo: 'ESD-0005',
            descripcion_activo: 'Carrito Conductivo SMT #05',
            tipo_activo: 'CARRITO',
            area_propietaria: 'Línea SMT Alta Velocidad',
            motivo: 'EXTRAVIADO_FUERA_DE_ZONA',
            estado_hallazgo: 'HALLAZGO_EXTERNO',
            ubicacion_encontrada: 'Pasillo de Embarques Puerta 4 (fuera de EPA)',
            reportado_por_nombre: 'Carlos Mendoza (Turno T2)',
            reportado_por_area: 'Logística y Embarques',
            notas: 'Se encontró el carro estacionado junto a rampa de embarques sin cadena de descarga tocando piso.',
            evidencia_foto_url: null,
            origen_acceso: 'QR_HMAC_PUBLIC',
            id_ticket_capa: null,
            resuelto_por: null,
            resuelto_at: null,
            created_at: addDays(-0.2)
          }
        ],
        preventiveOrders: [
          {
            id_orden: 'ORD-PRV-001',
            tenant_id: 'TNT-ELECTRO-01',
            id_planta: 'PLT-AZT-01',
            id_activo: 'ESD-0003',
            componente_objetivo: 'EMISOR_IONIZADOR',
            motivo_predictivo: 'RUL proyectado en 6 días · MTBF 28d en agujas emisoras de tungsteno (SIMCO).',
            fecha_programada: addDays(3),
            estado: 'PROGRAMADA',
            idempotency_key: 'PRV|TNT-ELECTRO-01|ESD-0003|EMISOR_IONIZADOR|SEED',
            created_at: addDays(-1)
          }
        ],
        rtlsGateways: [
          {
            id_gateway: 'GW-SMT-BLE-01',
            tenant_id: 'TNT-ELECTRO-01',
            id_planta: 'PLT-AZT-01',
            id_area: 'AREA-SMT-01',
            nombre: 'Lector BLE Techo SMT-01',
            fabricante: 'CISCO_MERAKI_ARUBA',
            tecnologia: 'BLE',
            rol_fisico: 'ZONA_READER',
            x_pct: 28,
            y_pct: 36,
            api_key_hash: crypto.createHash('sha256').update('RTLS_GW_KEY_V1|gw_demo_ble_smt_01').digest('hex'),
            api_key_masked: 'gw_dem••••t_01',
            estado_conexion: 'ONLINE',
            last_heartbeat_at: isoNow,
            activo: true
          },
          {
            id_gateway: 'GW-EPA-RFID-PORTAL-01',
            tenant_id: 'TNT-ELECTRO-01',
            id_planta: 'PLT-AZT-01',
            id_area: 'AREA-SMT-01',
            nombre: 'Portal RFID UHF Acceso EPA Norte',
            fabricante: 'ZEBRA_FX',
            tecnologia: 'RFID_UHF',
            rol_fisico: 'PORTAL_ACCESO_EPA',
            x_pct: 88,
            y_pct: 18,
            api_key_hash: crypto.createHash('sha256').update('RTLS_GW_KEY_V1|gw_demo_rfid_portal_01').digest('hex'),
            api_key_masked: 'gw_dem••••l_01',
            estado_conexion: 'ONLINE',
            last_heartbeat_at: isoNow,
            activo: true
          },
          {
            id_gateway: 'GW-ENS-UWB-01',
            tenant_id: 'TNT-ELECTRO-01',
            id_planta: 'PLT-AZT-01',
            id_area: 'AREA-ENS-02',
            nombre: 'Ancla UWB Precisión Ensamble EPA',
            fabricante: 'NATIVE_JSON',
            tecnologia: 'UWB',
            rol_fisico: 'ANCLA_UWB',
            x_pct: 66,
            y_pct: 62,
            api_key_hash: crypto.createHash('sha256').update('RTLS_GW_KEY_V1|gw_demo_uwb_ens_01').digest('hex'),
            api_key_masked: 'gw_dem••••s_01',
            estado_conexion: 'ONLINE',
            last_heartbeat_at: isoNow,
            activo: true
          }
        ],
        rtlsTags: [
          {
            id_tag: 'TAG-RFID-005',
            tenant_id: 'TNT-ELECTRO-01',
            id_planta: 'PLT-AZT-01',
            id_activo: 'ESD-0005',
            tag_mac_epc: 'EPC:3034257BF7194E4000001A85',
            tecnologia: 'RFID_UHF',
            bateria_pct: null,
            ultimo_rssi_dbm: -52,
            permite_salida_zona: false,
            geofence_zone_id: 'AREA-SMT-01',
            ultima_zona_id: 'AREA-SMT-01',
            live_x: 34,
            live_y: 44,
            tracking_status: 'EN_ZONA',
            alerta_geofence: false,
            last_seen_at: isoNow,
            activo: true
          },
          {
            id_tag: 'TAG-BLE-003',
            tenant_id: 'TNT-ELECTRO-01',
            id_planta: 'PLT-AZT-01',
            id_activo: 'ESD-0003',
            tag_mac_epc: 'BLE:A4:C1:38:9F:11:03',
            tecnologia: 'BLE',
            bateria_pct: 84,
            ultimo_rssi_dbm: -59,
            permite_salida_zona: false,
            geofence_zone_id: 'AREA-SMT-01',
            ultima_zona_id: 'AREA-SMT-01',
            live_x: 24,
            live_y: 52,
            tracking_status: 'EN_ZONA',
            alerta_geofence: false,
            last_seen_at: isoNow,
            activo: true
          },
          {
            id_tag: 'TAG-UWB-001',
            tenant_id: 'TNT-ELECTRO-01',
            id_planta: 'PLT-AZT-01',
            id_activo: 'ESD-0001',
            tag_mac_epc: 'UWB:DE:CA:FB:00:01:A1',
            tecnologia: 'UWB',
            bateria_pct: 91,
            ultimo_rssi_dbm: -48,
            permite_salida_zona: false,
            geofence_zone_id: 'AREA-SMT-01',
            ultima_zona_id: 'AREA-SMT-01',
            live_x: 19,
            live_y: 30,
            tracking_status: 'EN_ZONA',
            alerta_geofence: false,
            last_seen_at: isoNow,
            activo: true
          }
        ],
        rtlsEvents: [
          {
            id_event: 'EV-RTLS-SEED01',
            tenant_id: 'TNT-ELECTRO-01',
            id_planta: 'PLT-AZT-01',
            id_gateway: 'GW-SMT-BLE-01',
            gateway_nombre: 'Lector BLE Techo SMT-01',
            id_tag: 'TAG-BLE-003',
            tag_mac_epc: 'BLE:A4:C1:38:9F:11:03',
            id_activo: 'ESD-0003',
            descripcion_activo: 'Ionizador de Banco SIMCO-03',
            tecnologia: 'BLE',
            event_type: 'COORDINATE_FIX',
            id_area_detectada: 'AREA-SMT-01',
            live_x: 24,
            live_y: 52,
            rssi_dbm: -59,
            bateria_pct: 84,
            precision_metros: 1.6,
            portal_direction: null,
            mensaje: 'Posición en vivo (24%, 52%) vía Lector BLE Techo SMT-01 (BLE).',
            recorded_at_utc: isoNow
          }
        ]
      }
    },
    controlPlane: {
      knowledgeGapSignals: [],
      triajeLostSignals: [],
      painClusters: [
        { id_registro: 'CLU-01', periodo_semana: '2026-W48', region_macro: 'LATAM_NORTH', industria_vertical: 'EMS_AUTOMOTIVE', tipo_senal: 'PREDICTIVE_DRIFT', motor_comercial: 'HARDWARE_PRODUCTS', tipo_activo: 'TAPETE_DISIPATIVO', norma_referencia: 'ANSI/ESD S20.20', cluster_hash: 'h_88a1', etiqueta_canonica: 'Deriva RtG > 10^8.8 Ω en líneas SMT por limpieza con IPA', frecuencia_eventos: 18, conteo_clientes_unicos: 5, metricas_json: { avg_log10_falla: 8.94, mttr_horas_avg: 6.4, max_rag_score: 0.92, componente_afectado: 'SUPERFICIE_TAPETE', solucion_b2b_sugerida: 'Kit Tapetes Bicapa S4.1 + Limpiador Antiestático Neutro' } },
        { id_registro: 'CLU-02', periodo_semana: '2026-W48', region_macro: 'LATAM_NORTH', industria_vertical: 'EMS_MEDICAL', tipo_senal: 'COMPONENT_WEAR_SPIKE', motor_comercial: 'HARDWARE_PRODUCTS', tipo_activo: 'IONIZADOR', norma_referencia: 'ANSI/ESD STM3.1', cluster_hash: 'h_44b2', etiqueta_canonica: 'Desgaste acelerado de agujas emisoras y desbalance > ±35V en ionizadores de banco', frecuencia_eventos: 14, conteo_clientes_unicos: 4, metricas_json: { avg_log10_falla: 1.72, mttr_horas_avg: 4.1, max_rag_score: 0.88, componente_afectado: 'EMISOR_IONIZADOR', solucion_b2b_sugerida: 'Kit Agujas de Tungsteno + Servicio Calibración Trazable STM3.1' } },
        { id_registro: 'CLU-03', periodo_semana: '2026-W48', region_macro: 'GLOBAL', industria_vertical: 'SEMICONDUCTOR', tipo_senal: 'KNOWLEDGE_GAP', motor_comercial: 'CONSULTING_SERVICES', tipo_activo: 'PISO_CONDUCTIVO', norma_referencia: 'ESD STM7.1', cluster_hash: 'h_19c9', etiqueta_canonica: 'Consultas sin SOP interno N1 sobre pisos epóxicos en cuartos limpios ISO-6', frecuencia_eventos: 11, conteo_clientes_unicos: 3, metricas_json: { max_rag_score: 0.44, solucion_b2b_sugerida: 'Consultoría de Estandarización SOP Pisos Conductivos + Pre-Auditoría S20.20' } },
        { id_registro: 'CLU-04', periodo_semana: '2026-W48', region_macro: 'LATAM_NORTH', industria_vertical: 'EMS_AUTOMOTIVE', tipo_senal: 'ASSET_LOST_TRIAJE', motor_comercial: 'HARDWARE_PRODUCTS', tipo_activo: 'CARRITO', norma_referencia: 'ANSI/ESD S20.20', cluster_hash: 'h_77d4', etiqueta_canonica: 'Alto índice de extravíos inter-área en carros conductivos y racks SMT', frecuencia_eventos: 16, conteo_clientes_unicos: 4, metricas_json: { solucion_b2b_sugerida: 'Módulo RTLS en Vivo (Tags RFID UHF / BLE + Portales EPA con Geofencing)' } },
        { id_registro: 'CLU-05', periodo_semana: '2026-W48', region_macro: 'LATAM_NORTH', industria_vertical: 'EMS_MEDICAL', tipo_senal: 'KNOWLEDGE_GAP', motor_comercial: 'CONSULTING_SERVICES', tipo_activo: 'STENCIL', norma_referencia: 'ANSI/ESD S20.20', cluster_hash: 'h_51e8', etiqueta_canonica: 'Brecha documental N1 en manejo de stencils SMT y recurrencia de rechazos en auditoría', frecuencia_eventos: 13, conteo_clientes_unicos: 4, metricas_json: { max_rag_score: 0.39, solucion_b2b_sugerida: 'Paquete Consultoría Mejora Continua: Work Instructions SMT + Certificación EPA' } }
      ],
      radarEntries: [
        { id_radar: 'RAD-01', org_id: 'ORG-ELECTRO-GLOBAL', razon_social: 'ElectroTech Manufactura', tenant_id: 'TNT-ELECTRO-01', id_planta: 'PLT-AZT-01', nombre_planta: 'Planta Guadalajara', periodo_corte: '2026-11', total_activos: 5, tasa_rechazo_30d_pct: 18.2, tickets_capa_abiertos: 2, tickets_reincidentes: 1, activos_deriva_critica: 2, copilot_gaps_30d: 1, health_score: 68, sintoma_dominante: 'Deriva en Ionizador SIMCO-03 y tapetes SMT' },
        { id_radar: 'RAD-02', org_id: 'ORG-ELECTRO-GLOBAL', razon_social: 'ElectroTech Manufactura', tenant_id: 'TNT-ELECTRO-01', id_planta: 'PLT-MYA-02', nombre_planta: 'Planta Monterrey', periodo_corte: '2026-11', total_activos: 1, tasa_rechazo_30d_pct: 0, tickets_capa_abiertos: 0, tickets_reincidentes: 0, activos_deriva_critica: 0, copilot_gaps_30d: 0, health_score: 97, sintoma_dominante: 'Operación Nominal S20.20' }
      ],
      solutionsCatalog: [
        { id_solucion: 'SOL-MAT-CLEAN-01', categoria: 'PROTOCOLO_LIMPIEZA', titulo_prescriptivo: 'Kit Limpiador Disipativo Certificado + Auditoría de Residuos', resumen_tecnico: 'Restaura la conductividad superficial entre 10^6 y 10^8 Ω sin silicona ni IPA.', mensaje_plantilla: 'Recomendado ante deriva log10 positiva en tapetes de trabajo.', sku_o_servicio_ref: 'ESD-CLN-ACL300', precio_referencia_usd: 290, accion_cta_json: { tipo: 'COTIZACION_B2B', label: 'Solicitar Kit Certificado' }, trigger_rules_json: { tipo_activo: 'TAPETE_DISIPATIVO', min_fallas_30d: 2 }, trigger_pattern_text: 'tapete disipativo deriva resistencia alta suciedad flux', similitud_minima: 0.78, prioridad_ranking: 10, activo: true },
        { id_solucion: 'SOL-ION-CAL-02', categoria: 'SERVICIO_CALIBRACION', titulo_prescriptivo: 'Calibración Trazable NIST + Kit Agujas Tungsteno Ionizador', resumen_tecnico: 'Corrección de voltaje residual STM3.1 dentro de ±15 V.', mensaje_plantilla: 'Ideal cuando el balance supera ±35 V en estaciones críticas.', sku_o_servicio_ref: 'SRV-STM31-NIST', precio_referencia_usd: 450, accion_cta_json: { tipo: 'COTIZACION_B2B', label: 'Agendar Calibración' }, trigger_rules_json: { tipo_activo: 'IONIZADOR', min_fallas_30d: 1 }, trigger_pattern_text: 'ionizador offset balance voltaje residual stm3.1', similitud_minima: 0.75, prioridad_ranking: 20, activo: true }
      ],
      commercialLeads: [
        { id_solicitud: 'LEAD-8801', org_id: 'ORG-ELECTRO-GLOBAL', tenant_id: 'TNT-ELECTRO-01', id_planta: 'PLT-AZT-01', id_solucion: 'SOL-ION-CAL-02', titulo_solucion: 'Calibración Trazable NIST Ionizador', origen_disparo: 'TICKET_CAPA', solicitante_email: 'laura.torres@electrotech-ems.com', id_activo_origen: 'ESD-0003', id_ticket_origen: 'TKT-101', contexto_tecnico_json: { tipo_activo: 'IONIZADOR', sintoma_detectado: 'Balance +58V' }, notas_usuario: 'Requerimos servicio esta semana antes de auditoría cliente.', estado_crm: 'ASIGNADA_INGENIERIA', created_at: addDays(-1) }
      ]
    }
  };
}
