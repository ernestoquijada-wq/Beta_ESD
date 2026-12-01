// ==========================================
// 🏗️ INSTALADOR Y APROVISIONAMIENTO SAAS & EAV (18 TABLAS + PREVIEW/SANDBOX)
// ==========================================

function getSaaSDatabaseSchema_() {
  return [
    // 🏢 1. MÓDULO ESTRUCTURA & THEMING
    {
      name: 'Cat_Clientes',
      cols: [
        'id_cliente', 'nombre_empresa', 'logo_url',
        'color_primario', 'color_secundario', 'activo', 'ui_config_json'
      ]
    },
    {
      name: 'Cat_Plantas',
      cols: [
        'id_planta', 'id_cliente', 'nombre_planta', 'ubicacion', 'activo',
        'config_mapa_json', 'timezone_iana'
      ]
    },
    {
      name: 'Cat_Turnos',
      cols: [
        'id_turno', 'id_planta', 'codigo_turno', 'nombre_turno',
        'hora_inicio', 'hora_fin', 'cruza_medianoche', 'dias_operacion', 'orden', 'activo'
      ]
    },
    {
      name: 'Cat_Areas',
      cols: [
        'id_area', 'id_planta', 'nombre_area', 'color_etiqueta'
      ]
    },
    {
      name: 'DB_Activos',
      cols: [
        'id_activo', 'id_area', 'id_formulario_default',
        'descripcion', 'estado', 'fecha_registro', 'coord_x', 'coord_y',
        'tipo_activo', 'ultima_auditoria_iso', 'proxima_auditoria_iso'
      ]
    },

    // 📋 2. MÓDULO DE CALIDAD
    {
      name: 'Cat_Preguntas',
      cols: [
        'id_pregunta', 'enunciado', 'tipo_respuesta', 'requerido', 'ayuda_visual', 'config_json'
      ]
    },
    {
      name: 'Cat_Formularios',
      cols: [
        'id_formulario', 'nombre_formulario', 'descripcion', 'recurrencia_json'
      ]
    },
    {
      name: 'Rel_Form_Preguntas',
      cols: [
        'id_relacion', 'id_formulario', 'id_pregunta', 'orden',
        'num_iteraciones', 'limite_inferior', 'limite_superior', 'tolerancia',
        'alerta_ok', 'alerta_risk', 'alerta_fail_up', 'alerta_fail_down',
        'aplica_auditoria', 'aplica_verificacion'
      ]
    },

    // ⚡ 3. MÓDULO DE OPERACIÓN
    {
      name: 'DB_Auditorias',
      cols: [
        'id_auditoria', 'id_activo', 'fecha_inicio', 'fecha_fin',
        'auditor_email', 'dictamen_final', 'tiempo_segundos', 'modo_ejecucion',
        'id_turno', 'turno_nombre'
      ]
    },
    {
      name: 'DB_Notificaciones',
      cols: [
        'id_notificacion', 'id_planta', 'id_activo', 'id_referencia',
        'tipo_alerta', 'titulo', 'mensaje', 'fecha_programada', 'turno_codigo',
        'canal', 'destinatarios_json', 'estado', 'clave_idempotencia', 'fecha_creacion'
      ]
    },
    {
      name: 'Cat_Plantillas_Etiquetas',
      cols: [
        'id_plantilla', 'id_cliente', 'nombre', 'tipo_papel', 'simbologia',
        'ancho_mm', 'alto_mm', 'columnas_hoja', 'filas_hoja',
        'es_default', 'layout_json', 'ultima_actualizacion'
      ]
    },
    {
      name: 'Tenant_Webhooks',
      cols: [
        'id_webhook', 'id_cliente', 'nombre', 'target_url', 'auth_type',
        'auth_header_name', 'auth_secret_masked', 'subscribed_events_json',
        'activo', 'ultima_actualizacion'
      ]
    },
    {
      name: 'Tenant_Webhook_Logs',
      cols: [
        'id_delivery', 'id_webhook', 'event_type', 'http_status',
        'attempt_number', 'latency_ms', 'delivery_status', 'is_test', 'delivered_at'
      ]
    },
    {
      name: 'DB_Respuestas',
      cols: [
        'id_respuesta', 'id_auditoria', 'id_pregunta', 'num_iteracion',
        'valor_principal', 'valor_secundario', 'resultado_evaluacion'
      ]
    },

    // 🛠️ 4. MÓDULO CAPA
    {
      name: 'DB_Tickets',
      cols: [
        'id_ticket', 'id_activo', 'id_auditoria_origen',
        'fecha_apertura', 'estado', 'datos_dinamicos_json'
      ]
    },
    {
      name: 'DB_Evidencias',
      cols: [
        'id_evidencia', 'id_ticket', 'fase_ticket', 'url_archivo', 'fecha_subida'
      ]
    },

    // 🛡️ 5. MÓDULO SEGURIDAD
    {
      name: 'Seguridad_Usuarios',
      cols: [
        'email', 'id_cliente', 'id_planta', 'rol_asignado', 'ultimo_acceso'
      ]
    },
    {
      name: 'Seguridad_Roles',
      cols: [
        'nombre_rol', 'permisos_json'
      ]
    },
    {
      name: 'DB_Audit_Trail',
      cols: [
        'id_log', 'fecha_hora', 'usuario', 'modulo', 'accion', 'detalle_json'
      ]
    },

    // 🤖 6. MÓDULO INTELIGENCIA ARTIFICIAL, COPILOTO Y RAG
    {
      name: 'Config_IA',
      cols: ['parametro', 'valor', 'ultima_actualizacion']
    },
    {
      name: 'DB_IA_Logs',
      cols: ['id_log', 'fecha_hora', 'usuario', 'modulo_origen', 'pregunta_usuario', 'respuesta_ia', 'tags_detectados', 'sentimiento']
    },
    {
      name: 'AI_Knowledge_SOPs',
      cols: ['id_sop', 'doc_title', 'section_ref', 'tipo_activo', 'excerpt_text', 'ultima_actualizacion']
    },
    {
      name: 'DB_IA_Knowledge_Gaps',
      cols: ['id_gap', 'fecha_hora', 'tipo_activo', 'pregunta_anonimizada', 'max_similitud']
    }
  ];
}

function setupSaaS_Database(targetSs, skipAuthCheck) {
  if (!skipAuthCheck) {
    requireRole_(['ADMIN']);
  }
  const ss = targetSs || getDb();
  const schema = getSaaSDatabaseSchema_();

  let creadas = 0;
  let actualizadas = 0;

  schema.forEach(table => {
    let sheet = ss.getSheetByName(table.name);

    // Si la hoja NO existe, la creamos desde cero
    if (!sheet) {
      sheet = ss.insertSheet(table.name);

      sheet.getRange(1, 1, 1, table.cols.length)
        .setValues([table.cols])
        .setFontWeight('bold')
        .setBackground('#1e293b')
        .setFontColor('white')
        .setHorizontalAlignment('center');

      sheet.setFrozenRows(1);
      sheet.autoResizeColumns(1, table.cols.length);
      creadas++;
    } else {
      // Si la hoja SÍ existe, verificamos si le faltan columnas
      const existingCols = sheet.getLastColumn();
      if (existingCols > 0 && existingCols < table.cols.length) {
        const colsToAdd = table.cols.slice(existingCols);

        sheet.getRange(1, existingCols + 1, 1, colsToAdd.length)
          .setValues([colsToAdd])
          .setFontWeight('bold')
          .setBackground('#1e293b')
          .setFontColor('white')
          .setHorizontalAlignment('center');

        actualizadas++;
      }
    }
  });

  // Inicializar catálogo de roles RBAC por defecto si Seguridad_Roles está vacía
  const shRoles = ss.getSheetByName('Seguridad_Roles');
  if (shRoles && shRoles.getLastRow() <= 1) {
    const defaultRoles = Object.values(SYS_CONFIG.ROLES).map(r => [
      r.nombre,
      JSON.stringify({ modulos: r.modulos })
    ]);
    shRoles.getRange(2, 1, defaultRoles.length, 2).setValues(defaultRoles);
  }

  if (!skipAuthCheck) {
    logAuditTrail_('SISTEMA', 'SETUP_DATABASE', { creadas, actualizadas });
  }
  return `¡Base de Datos Multi-Tenant inicializada! ${creadas} tablas nuevas creadas y ${actualizadas} tablas actualizadas con nuevas columnas.`;
}

/**
 * Valida que el aprovisionamiento de un ambiente nuevo solo sea ejecutado por:
 * 1) El propietario del proyecto Apps Script (CLI clasp / IDE), o
 * 2) Un administrador autenticado si ya existe BD vinculada, o
 * 3) Token de bootstrap configurado en ScriptProperties ('BOOTSTRAP_TOKEN').
 */
function assertProvisionAuthorized_(bootstrapToken) {
  const props = PropertiesService.getScriptProperties();
  const existingSsId = props.getProperty('SS_ID');
  const expectedToken = props.getProperty('BOOTSTRAP_TOKEN');

  if (expectedToken && bootstrapToken && String(bootstrapToken) === String(expectedToken)) {
    return;
  }

  const activeEmail = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase();
  const effectiveEmail = String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase();
  const isScriptOwner = Boolean(effectiveEmail && (!activeEmail || activeEmail === effectiveEmail));

  if (!existingSsId && isScriptOwner) {
    return;
  }
  if (isScriptOwner) {
    return;
  }

  requireRole_(['ADMIN']);
}

function appendSeedRows_(ss, sheetName, rows) {
  if (!Array.isArray(rows) || rows.length === 0) return 0;
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return 0;
  const sanitized = rows.map(r => sanitizeRow_(r));
  const startRow = Math.max(2, sheet.getLastRow() + 1);
  sheet.getRange(startRow, 1, sanitized.length, sanitized[0].length).setValues(sanitized);
  return sanitized.length;
}

function buildDefaultEnterpriseUiConfig_(appTitle) {
  return {
    nombre_app: appTitle || 'ESD Control',
    menu: [
      { id: 'dashboard', label: 'Centro de control', icon: 'fa-chart-pie' },
      { id: 'kiosco', label: 'Auditorías y kiosco', icon: 'fa-bolt' },
      { id: 'capa', label: 'Gestión de fallas (CAPA)', icon: 'fa-tools' },
      { id: 'estructura', label: 'Inventario de activos', icon: 'fa-boxes' },
      { id: 'calidad', label: 'Calidad y protocolos', icon: 'fa-clipboard-check' },
      { id: 'admin', label: 'Configuración y SSO', icon: 'fa-cogs' }
    ]
  };
}

function seedCleanEnvironment_(ss, cfg) {
  const nowIso = new Date().toISOString();
  const summary = {};

  summary.Cat_Clientes = appendSeedRows_(ss, 'Cat_Clientes', [[
    cfg.clientId,
    cfg.orgName,
    '',
    cfg.primaryColor,
    cfg.secondaryColor,
    'TRUE',
    JSON.stringify(buildDefaultEnterpriseUiConfig_(cfg.appTitle))
  ]]);

  summary.Cat_Plantas = appendSeedRows_(ss, 'Cat_Plantas', [[
    'PLT-01',
    cfg.clientId,
    'Planta Principal',
    'Zona Industrial',
    'TRUE'
  ]]);

  summary.Seguridad_Usuarios = appendSeedRows_(ss, 'Seguridad_Usuarios', [[
    cfg.adminEmail,
    cfg.clientId,
    'GLOBAL',
    'SAAS_OWNER',
    nowIso
  ]]);

  summary.Config_IA = appendSeedRows_(ss, 'Config_IA', [[
    'COPILOT_MODE',
    'FREE_TIER_CASCADE',
    nowIso
  ]]);

  return summary;
}

function seedDemoEnvironment_(ss, cfg) {
  const now = new Date();
  const daysAgoIso = (d) => new Date(now.getTime() - d * 86400000).toISOString();
  const summary = {};

  summary.Cat_Clientes = appendSeedRows_(ss, 'Cat_Clientes', [[
    cfg.clientId,
    cfg.orgName,
    '',
    cfg.primaryColor,
    cfg.secondaryColor,
    'TRUE',
    JSON.stringify(buildDefaultEnterpriseUiConfig_(cfg.appTitle))
  ]]);

  summary.Cat_Plantas = appendSeedRows_(ss, 'Cat_Plantas', [
    ['PLT-MTY', cfg.clientId, 'Planta Monterrey EPA', 'Apodaca, NL', 'TRUE'],
    ['PLT-GDL', cfg.clientId, 'Planta Guadalajara SMT', 'Zapopan, JAL', 'TRUE']
  ]);

  summary.Cat_Areas = appendSeedRows_(ss, 'Cat_Areas', [
    ['AREA-SMT-01', 'PLT-MTY', 'Línea SMT 01 (Azteca)', '#1e40af'],
    ['AREA-ENS-02', 'PLT-MTY', 'Ensamble Final B2', '#0f4c5c'],
    ['AREA-ALM-03', 'PLT-GDL', 'Almacén Conductivo', '#0284c7'],
    ['AREA-LAB-04', 'PLT-GDL', 'Laboratorio Metrología QA', '#059669']
  ]);

  summary.Cat_Preguntas = appendSeedRows_(ss, 'Cat_Preguntas', [
    [
      'PRG-01',
      'Resistencia punto a punto (Rtt) en superficie/carrito (Ω)',
      'CIENTIFICA',
      'TRUE',
      'ANSI/ESD S20.20 / STM4.1 · Rango disipativo 1.0x10^6 a 1.0x10^9 Ω',
      JSON.stringify({ unit: 'Ω', norm: 'ANSI/ESD S20.20' })
    ],
    [
      'PRG-02',
      'Resistencia a tierra (Rtg) hacia punto común EPA (Ω)',
      'CIENTIFICA',
      'TRUE',
      'ANSI/ESD S20.20 · Límite máximo < 1.0x10^9 Ω',
      JSON.stringify({ unit: 'Ω', norm: 'ANSI/ESD S6.1' })
    ],
    [
      'PRG-03',
      'Voltaje de offset en balance de ionizador (V)',
      'NUMERICA',
      'TRUE',
      'ANSI/ESD STM3.1 · Límite +/- 35 V',
      JSON.stringify({ unit: 'V', norm: 'ANSI/ESD STM3.1' })
    ]
  ]);

  summary.Cat_Formularios = appendSeedRows_(ss, 'Cat_Formularios', [
    ['FRM-EPA-01', 'Protocolo Estación y Carrito EPA (S20.20)', 'Verificación semestral de superficies disipativas y puesta a tierra'],
    ['FRM-ION-02', 'Protocolo Ionizador SMT (STM3.1)', 'Verificación de balance de voltaje y tiempo de decaimiento']
  ]);

  summary.Rel_Form_Preguntas = appendSeedRows_(ss, 'Rel_Form_Preguntas', [
    ['REL-01', 'FRM-EPA-01', 'PRG-01', 1, 2, 1000000, 1000000000, 10, 'RANGO DISIPATIVO OK', 'CERCA DE LÍMITE', 'FALLA: AISLAMIENTO (> 10^9 Ω)', 'FALLA: CORTO / CONDUCTIVO (< 10^6 Ω)', 'TRUE', 'TRUE'],
    ['REL-02', 'FRM-EPA-01', 'PRG-02', 2, 1, 100000, 1000000000, 10, 'PUESTA A TIERRA OK', 'RESISTENCIA ELEVADA', 'FALLA: SIN CONTINUIDAD A TIERRA', 'FALLA: BAJA IMPEDANCIA', 'TRUE', 'TRUE'],
    ['REL-03', 'FRM-ION-02', 'PRG-03', 1, 2, -35, 35, 5, 'BALANCE IONIZADOR OK', 'DESBALANCE LEVE', 'FALLA: OFFSET POSITIVO > +35V', 'FALLA: OFFSET NEGATIVO < -35V', 'TRUE', 'TRUE']
  ]);

  summary.DB_Activos = appendSeedRows_(ss, 'DB_Activos', [
    ['ESD-0001', 'AREA-ENS-02', 'FRM-EPA-01', 'Carrito Conductivo · B2 (Azteca)', 'FALLA', daysAgoIso(180), 22, 34],
    ['ESD-0002', 'AREA-SMT-01', 'FRM-EPA-01', 'Mesa Trabajo SMT Línea 1A', 'ACTIVO', daysAgoIso(210), 14, 24],
    ['ESD-0003', 'AREA-SMT-01', 'FRM-ION-02', 'Ionizador Aéreo Barra SMT-01', 'ACTIVO', daysAgoIso(150), 29, 24],
    ['ESD-0004', 'AREA-ENS-02', 'FRM-EPA-01', 'Tapete Disipativo Retrabajo B4', 'ACTIVO', daysAgoIso(345), 48, 42],
    ['ESD-0005', 'AREA-ALM-03', 'FRM-EPA-01', 'Rack Móvil Kitting Componentes', 'ACTIVO', daysAgoIso(90), 74, 30],
    ['ESD-0006', 'AREA-LAB-04', 'FRM-ION-02', 'Ionizador Banco Calibración QA', 'ACTIVO', daysAgoIso(40), 82, 66]
  ]);

  summary.DB_Auditorias = appendSeedRows_(ss, 'DB_Auditorias', [
    ['AUD-DEMO-01', 'ESD-0001', daysAgoIso(120), daysAgoIso(120), 'auditor.demo@plexus.com', 'CUMPLE', 44, 'AUDITORIA'],
    ['AUD-DEMO-02', 'ESD-0001', daysAgoIso(4), daysAgoIso(4), 'auditor.demo@plexus.com', 'NO CUMPLE', 52, 'AUDITORIA'],
    ['AUD-DEMO-03', 'ESD-0002', daysAgoIso(15), daysAgoIso(15), 'auditor.demo@plexus.com', 'CUMPLE', 38, 'AUDITORIA'],
    ['AUD-DEMO-04', 'ESD-0003', daysAgoIso(20), daysAgoIso(20), 'auditor.demo@plexus.com', 'CUMPLE', 41, 'AUDITORIA'],
    ['AUD-DEMO-05', 'ESD-0004', daysAgoIso(342), daysAgoIso(342), 'auditor.demo@plexus.com', 'CUMPLE', 46, 'AUDITORIA'],
    ['AUD-DEMO-06', 'ESD-0005', daysAgoIso(30), daysAgoIso(30), 'supervisor.gdl@plexus.com', 'CUMPLE', 39, 'VERIFICACION'],
    ['AUD-DEMO-07', 'ESD-0006', daysAgoIso(12), daysAgoIso(12), 'supervisor.gdl@plexus.com', 'CUMPLE', 35, 'AUDITORIA']
  ]);

  summary.DB_Respuestas = appendSeedRows_(ss, 'DB_Respuestas', [
    ['RSP-001', 'AUD-DEMO-01', 'PRG-01', 1, 2.1, 7, 'PASS'],
    ['RSP-002', 'AUD-DEMO-01', 'PRG-02', 1, 4.5, 6, 'PASS'],
    ['RSP-003', 'AUD-DEMO-02', 'PRG-01', 1, 2.4, 10, 'FAIL'],
    ['RSP-004', 'AUD-DEMO-02', 'PRG-02', 1, 8.9, 9, 'FAIL'],
    ['RSP-005', 'AUD-DEMO-03', 'PRG-01', 1, 1.8, 7, 'PASS'],
    ['RSP-006', 'AUD-DEMO-04', 'PRG-03', 1, 8, '', 'PASS'],
    ['RSP-007', 'AUD-DEMO-05', 'PRG-01', 1, 6.2, 8, 'PASS'],
    ['RSP-008', 'AUD-DEMO-06', 'PRG-01', 1, 3.4, 7, 'PASS'],
    ['RSP-009', 'AUD-DEMO-07', 'PRG-03', 1, -11, '', 'PASS']
  ]);

  summary.DB_Tickets = appendSeedRows_(ss, 'DB_Tickets', [
    [
      'TK-DEMO-101',
      'ESD-0001',
      'AUD-DEMO-02',
      daysAgoIso(4),
      'ABIERTO',
      JSON.stringify({
        notas: 'Resistencia Rtt elevada a 2.4 x 10^10 Ω en ruedas conductivas y bandeja superior.',
        prioridad: 'ALTA',
        responsable: 'tecnico.capa@plexus.com'
      })
    ],
    [
      'TK-DEMO-098',
      'ESD-0005',
      'AUD-DEMO-06',
      daysAgoIso(32),
      'CERRADO',
      JSON.stringify({
        notas: 'Pérdida intermitente de puesta a tierra en rack móvil.',
        causa_raiz: 'Acumulación de residuos de flux y pelusa en cadena de arrastre conductiva.',
        accion_correctiva: 'Limpieza con alcohol isopropílico anhidro y reemplazo de cadena de cobre-níquel.',
        medicion_cierre: '3.4 x 10^7 Ω',
        reparado_por: 'tecnico.capa@plexus.com',
        fecha_cierre: daysAgoIso(30)
      })
    ]
  ]);

  summary.Seguridad_Usuarios = appendSeedRows_(ss, 'Seguridad_Usuarios', [
    [cfg.adminEmail, cfg.clientId, 'GLOBAL', 'SAAS_OWNER', now.toISOString()],
    ['supervisor.mty@plexus.com', cfg.clientId, 'PLT-MTY', 'SUPERVISOR', daysAgoIso(1)],
    ['auditor.demo@plexus.com', cfg.clientId, 'PLT-MTY', 'AUDITOR', daysAgoIso(2)],
    ['tecnico.capa@plexus.com', cfg.clientId, 'PLT-MTY', 'TECNICO_CAPA', daysAgoIso(1)]
  ]);

  summary.AI_Knowledge_SOPs = appendSeedRows_(ss, 'AI_Knowledge_SOPs', [
    ['SOP-EPA-001', 'Instructivo Mantenimiento Carros Conductivos EPA', '4.2', 'CARRITO_CONDUCTIVO', 'Limpiar semanalmente ruedas conductivas y cadena de arrastre con limpiador libre de silicón. Rango objetivo Rtt/Rtg < 1.0 x 10^9 Ω según ANSI/ESD S20.20.', now.toISOString()],
    ['SOP-EPA-002', 'Procedimiento Calibración Tapetes Disipativos SMT', '3.1', 'TAPETE_ESD', 'Verificar resistencia punto a punto (Rtt) entre 1.0 x 10^6 y 1.0 x 10^9 Ω con electrodos de 2.27 kg (5 lb) a 10V/100V.', now.toISOString()],
    ['SOP-ION-003', 'Limpieza de Emisores en Ionizadores de Barra', '2.4', 'IONIZADOR', 'Limpiar agujas emisoras cada 15 días con hisopo libre de pelusa; validar offset menor a +/- 35 V con monitor de placa cargada.', now.toISOString()]
  ]);

  summary.Config_IA = appendSeedRows_(ss, 'Config_IA', [[
    'COPILOT_MODE',
    'FREE_TIER_CASCADE',
    now.toISOString()
  ]]);

  summary.DB_IA_Logs = appendSeedRows_(ss, 'DB_IA_Logs', [[
    'LOG-DEMO-01',
    daysAgoIso(1),
    cfg.adminEmail,
    'Planta Monterrey EPA | Respaldo Local Determinístico',
    '¿Por qué falló mi equipo del id 1?',
    'El activo ESD-0001 (Carrito Conductivo · B2 Azteca) falló en AUD-DEMO-02 con Rtt = 2.4 x 10^10 Ω (> 10^9 Ω). Revisar limpieza de ruedas y cadena de arrastre.',
    'ESD-0001, Carrito, Rtt',
    'Neutral'
  ]]);

  return summary;
}

/**
 * 🚀 AUTO-APROVISIONAMIENTO DE ENTORNO AISLADO (PREVIEW / SANDBOX / PRODUCCIÓN)
 * Crea un Google Spreadsheet nuevo, construye las 18 hojas exactas, guarda SS_ID y
 * EVIDENCE_FOLDER_ID en PropertiesService, y siembra datos en modo CLEAN o DEMO.
 */
function provisionFreshEnvironment(options) {
  const opts = (options && typeof options === 'object') ? options : {};
  assertProvisionAuthorized_(opts.bootstrapToken);

  const props = PropertiesService.getScriptProperties();
  if (!opts.forceReprovision) {
    if (props.getProperty('ENV_LOCK_PRODUCTION') === 'TRUE') {
      throw new Error('Operación bloqueada en proyecto productivo (ENV_LOCK_PRODUCTION=TRUE). Usa scripts/provision-preview.ps1 para clonar un proyecto aislado.');
    }
    try {
      const boundSs = SpreadsheetApp.getActiveSpreadsheet();
      if (boundSs) {
        throw new Error('Este script está vinculado a un Spreadsheet existente (' + boundSs.getId() + '). Usa scripts/provision-preview.ps1 para crear un entorno aislado.');
      }
    } catch (e) {
      if (String(e.message || '').includes('Spreadsheet existente')) throw e;
    }
  }

  const modeRaw = String(opts.mode || 'CLEAN').trim().toUpperCase();
  const mode = (modeRaw === 'DEMO') ? 'DEMO' : 'CLEAN';
  const envName = String(opts.envName || (mode === 'DEMO' ? 'SANDBOX-DEMO' : 'PROD-CLEAN')).trim().replace(/[^A-Za-z0-9_-]/g, '-');
  const ownerEmail = String(
    opts.adminEmail ||
    Session.getEffectiveUser().getEmail() ||
    Session.getActiveUser().getEmail() ||
    'admin@esd-control.local'
  ).trim().toLowerCase();

  const cfg = {
    mode: mode,
    envName: envName,
    orgName: String(opts.orgName || (mode === 'DEMO' ? 'Plexus Electronics Demo' : 'Nueva Organización ESD')).trim(),
    clientId: String(opts.clientId || (mode === 'DEMO' ? 'TNT-DEMO-01' : 'TNT-' + envName)).trim(),
    appTitle: String(opts.appTitle || 'ESD Control').trim(),
    primaryColor: String(opts.primaryColor || '#1e40af').trim(),
    secondaryColor: String(opts.secondaryColor || '#1e3a8a').trim(),
    adminEmail: ownerEmail
  };

  // 1. Crear Spreadsheet aislado
  const newSs = SpreadsheetApp.create(`ESD Control [${cfg.envName}] - DB (${cfg.mode})`);
  const newSsId = newSs.getId();
  const newSsUrl = newSs.getUrl();

  // 2. Persistir SS_ID inmediatamente en ScriptProperties (cero hardcode)
  props.setProperties({
    SS_ID: newSsId,
    ENV_MODE: cfg.mode,
    ENV_NAME: cfg.envName,
    PROVISIONED_AT: new Date().toISOString()
  });

  // 3. Crear las 18 pestañas con encabezados exactos y limpiar hoja inicial vacía
  setupSaaS_Database(newSs, true);
  ['Sheet1', 'Hoja 1', 'Hoja1'].forEach(defaultName => {
    const defSh = newSs.getSheetByName(defaultName);
    if (defSh && newSs.getSheets().length > 1) {
      try { newSs.deleteSheet(defSh); } catch (e) {}
    }
  });

  // 4. Crear carpeta de evidencias en Drive aislada para este entorno
  let evidenceFolderId = '';
  if (opts.createDriveFolder !== false) {
    try {
      const folderName = `${SYS_CONFIG.DEFAULT_EVIDENCE_FOLDER || 'EVIDENCIAS_REPARACION_ESD'}_${cfg.envName}`;
      const folder = DriveApp.createFolder(folderName);
      evidenceFolderId = folder.getId();
      props.setProperty('EVIDENCE_FOLDER_ID', evidenceFolderId);
    } catch (e) {
      evidenceFolderId = '';
    }
  }

  // 5. Sembrar datos según modo elegido
  const seededCounts = (cfg.mode === 'DEMO')
    ? seedDemoEnvironment_(newSs, cfg)
    : seedCleanEnvironment_(newSs, cfg);

  // 6. Invalidar caché y registrar trazabilidad
  try { CacheService.getScriptCache().remove('ESD_SYNC_STATE'); } catch (e) {}
  touchSyncVersion_('PROVISION', cfg.mode);
  logAuditTrail_('SISTEMA', 'PROVISION_ENVIRONMENT', {
    mode: cfg.mode,
    envName: cfg.envName,
    spreadsheetId: newSsId,
    evidenceFolderId: evidenceFolderId,
    adminEmail: cfg.adminEmail
  });

  return {
    success: true,
    mode: cfg.mode,
    envName: cfg.envName,
    spreadsheetId: newSsId,
    spreadsheetUrl: newSsUrl,
    evidenceFolderId: evidenceFolderId,
    adminEmail: cfg.adminEmail,
    tablesCount: getSaaSDatabaseSchema_().length,
    seededCounts: seededCounts
  };
}

/** Atajo de 1 clic desde el editor de Apps Script: Entorno Demo con datos semilla */
function provisionDemoSandbox() {
  return provisionFreshEnvironment({ mode: 'DEMO', envName: 'DEMO-VENTAS' });
}

/** Atajo de 1 clic desde el editor de Apps Script: Entorno Limpio para Producción */
function provisionCleanProduction() {
  return provisionFreshEnvironment({ mode: 'CLEAN', envName: 'PROD-NUEVO' });
}

/**
 * 🛟 RECUPERACIÓN 1-CLIC: Restaura el apuntador del proyecto hacia la BD original de Producción
 * (Spreadsheet contenedor o SYS_CONFIG.DEFAULT_SS_ID) eliminando los overrides SS_ID/EVIDENCE_FOLDER_ID
 * dejados por provisionFreshEnvironment, e invalida CacheService.
 */
function restoreDefaultProductionBinding() {
  assertProvisionAuthorized_();
  const props = PropertiesService.getScriptProperties();
  const previousSsId = props.getProperty('SS_ID') || '';
  const previousMode = props.getProperty('ENV_MODE') || '';

  ['SS_ID', 'EVIDENCE_FOLDER_ID', 'ENV_MODE', 'ENV_NAME', 'PROVISIONED_AT'].forEach(k => {
    try { props.deleteProperty(k); } catch (e) {}
  });
  // Protege este proyecto productivo contra ejecuciones accidentales futuras de provisionDemoSandbox/Clean
  props.setProperty('ENV_LOCK_PRODUCTION', 'TRUE');

  try { CacheService.getScriptCache().remove('ESD_SYNC_STATE'); } catch (e) {}
  if (typeof invalidateWorkspaceCache_ === 'function') {
    invalidateWorkspaceCache_();
  }
  if (typeof touchSyncVersion_ === 'function') {
    touchSyncVersion_('SISTEMA', 'RESTORE_PROD_BINDING');
  }

  const restoredSs = getDb();
  return {
    success: true,
    message: 'Vínculo restaurado a la Base de Datos de Producción y bloqueado contra sobre-escrituras accidentales.',
    previousOverrideSsId: previousSsId,
    previousMode: previousMode,
    activeSpreadsheetId: restoredSs.getId(),
    activeSpreadsheetName: restoredSs.getName()
  };
}
