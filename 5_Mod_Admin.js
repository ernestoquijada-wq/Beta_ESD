// ==========================================
// 🛡️ MÓDULO 5: ADMIN Y DATAHUB
// Backend: Usuarios, Roles y Exportación ETL
// ==========================================

const ADMIN_AUDIT_SUMMARY_BUILDERS_ = {
  EXPORTAR_REPORTE_ETL: (det) =>
    `Sábana ETL exportada (${det.filas !== undefined ? det.filas : 0} registros) • Fuente: ${det.dataset || 'MASTER_EAV_PIVOT'} • Destino: ${det.destino || 'GOOGLE_SHEET'}`,
  EMITIR_CERTIFICADO_ESD: (det) =>
    `Expediente segmentado (${det.formato || 'SHEETS'}) • Folio: ${det.folio || 'S/F'} • Estación: ${det.id_activo || 'N/A'} • Alcance: ${det.alcance || 'LAST_90_DAYS'}`,
  EXPORTAR_EXPEDIENTE_SEGMENTADO: (det) =>
    `Expediente segmentado (${det.formato || 'SHEETS'}) • Folio: ${det.folio || 'S/F'} • Estación: ${det.id_activo || 'N/A'} • Alcance: ${det.alcance || 'LAST_90_DAYS'}`,
  CREAR_REGISTRO: (det) => `Catálogo/Tabla: ${det.tabla || 'BD'} • ID Registro: ${det.id || 'N/A'}`,
  ACTUALIZAR_REGISTRO: (det) => `Catálogo/Tabla: ${det.tabla || 'BD'} • ID Registro: ${det.id || 'N/A'}`,
  ELIMINAR_REGISTRO: (det) => `Catálogo/Tabla: ${det.tabla || 'BD'} • ID Registro: ${det.id || 'N/A'}`,
  RESOLVER_TICKET: (det) =>
    `Ticket CAPA ${det.id_ticket || ''} resuelto en estación ${det.id_activo || ''} (${det.evidencias || 0} evidencias adjuntas)`,
  UBICAR_ESTACION: (det) =>
    `Ubicación CAD 2D actualizada (${det.coord_x !== undefined ? det.coord_x : 0}%, ${det.coord_y !== undefined ? det.coord_y : 0}%) • Área: ${det.id_area_auto || 'SIN_CAMBIO'}`,
  GUARDAR_LAYOUT_ZONAS: (det) =>
    `Layout espacial guardado para planta ${det.id_planta || 'GLOBAL'} (${det.zonas_count !== undefined ? det.zonas_count : 0} zonas poligonales)`,
  CREAR_PREGUNTA: (det) => `Parámetro normativo ${det.id_pregunta || ''}${det.tipo ? ' • Formato: ' + det.tipo : ''}`,
  ACTUALIZAR_PREGUNTA: (det) => `Parámetro normativo ${det.id_pregunta || ''}${det.tipo ? ' • Formato: ' + det.tipo : ''}`,
  ELIMINAR_PREGUNTA: (det) => `Parámetro normativo ${det.id_pregunta || ''}${det.tipo ? ' • Formato: ' + det.tipo : ''}`,
  CREAR_FORMULARIO: (det) => `Protocolo ${det.id_formulario || ''} actualizado (${det.metricas !== undefined ? det.metricas : 0} métricas vinculadas)`,
  ACTUALIZAR_FORMULARIO: (det) => `Protocolo ${det.id_formulario || ''} actualizado (${det.metricas !== undefined ? det.metricas : 0} métricas vinculadas)`,
  CREAR_USUARIO: (det) => `Cuenta ${det.email_objetivo || ''} asignada a rol ${det.rol || ''} • Alcance: ${det.id_planta || 'GLOBAL'}`,
  ACTUALIZAR_USUARIO: (det) => `Cuenta ${det.email_objetivo || ''} asignada a rol ${det.rol || ''} • Alcance: ${det.id_planta || 'GLOBAL'}`,
  ACTUALIZAR_TEMA: (det) => `Configuración corporativa/BI sincronizada (${det.nombre_app || 'PLEXUS'} • Color primario: ${det.color || '#005565'})`,
  REGISTRAR_AUDITORIA: (det) => `Evaluación ejecutada (${det.id_auditoria || ''}) en estación ${det.id_activo || ''} • Dictamen: ${det.dictamen || ''} (${det.modo || 'AUDITORIA'})`
};

function formatAdminAuditSummary_(accion, det, rawDetalle) {
  const builder = ADMIN_AUDIT_SUMMARY_BUILDERS_[accion];
  if (builder) return builder(det);
  const pares = Object.keys(det)
    .filter(k => k !== 'url')
    .map(k => `${k}: ${typeof det[k] === 'object' ? JSON.stringify(det[k]) : det[k]}`);
  return pares.length > 0 ? pares.join(' • ') : (rawDetalle || 'Operación registrada en bitácora inmutable.');
}

function loadAdminUsersAndCatalogs_(ss, clean) {
  const shUsers = ss.getSheetByName('Seguridad_Usuarios');
  const dataUsers = shUsers && shUsers.getLastRow() > 1 ? shUsers.getDataRange().getValues() : [];
  const usuarios = dataUsers.slice(1).map(row => ({
    email: clean(row[0]),
    id_cliente: clean(row[1]),
    id_planta: clean(row[2]),
    rol_asignado: clean(row[3]),
    ultimo_acceso: clean(row[4])
  }));

  const shRoles = ss.getSheetByName('Seguridad_Roles');
  const dataRoles = shRoles && shRoles.getLastRow() > 1 ? shRoles.getDataRange().getValues() : [];
  let roles = dataRoles.slice(1).map(r => clean(r[0])).filter(Boolean).map(nombre_rol => ({ nombre_rol }));
  if (roles.length === 0) roles = Object.keys(SYS_CONFIG.ROLES).map(r => ({ nombre_rol: r }));

  const shPlantas = ss.getSheetByName('Cat_Plantas');
  const dataPlantas = shPlantas && shPlantas.getLastRow() > 1 ? shPlantas.getDataRange().getValues() : [];
  const plantas = dataPlantas.slice(1).map(r => ({ id_planta: clean(r[0]), nombre_planta: clean(r[2]) }));

  return { usuarios, roles, plantas };
}

function loadAdminAuditTrail_(ss, clean) {
  const shAudit = ss.getSheetByName('DB_Audit_Trail');
  if (!shAudit || shAudit.getLastRow() <= 1) return [];

  const dataAudit = shAudit.getDataRange().getValues();
  const startRow = Math.max(1, dataAudit.length - 120);
  const auditLogs = [];

  for (let i = dataAudit.length - 1; i >= startRow; i--) {
    const idLog = clean(dataAudit[i][0]) || ('TRL-' + i);
    const rawFecha = dataAudit[i][1];
    const fechaIso = (rawFecha instanceof Date) ? rawFecha.toISOString() : clean(rawFecha);
    const modulo = clean(dataAudit[i][3]) || 'SISTEMA';
    const accion = clean(dataAudit[i][4]) || 'EVENTO';
    const rawDetalle = clean(dataAudit[i][5]);

    let det = {};
    if (rawDetalle) {
      try { det = JSON.parse(rawDetalle); } catch (err) { det = { nota: rawDetalle }; }
    }

    const actorEmail = clean(dataAudit[i][2]) || clean(det.usuario) || clean(det.email_objetivo) || 'sistema@corporativo.com';
    const entidadId = clean(
      det.id_activo || det.id_ticket || det.id_auditoria || det.id || det.id_pregunta ||
      det.id_formulario || det.folio || det.email_objetivo || det.id_planta || det.tabla || det.dataset || idLog
    );

    auditLogs.push({
      id_evento: idLog,
      id_log: idLog,
      timestamp: fechaIso,
      fecha: fechaIso,
      actor_email: actorEmail,
      usuario: actorEmail,
      modulo: modulo,
      accion: accion,
      entidad_id: entidadId,
      resumen_cambio: formatAdminAuditSummary_(accion, det, rawDetalle),
      url_recurso: clean(det.url || ''),
      detalle: rawDetalle,
      detalle_obj: det
    });
  }
  return auditLogs;
}

function loadAdminEtlCatalog_(ss, clean) {
  const shPreg = ss.getSheetByName('Cat_Preguntas');
  const dataPreg = shPreg && shPreg.getLastRow() > 1 ? shPreg.getDataRange().getValues() : [];
  const dynamicQuestions = [];
  for (let i = 1; i < dataPreg.length; i++) {
    const qId = clean(dataPreg[i][0]);
    if (!qId) continue;
    let qCfg = {};
    if (dataPreg[i].length > 5 && clean(dataPreg[i][5])) {
      try { qCfg = JSON.parse(clean(dataPreg[i][5])); } catch (e) {}
    }
    dynamicQuestions.push({
      id_pregunta: qId,
      enunciado: clean(dataPreg[i][1]) || qId,
      tipo_respuesta: clean(dataPreg[i][2]) || 'TEXT',
      requerido: String(dataPreg[i][3]).toUpperCase() === 'TRUE',
      unidad: clean(qCfg.unit || '')
    });
  }

  const sheetLabelsMap = {
    'DB_Auditorias': 'Auditorías y Evaluaciones (DB_Auditorias + EAV)',
    'DB_Activos': 'Inventario de Activos ESD (DB_Activos)',
    'DB_Tickets': 'Incidencias y Tickets CAPA (DB_Tickets)',
    'DB_Audit_Trail': 'Bitácora Normativa ISO/ANSI (DB_Audit_Trail)',
    'Cat_Areas': 'Catálogo de Áreas y Celdas EPA (Cat_Areas)',
    'Cat_Plantas': 'Catálogo de Plantas (Cat_Plantas)',
    'Cat_Formularios': 'Protocolos y Checklists (Cat_Formularios)',
    'Cat_Preguntas': 'Parámetros Normativos (Cat_Preguntas)'
  };
  const excludedSystemSheets = new Set(['Seguridad_Usuarios', 'Seguridad_Roles', 'Cat_Clientes', 'Rel_Form_Preguntas', 'DB_Respuestas', 'DB_IA_Logs']);
  const discoveredEntities = [];

  ss.getSheets().forEach(shItem => {
    const shName = shItem.getName();
    if (excludedSystemSheets.has(shName) || shItem.getLastColumn() < 1) return;
    const headerRow = shItem.getRange(1, 1, 1, shItem.getLastColumn()).getValues()[0];
    const cols = headerRow.map((h, c) => {
      const rawKey = clean(h) || ('col_' + (c + 1));
      const label = rawKey.replace(/_/g, ' ').toUpperCase();
      return { key: rawKey, label, alias: label, enabled: true };
    });
    discoveredEntities.push({
      entity_id: shName,
      label: sheetLabelsMap[shName] || `Módulo Dinámico (${shName})`,
      row_count: Math.max(0, shItem.getLastRow() - 1),
      columns: cols
    });
  });

  const countRows = (name) => {
    const s = ss.getSheetByName(name);
    return s && s.getLastRow() > 1 ? s.getLastRow() - 1 : 0;
  };

  return {
    dynamicQuestions,
    entities: discoveredEntities,
    stats: {
      auditorias: countRows('DB_Auditorias'),
      respuestas: countRows('DB_Respuestas'),
      activos: countRows('DB_Activos'),
      tickets: countRows('DB_Tickets'),
      preguntas: dynamicQuestions.length,
      audit_logs: countRows('DB_Audit_Trail')
    }
  };
}

function getAdminData() {
  try {
    requireRole_(['ADMIN']);
    const ss = getDb();
    const clean = (v) => (v === null || v === undefined) ? "" : String(v).trim();
    const { usuarios, roles, plantas } = loadAdminUsersAndCatalogs_(ss, clean);
    const auditLogs = loadAdminAuditTrail_(ss, clean);
    const etlCatalog = loadAdminEtlCatalog_(ss, clean);
    return { success: true, usuarios, roles, plantas, auditLogs, etlCatalog };
  } catch (e) { return { success: false, error: e.message }; }
}

function saveUser(userObj) {
  let lock = null;
  try {
    const session = requireRole_(['ADMIN']);
    if (typeof assertSubscriptionWritable_ === 'function') assertSubscriptionWritable_(session);
    lock = acquireLock_(10000);
    const ss = getDb();
    const sh = ss.getSheetByName('Seguridad_Usuarios');
    const data = sh.getDataRange().getValues();
    
    const targetEmail = String(userObj.email || '').trim().toLowerCase();
    if (!targetEmail || !targetEmail.includes('@')) {
      throw new Error("Correo electrónico inválido.");
    }
    const rolAsignado = String(userObj.rol_asignado || 'AUDITOR').trim().toUpperCase();
    const isControlPlane = session.plane === 'CONTROL' || session.rol === 'SAAS_OWNER';
    const controlPlaneRoles = ['SAAS_OWNER', 'SAAS_CS_ANALYST', 'SAAS_SUPPORT'];
    if (!isControlPlane && controlPlaneRoles.includes(rolAsignado)) {
      throw new Error(`Acceso Denegado: Solo SAAS_OWNER puede asignar el rol ${rolAsignado}.`);
    }

    const callerTenant = String(session.tenant_id || session.id_cliente || '').trim();
    const requestedClient = String(userObj.id_cliente || '').trim();
    if (!isControlPlane && requestedClient && callerTenant && requestedClient !== callerTenant) {
      throw new Error(`Acceso Denegado: No puedes asignar usuarios al tenant ${requestedClient}.`);
    }
    const effectiveClient = isControlPlane ? (requestedClient || callerTenant || 'GLOBAL') : callerTenant;

    let updated = false;

    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]).trim().toLowerCase() === targetEmail) {
        sh.getRange(i + 1, 2, 1, 3).setValues([sanitizeRow_([
          effectiveClient,
          userObj.id_planta || "",
          rolAsignado
        ])]);
        updated = true;
        break;
      }
    }

    if (!updated) {
      sh.appendRow(sanitizeRow_([
        targetEmail,
        effectiveClient,
        userObj.id_planta || "",
        rolAsignado,
        "NUNCA"
      ]));
    }

    logAuditTrail_('ADMIN', updated ? 'ACTUALIZAR_USUARIO' : 'CREAR_USUARIO', {
      email_objetivo: targetEmail,
      rol: rolAsignado,
      id_planta: userObj.id_planta || 'GLOBAL'
    });

    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  } finally {
    if (lock) lock.releaseLock();
  }
}

/**
 * 🔄 MOTOR DATAHUB & PIPELINE ETL CONFIGURABLE, DINÁMICO Y ESCALABLE
 * Soporta:
 * - Datasets dinámicos: MASTER_EAV_PIVOT, ASSETS_INVENTORY, CAPA_TICKETS, AUDIT_TRAIL_ISO
 * - Cruces relacionales (JOINs con DB_Activos, Cat_Areas, Cat_Plantas, DB_Tickets)
 * - Formateo de Notación Científica configurable (1.5E6, Decimal expandido, 1.5 × 10^6, Columnas divididas)
 * - Mapeo de columnas, Alias personalizados, filtros por fecha/planta/dictamen y Vista Previa en Vivo
 */
function parseEtlRuntimeConfig_(etlConfig, clean) {
  const cfg = (etlConfig && typeof etlConfig === 'object') ? etlConfig : {};
  const datasetType = clean(cfg.active_dataset || 'MASTER_EAV_PIVOT').toUpperCase();
  const destination = clean(cfg.output_destination || 'GOOGLE_SHEET').toUpperCase();
  const nullPlaceholder = cfg.null_placeholder !== undefined ? String(cfg.null_placeholder) : 'N/A';
  const dateFormatMode = clean(cfg.date_format || 'ISO_LOCAL').toUpperCase();
  const filters = cfg.filters || {};
  const filterPeriod = clean(filters.period || 'TODO').toUpperCase();
  const filterPlant = clean(filters.id_planta || 'TODAS');
  const filterDictamen = clean(filters.dictamen || 'TODOS').toUpperCase();
  const filterDateFrom = clean(filters.date_from || '');
  const filterDateTo = clean(filters.date_to || '');
  const tz = Session.getScriptTimeZone();

  const formatDateValue = (rawVal) => {
    if (!rawVal) return nullPlaceholder;
    const d = (rawVal instanceof Date) ? rawVal : new Date(rawVal);
    if (isNaN(d.getTime())) return clean(rawVal) || nullPlaceholder;
    if (dateFormatMode === 'DATE_ONLY') return Utilities.formatDate(d, tz, 'yyyy-MM-dd');
    if (dateFormatMode === 'LATAM') return Utilities.formatDate(d, tz, 'dd/MM/yyyy HH:mm');
    return Utilities.formatDate(d, tz, 'yyyy-MM-dd HH:mm');
  };

  const matchesDateFilter = (rawVal) => {
    if (filterPeriod === 'TODO') return true;
    if (!rawVal) return false;
    const d = (rawVal instanceof Date) ? rawVal : new Date(rawVal);
    if (isNaN(d.getTime())) return true;
    const now = new Date();
    const dateStr = Utilities.formatDate(d, tz, 'yyyy-MM-dd');
    const todayStr = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
    if (filterPeriod === 'HOY') return dateStr === todayStr;
    if (filterPeriod === '7D') return ((now.getTime() - d.getTime()) / 86400000) <= 7;
    if (filterPeriod === '30D') return ((now.getTime() - d.getTime()) / 86400000) <= 30;
    if (filterPeriod === 'MES') return dateStr.substring(0, 7) === todayStr.substring(0, 7);
    if (filterPeriod === 'RANGO') {
      if (filterDateFrom && dateStr < filterDateFrom) return false;
      if (filterDateTo && dateStr > filterDateTo) return false;
    }
    return true;
  };

  const matchesPlantFilter = (meta) => {
    if (filterPlant === 'TODAS' || filterPlant === '') return true;
    return meta.id_planta === filterPlant || meta.planta_nombre === filterPlant;
  };

  const resolveActiveCols = (defaultCols) => {
    if (!Array.isArray(cfg.base_columns) || cfg.base_columns.length === 0) return defaultCols;
    const validKeys = new Set(defaultCols.map(c => c.key));
    const filtered = cfg.base_columns.filter(c => c && c.enabled !== false && validKeys.has(c.key));
    return filtered.length > 0 ? filtered : defaultCols;
  };

  return {
    cfg,
    datasetType,
    destination,
    isPreviewOnly: cfg.mode === 'PREVIEW' || destination === 'CSV_DOWNLOAD' || destination === 'JSON_DOWNLOAD',
    sciFormat: clean(cfg.scientific_format || 'SCIENTIFIC_E').toUpperCase(),
    nullPlaceholder,
    headerBgColor: /^#[0-9A-Fa-f]{6}$/.test(clean(cfg.sheet_header_color)) ? clean(cfg.sheet_header_color) : '#005565',
    filterDictamen,
    joins: cfg.joins || { include_asset_metadata: true, include_capa_summary: true, include_evaluation_result: false },
    tz,
    formatDateValue,
    matchesDateFilter,
    matchesPlantFilter,
    resolveActiveCols
  };
}

function loadEtlReferenceMaps_(ss, clean) {
  const readSheet = (name) => {
    const sh = ss.getSheetByName(name);
    return sh && sh.getLastRow() > 1 ? sh.getDataRange().getValues() : [];
  };

  const dataPlantas = readSheet('Cat_Plantas');
  const mapPlantas = {};
  for (let i = 1; i < dataPlantas.length; i++) {
    mapPlantas[clean(dataPlantas[i][0])] = clean(dataPlantas[i][2]) || clean(dataPlantas[i][0]);
  }

  const dataAreas = readSheet('Cat_Areas');
  const mapAreas = {};
  for (let i = 1; i < dataAreas.length; i++) {
    const idPlanta = clean(dataAreas[i][1]);
    mapAreas[clean(dataAreas[i][0])] = {
      id_area: clean(dataAreas[i][0]),
      id_planta: idPlanta,
      nombre_planta: mapPlantas[idPlanta] || idPlanta || 'Global',
      nombre_area: clean(dataAreas[i][2]) || clean(dataAreas[i][0]),
      frecuencia_dias: Number.isFinite(Number(dataAreas[i][3])) && Number(dataAreas[i][3]) > 0 ? Number(dataAreas[i][3]) : 30
    };
  }

  const dataActivos = readSheet('DB_Activos');
  const mapActivos = {};
  for (let i = 1; i < dataActivos.length; i++) {
    const idAct = clean(dataActivos[i][0]);
    const idArea = clean(dataActivos[i][1]);
    const areaInfo = mapAreas[idArea] || { id_planta: 'GLOBAL', nombre_planta: 'Global', nombre_area: idArea || 'Sin Área', frecuencia_dias: 30 };
    mapActivos[idAct] = {
      id_activo: idAct,
      id_area: idArea,
      area_nombre: areaInfo.nombre_area,
      id_planta: areaInfo.id_planta,
      planta_nombre: areaInfo.nombre_planta,
      id_formulario: clean(dataActivos[i][2]),
      descripcion: clean(dataActivos[i][3]) || idAct,
      estado_bd: clean(dataActivos[i][4]) || 'ACTIVO'
    };
  }

  const dataTickets = readSheet('DB_Tickets');
  const ticketsByAudit = {};
  const ticketsByAsset = {};
  for (let i = 1; i < dataTickets.length; i++) {
    const tId = clean(dataTickets[i][0]);
    const tAsset = clean(dataTickets[i][1]);
    const tAud = clean(dataTickets[i][2]);
    let tJson = {};
    if (dataTickets[i][5]) {
      try { tJson = JSON.parse(clean(dataTickets[i][5])); } catch (e) {}
    }
    const tObj = {
      id_ticket: tId,
      id_activo: tAsset,
      id_auditoria: tAud,
      fecha: dataTickets[i][3],
      estado: clean(dataTickets[i][4]) || 'ABIERTO',
      notas: clean(tJson.notas || ''),
      causa_raiz: clean(tJson.causa_raiz || ''),
      acciones: clean(tJson.accion_correctiva || tJson.acciones || '')
    };
    if (tAud) ticketsByAudit[tAud] = tObj;
    if (tAsset) {
      if (!ticketsByAsset[tAsset]) ticketsByAsset[tAsset] = [];
      ticketsByAsset[tAsset].push(tObj);
    }
  }

  return { dataActivos, mapActivos, dataTickets, ticketsByAudit, ticketsByAsset };
}

function formatEtlScientificValue_(valPrin, valSec, sciFormat, unidad, nullPlaceholder) {
  const hasExp = valSec !== null && valSec !== undefined && String(valSec).trim() !== '';
  let valorFinal = valPrin;
  if (hasExp) {
    const numMant = Number(valPrin);
    const numExp = Number(valSec);
    if (sciFormat === 'DECIMAL_NUMBER' && !isNaN(numMant) && !isNaN(numExp)) {
      valorFinal = numMant * Math.pow(10, numExp);
    } else if (sciFormat === 'HUMAN_POW') {
      valorFinal = `${valPrin} × 10^${valSec}${unidad ? ' ' + unidad : ''}`;
    } else {
      valorFinal = `${valPrin}E${valSec}`;
    }
  }
  return (valorFinal !== null && valorFinal !== undefined && String(valorFinal).trim() !== '') ? valorFinal : nullPlaceholder;
}

function buildEtlPivotResponses_(ss, ctx, clean) {
  const shResp = ss.getSheetByName('DB_Respuestas');
  const shPreg = ss.getSheetByName('Cat_Preguntas');
  const dataRespuestas = shResp && shResp.getLastRow() > 1 ? shResp.getDataRange().getValues() : [];
  const dataPreguntas = shPreg && shPreg.getLastRow() > 1 ? shPreg.getDataRange().getValues() : [];

  const mapPreguntas = {};
  for (let i = 1; i < dataPreguntas.length; i++) {
    const qId = clean(dataPreguntas[i][0]);
    if (!qId) continue;
    let qCfg = {};
    if (dataPreguntas[i].length > 5 && clean(dataPreguntas[i][5])) {
      try { qCfg = JSON.parse(clean(dataPreguntas[i][5])); } catch (e) {}
    }
    mapPreguntas[qId] = {
      id_pregunta: qId,
      enunciado: clean(dataPreguntas[i][1]) || qId,
      unidad: clean(qCfg.unit || '')
    };
  }

  const autoIncludeAll = ctx.cfg.auto_include_all_questions !== false;
  const selectedQSet = new Set(Array.isArray(ctx.cfg.selected_question_ids) ? ctx.cfg.selected_question_ids : []);
  const pivoteRespuestas = {};
  const columnasSet = new Set();

  for (let i = 1; i < dataRespuestas.length; i++) {
    const idAud = clean(dataRespuestas[i][1]);
    const idPreg = clean(dataRespuestas[i][2]);
    if (!autoIncludeAll && selectedQSet.size > 0 && !selectedQSet.has(idPreg)) continue;

    const iteracion = Number(dataRespuestas[i][3]) || 1;
    const valPrin = dataRespuestas[i][4];
    const valSec = dataRespuestas[i][5];
    const resEval = clean(dataRespuestas[i][6]);
    const pInfo = mapPreguntas[idPreg] || { enunciado: idPreg, unidad: '' };
    const baseColName = iteracion > 1 ? `${pInfo.enunciado} (Punto ${iteracion})` : pInfo.enunciado;

    if (!pivoteRespuestas[idAud]) pivoteRespuestas[idAud] = {};
    const hasExp = valSec !== null && valSec !== undefined && String(valSec).trim() !== '';

    if (hasExp && ctx.sciFormat === 'SPLIT_MANTISSA_EXP') {
      const colMant = `${baseColName} [Mantisa]`;
      const colExp = `${baseColName} [Exponente]`;
      columnasSet.add(colMant);
      columnasSet.add(colExp);
      pivoteRespuestas[idAud][colMant] = valPrin;
      pivoteRespuestas[idAud][colExp] = valSec;
    } else {
      columnasSet.add(baseColName);
      pivoteRespuestas[idAud][baseColName] = formatEtlScientificValue_(valPrin, valSec, ctx.sciFormat, pInfo.unidad, ctx.nullPlaceholder);
    }

    if (ctx.joins.include_evaluation_result) {
      const colEval = `${baseColName} [Dictamen]`;
      columnasSet.add(colEval);
      pivoteRespuestas[idAud][colEval] = resEval || 'OK';
    }
  }

  if (columnasSet.size === 0) {
    Object.values(mapPreguntas).forEach(q => {
      if (autoIncludeAll || selectedQSet.has(q.id_pregunta)) columnasSet.add(q.enunciado);
    });
  }

  return { pivoteRespuestas, columnasDinamicas: Array.from(columnasSet).sort() };
}

function buildEtlMasterEavDataset_(ss, ctx, refs, clean) {
  const shAud = ss.getSheetByName('DB_Auditorias');
  const dataAuditorias = shAud && shAud.getLastRow() > 1 ? shAud.getDataRange().getValues() : [];
  const { pivoteRespuestas, columnasDinamicas } = buildEtlPivotResponses_(ss, ctx, clean);

  const defaultBaseColumns = [
    { key: 'id_auditoria', label: 'ID Auditoría', alias: 'ID Auditoría', enabled: true },
    { key: 'id_activo', label: 'ID Activo', alias: 'ID Activo', enabled: true },
    { key: 'descripcion_activo', label: 'Descripción Estación', alias: 'Descripción Estación', enabled: !!ctx.joins.include_asset_metadata },
    { key: 'planta', label: 'Planta', alias: 'Planta', enabled: !!ctx.joins.include_asset_metadata },
    { key: 'area', label: 'Área / Celda EPA', alias: 'Área / Celda EPA', enabled: !!ctx.joins.include_asset_metadata },
    { key: 'id_formulario', label: 'Protocolo ESD', alias: 'Protocolo ESD', enabled: !!ctx.joins.include_asset_metadata },
    { key: 'fecha', label: 'Fecha Auditoría', alias: 'Fecha Auditoría', enabled: true },
    { key: 'modo_ejecucion', label: 'Modalidad', alias: 'Modalidad', enabled: true },
    { key: 'auditor', label: 'Auditor / Especialista', alias: 'Auditor / Especialista', enabled: true },
    { key: 'dictamen', label: 'Dictamen Final', alias: 'Dictamen Final', enabled: true },
    { key: 'segundos_kiosco', label: 'Segundos Kiosco', alias: 'Segundos Kiosco', enabled: true },
    { key: 'id_ticket_capa', label: 'Folio Ticket CAPA', alias: 'Folio Ticket CAPA', enabled: !!ctx.joins.include_capa_summary },
    { key: 'estado_capa', label: 'Estado CAPA', alias: 'Estado CAPA', enabled: !!ctx.joins.include_capa_summary },
    { key: 'diagnostico_capa', label: 'Diagnóstico / Acción CAPA', alias: 'Diagnóstico / Acción CAPA', enabled: !!ctx.joins.include_capa_summary }
  ];

  let activeBaseCols = defaultBaseColumns.filter(c => c.enabled);
  if (Array.isArray(ctx.cfg.base_columns) && ctx.cfg.base_columns.length > 0) {
    activeBaseCols = ctx.cfg.base_columns
      .filter(c => c && c.enabled !== false)
      .map(c => ({ key: c.key, label: c.label || c.key, alias: clean(c.alias) || clean(c.label) || c.key }));
  }

  const encabezados = [...activeBaseCols.map(c => c.alias || c.label), ...columnasDinamicas];
  const filasDatos = [];
  const np = ctx.nullPlaceholder;

  for (let i = 1; i < dataAuditorias.length; i++) {
    const idAud = clean(dataAuditorias[i][0]);
    const idAct = clean(dataAuditorias[i][1]);
    const rawFecha = dataAuditorias[i][3] || dataAuditorias[i][2];
    const dictamen = clean(dataAuditorias[i][5]).toUpperCase();
    const assetMeta = refs.mapActivos[idAct] || { descripcion: np, planta_nombre: np, id_planta: 'GLOBAL', area_nombre: np, id_formulario: np };

    if (!ctx.matchesDateFilter(rawFecha) || !ctx.matchesPlantFilter(assetMeta)) continue;
    const isFail = dictamen === 'NO CUMPLE' || dictamen === 'FALLA' || dictamen === 'FAIL';
    if (ctx.filterDictamen === 'SOLO_CUMPLE' && isFail) continue;
    if (ctx.filterDictamen === 'SOLO_FALLAS' && !isFail) continue;

    const ticketMeta = refs.ticketsByAudit[idAud] || null;
    const segundos = dataAuditorias[i][6];
    const rowMap = {
      id_auditoria: idAud || np,
      id_activo: idAct || np,
      descripcion_activo: assetMeta.descripcion || np,
      planta: assetMeta.planta_nombre || np,
      area: assetMeta.area_nombre || np,
      id_formulario: assetMeta.id_formulario || np,
      fecha: ctx.formatDateValue(rawFecha),
      modo_ejecucion: clean(dataAuditorias[i][7]) || 'AUDITORIA',
      auditor: clean(dataAuditorias[i][4]) || np,
      dictamen: dictamen || np,
      segundos_kiosco: (segundos !== null && segundos !== undefined && segundos !== '') ? segundos : 0,
      id_ticket_capa: ticketMeta ? ticketMeta.id_ticket : np,
      estado_capa: ticketMeta ? ticketMeta.estado : np,
      diagnostico_capa: ticketMeta ? (ticketMeta.acciones || ticketMeta.causa_raiz || ticketMeta.notas || np) : np
    };

    const filaBase = activeBaseCols.map(c => rowMap[c.key] !== undefined ? rowMap[c.key] : np);
    const respAud = pivoteRespuestas[idAud] || {};
    const filaDinamica = columnasDinamicas.map(col => respAud[col] !== undefined ? respAud[col] : np);
    filasDatos.push(sanitizeRow_([...filaBase, ...filaDinamica]));
  }

  return { encabezados, filasDatos };
}

function buildEtlAssetsDataset_(ctx, refs, clean) {
  const activeCols = ctx.resolveActiveCols([
    { key: 'id_activo', label: 'ID Activo', alias: 'ID Activo', enabled: true },
    { key: 'descripcion_activo', label: 'Descripción Estación', alias: 'Descripción Estación', enabled: true },
    { key: 'planta', label: 'Planta', alias: 'Planta', enabled: true },
    { key: 'area', label: 'Área / Celda EPA', alias: 'Área / Celda EPA', enabled: true },
    { key: 'id_formulario', label: 'Protocolo Asignado', alias: 'Protocolo Asignado', enabled: true },
    { key: 'estado_bd', label: 'Estado Operativo', alias: 'Estado Operativo', enabled: true },
    { key: 'tickets_abiertos', label: 'Tickets CAPA Abiertos', alias: 'Tickets CAPA Abiertos', enabled: true },
    { key: 'tickets_totales', label: 'Total Tickets Históricos', alias: 'Total Tickets Históricos', enabled: true }
  ]);
  const encabezados = activeCols.map(c => clean(c.alias) || clean(c.label) || c.key);
  const filasDatos = [];
  const np = ctx.nullPlaceholder;

  for (let i = 1; i < refs.dataActivos.length; i++) {
    const idAct = clean(refs.dataActivos[i][0]);
    if (!idAct) continue;
    const meta = refs.mapActivos[idAct];
    if (!ctx.matchesPlantFilter(meta)) continue;
    const assetTickets = refs.ticketsByAsset[idAct] || [];
    const openCount = assetTickets.filter(t => t.estado === 'ABIERTO' || t.estado === 'EN_VALIDACION').length;
    const rowMap = {
      id_activo: idAct,
      descripcion_activo: meta.descripcion || np,
      planta: meta.planta_nombre || np,
      area: meta.area_nombre || np,
      id_formulario: meta.id_formulario || np,
      estado_bd: meta.estado_bd || 'ACTIVO',
      tickets_abiertos: openCount,
      tickets_totales: assetTickets.length
    };
    filasDatos.push(sanitizeRow_(activeCols.map(c => rowMap[c.key] !== undefined ? rowMap[c.key] : np)));
  }
  return { encabezados, filasDatos };
}

function buildEtlCapaDataset_(ctx, refs, clean) {
  const activeCols = ctx.resolveActiveCols([
    { key: 'id_ticket', label: 'ID Ticket CAPA', alias: 'ID Ticket CAPA', enabled: true },
    { key: 'id_activo', label: 'ID Activo', alias: 'ID Activo', enabled: true },
    { key: 'descripcion_activo', label: 'Descripción Estación', alias: 'Descripción Estación', enabled: true },
    { key: 'planta', label: 'Planta', alias: 'Planta', enabled: true },
    { key: 'area', label: 'Área / Celda EPA', alias: 'Área / Celda EPA', enabled: true },
    { key: 'id_auditoria', label: 'ID Auditoría Origen', alias: 'ID Auditoría Origen', enabled: true },
    { key: 'fecha', label: 'Fecha Apertura', alias: 'Fecha Apertura', enabled: true },
    { key: 'estado_capa', label: 'Estado CAPA', alias: 'Estado CAPA', enabled: true },
    { key: 'notas', label: 'Síntoma / Hallazgo', alias: 'Síntoma / Hallazgo', enabled: true },
    { key: 'causa_raiz', label: 'Causa Raíz (RCA)', alias: 'Causa Raíz (RCA)', enabled: true },
    { key: 'acciones', label: 'Acción Correctiva', alias: 'Acción Correctiva', enabled: true }
  ]);
  const encabezados = activeCols.map(c => clean(c.alias) || clean(c.label) || c.key);
  const filasDatos = [];
  const np = ctx.nullPlaceholder;

  for (let i = 1; i < refs.dataTickets.length; i++) {
    const tFecha = refs.dataTickets[i][3];
    if (!ctx.matchesDateFilter(tFecha)) continue;
    const tAsset = clean(refs.dataTickets[i][1]);
    const meta = refs.mapActivos[tAsset] || { descripcion: np, planta_nombre: np, id_planta: 'GLOBAL', area_nombre: np };
    if (!ctx.matchesPlantFilter(meta)) continue;

    let tJson = {};
    if (refs.dataTickets[i][5]) {
      try { tJson = JSON.parse(clean(refs.dataTickets[i][5])); } catch (e) {}
    }
    const rowMap = {
      id_ticket: clean(refs.dataTickets[i][0]) || np,
      id_activo: tAsset || np,
      descripcion_activo: meta.descripcion || np,
      planta: meta.planta_nombre || np,
      area: meta.area_nombre || np,
      id_auditoria: clean(refs.dataTickets[i][2]) || np,
      fecha: ctx.formatDateValue(tFecha),
      estado_capa: clean(refs.dataTickets[i][4]) || 'ABIERTO',
      notas: clean(tJson.notas || '') || np,
      causa_raiz: clean(tJson.causa_raiz || '') || np,
      acciones: clean(tJson.accion_correctiva || tJson.acciones || '') || np
    };
    filasDatos.push(sanitizeRow_(activeCols.map(c => rowMap[c.key] !== undefined ? rowMap[c.key] : np)));
  }
  return { encabezados, filasDatos };
}

function buildEtlAuditTrailDataset_(ss, ctx, clean) {
  const activeCols = ctx.resolveActiveCols([
    { key: 'id_log', label: 'ID Evento', alias: 'ID Evento', enabled: true },
    { key: 'fecha', label: 'Fecha / Hora', alias: 'Fecha / Hora', enabled: true },
    { key: 'usuario', label: 'Usuario Actor', alias: 'Usuario Actor', enabled: true },
    { key: 'modulo', label: 'Módulo', alias: 'Módulo', enabled: true },
    { key: 'accion', label: 'Acción Ejecutada', alias: 'Acción Ejecutada', enabled: true },
    { key: 'detalle', label: 'Detalle JSON', alias: 'Detalle JSON', enabled: true }
  ]);
  const encabezados = activeCols.map(c => clean(c.alias) || clean(c.label) || c.key);
  const filasDatos = [];
  const shAudit = ss.getSheetByName('DB_Audit_Trail');
  const dataAudit = shAudit && shAudit.getLastRow() > 1 ? shAudit.getDataRange().getValues() : [];

  for (let i = dataAudit.length - 1; i >= 1; i--) {
    if (!ctx.matchesDateFilter(dataAudit[i][1])) continue;
    const rowMap = {
      id_log: clean(dataAudit[i][0]) || ('TRL-' + i),
      fecha: ctx.formatDateValue(dataAudit[i][1]),
      usuario: clean(dataAudit[i][2]) || 'sistema@corporativo.com',
      modulo: clean(dataAudit[i][3]) || 'SISTEMA',
      accion: clean(dataAudit[i][4]) || 'EVENTO',
      detalle: clean(dataAudit[i][5]) || '{}'
    };
    filasDatos.push(sanitizeRow_(activeCols.map(c => rowMap[c.key] !== undefined ? rowMap[c.key] : ctx.nullPlaceholder)));
  }
  return { encabezados, filasDatos };
}

function buildEtlDynamicSheetDataset_(ss, ctx, clean) {
  const targetSheetName = clean(ctx.cfg.active_dataset || ctx.cfg.primary_entity || '');
  const restrictedSystemSheets = new Set(['SEGURIDAD_USUARIOS', 'CONFIG_IA', 'DB_AUDIT_TRAIL', 'CAT_CLIENTES', 'DB_IA_LOGS']);
  const callerSession = getUserSession(false);
  const isControlPlane = callerSession && (callerSession.plane === 'CONTROL' || callerSession.rol === 'SAAS_OWNER');
  if (restrictedSystemSheets.has(targetSheetName.toUpperCase()) && !isControlPlane) {
    throw new Error(`Acceso Denegado: La tabla de sistema "${targetSheetName}" está restringida al Control Plane.`);
  }

  const matchedSheet = ss.getSheets().find(s => s.getName().toUpperCase() === targetSheetName.toUpperCase());
  if (!matchedSheet) throw new Error(`La entidad o tabla "${targetSheetName}" no existe en la base de datos.`);
  const rawData = matchedSheet.getLastRow() >= 1 ? matchedSheet.getDataRange().getValues() : [];
  if (rawData.length === 0) throw new Error(`La tabla "${matchedSheet.getName()}" está vacía.`);

  const rawHeaders = rawData[0].map((h, idx) => clean(h) || ('col_' + (idx + 1)));
  const headerIdxMap = {};
  rawHeaders.forEach((h, idx) => { headerIdxMap[h] = idx; });

  const activeCols = ctx.resolveActiveCols(rawHeaders.map(h => ({ key: h, label: h, alias: h, enabled: true })));
  const encabezados = activeCols.map(c => clean(c.alias) || clean(c.label) || c.key);
  const filasDatos = [];

  for (let i = 1; i < rawData.length; i++) {
    const rowValues = activeCols.map(c => {
      const colIdx = headerIdxMap[c.key];
      const val = colIdx !== undefined ? rawData[i][colIdx] : '';
      if (val instanceof Date) return ctx.formatDateValue(val);
      return (val !== null && val !== undefined && String(val).trim() !== '') ? val : ctx.nullPlaceholder;
    });
    filasDatos.push(sanitizeRow_(rowValues));
  }
  return { encabezados, filasDatos };
}

function writeEtlResultToSheet_(ctx, encabezados, filasDatos, clean) {
  if (filasDatos.length === 0) {
    throw new Error("No existen registros que coincidan con los filtros seleccionados para exportar a Google Sheets.");
  }
  const fechaStr = Utilities.formatDate(new Date(), ctx.tz, "yyyyMMdd_HHmm");
  const prefixName = clean(ctx.cfg.report_prefix || 'Reporte_ESD_DataHub');
  const newSS = SpreadsheetApp.create(`${prefixName}_${ctx.datasetType}_${fechaStr}`);
  const sheet = newSS.getSheets()[0];
  sheet.setName(ctx.datasetType.substring(0, 28));

  const filasExportacion = [encabezados, ...filasDatos];
  sheet.getRange(1, 1, filasExportacion.length, encabezados.length).setValues(filasExportacion);
  sheet.getRange(1, 1, 1, encabezados.length).setFontWeight("bold").setBackground(ctx.headerBgColor).setFontColor("white");
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, Math.min(encabezados.length, 30));

  logAuditTrail_('DATAHUB', 'EXPORTAR_REPORTE_ETL', {
    filas: filasDatos.length,
    dataset: ctx.datasetType,
    destino: 'GOOGLE_SHEET',
    url: newSS.getUrl()
  });

  return {
    success: true,
    url: newSS.getUrl(),
    headers: encabezados,
    rows: filasDatos.slice(0, 15),
    totalRows: filasDatos.length,
    totalCols: encabezados.length
  };
}

function exportFlatReport(etlConfig) {
  try {
    requireRole_(['ADMIN', 'SUPERVISOR']);
    const ss = getDb();
    const clean = (v) => (v === null || v === undefined) ? "" : String(v).trim();
    const ctx = parseEtlRuntimeConfig_(etlConfig, clean);
    const refs = loadEtlReferenceMaps_(ss, clean);

    let result;
    if (ctx.datasetType === 'MASTER_EAV_PIVOT') {
      result = buildEtlMasterEavDataset_(ss, ctx, refs, clean);
    } else if (ctx.datasetType === 'ASSETS_INVENTORY' || ctx.datasetType === 'DB_ACTIVOS') {
      result = buildEtlAssetsDataset_(ctx, refs, clean);
    } else if (ctx.datasetType === 'CAPA_TICKETS' || ctx.datasetType === 'DB_TICKETS') {
      result = buildEtlCapaDataset_(ctx, refs, clean);
    } else if (ctx.datasetType === 'AUDIT_TRAIL_ISO' || ctx.datasetType === 'DB_AUDIT_TRAIL') {
      result = buildEtlAuditTrailDataset_(ss, ctx, clean);
    } else {
      result = buildEtlDynamicSheetDataset_(ss, ctx, clean);
    }

    const { encabezados, filasDatos } = result;
    if (ctx.isPreviewOnly) {
      const maxRows = ctx.cfg.mode === 'PREVIEW' ? 15 : 5000;
      if (ctx.cfg.mode !== 'PREVIEW') {
        logAuditTrail_('DATAHUB', 'EXPORTAR_REPORTE_ETL', { filas: filasDatos.length, dataset: ctx.datasetType, destino: ctx.destination });
      }
      return {
        success: true,
        dataset: ctx.datasetType,
        destination: ctx.destination,
        headers: encabezados,
        rows: filasDatos.slice(0, maxRows),
        totalRows: filasDatos.length,
        totalCols: encabezados.length
      };
    }

    return writeEtlResultToSheet_(ctx, encabezados, filasDatos, clean);
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function getBrandingTheme() {
  try {
    const ss = getDb();
    const sh = ss.getSheetByName('Cat_Clientes');
    
    // El Diccionario por Defecto
    const defaultUI = {
      nombre_app: "PLEXUS",
      menu: [
        { id: 'dashboard', label: 'Dashboard', icon: 'fa-chart-pie' },
        { id: 'kiosco', label: 'Modo Kiosco', icon: 'fa-bolt' },
        { id: 'estructura', label: 'Inventario Activos', icon: 'fa-boxes' },
        { id: 'calidad', label: 'Motor de Calidad', icon: 'fa-clipboard-check' },
        { id: 'capa', label: 'CAPA (Tickets)', icon: 'fa-tools' },
        { id: 'admin', label: 'Administración', icon: 'fa-cogs' }
      ],
      alertas: { ok: "RANGO ACEPTABLE (OK)", risk: "ALERTA: CERCA DEL LÍMITE", fail_up: "REPROBADO: EXCEDE LÍMITE SUPERIOR", fail_down: "REPROBADO: DEBAJO DEL LÍMITE INFERIOR" }
    };
    
    if (!sh || sh.getLastRow() <= 1) return { success: true, color_primario: '#005565', ui: defaultUI };
    
    const data = sh.getDataRange().getValues();
    const session = getUserSession(false);
    const rowIdx = findTenantClientRow_(data, session);
    if (rowIdx === -1) return { success: true, color_primario: '#005565', ui: defaultUI };
    const color = data[rowIdx][3] ? String(data[rowIdx][3]).trim() : '#005565';
    
    let ui = defaultUI;
    if (data[rowIdx][6]) { // Columna G (Configuración JSON)
      try { ui = JSON.parse(data[rowIdx][6]); } catch(e) {}
    }
    
    return { success: true, color_primario: color, ui: ui };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function saveBrandingTheme(payload) {
  let lock = null;
  try {
    const session = requireRole_(['ADMIN']);
    if (typeof assertSubscriptionWritable_ === 'function') assertSubscriptionWritable_(session);
    lock = acquireLock_(10000);
    const ss = getDb();
    let sh = ss.getSheetByName('Cat_Clientes');
    if (!sh) throw new Error("No existe la tabla Cat_Clientes.");

    const safeColor = /^#[0-9A-Fa-f]{6}$/.test(String(payload.color || '').trim()) ? String(payload.color).trim() : '#005565';
    const tenantKey = String(session.tenant_id || session.id_cliente || 'CLI-001').trim();
    const data = sh.getDataRange().getValues();
    let targetRow = -1;
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0] || '').trim().toUpperCase() === tenantKey.toUpperCase()) {
        targetRow = i + 1;
        break;
      }
    }
    if (targetRow === -1) {
      sh.appendRow(sanitizeRow_([tenantKey, tenantKey, '', safeColor, '', 'TRUE', JSON.stringify(payload.ui)]));
    } else {
      sh.getRange(targetRow, 4).setValue(safeColor);
      sh.getRange(targetRow, 7).setValue(JSON.stringify(payload.ui));
    }

    logAuditTrail_('BRANDING', 'ACTUALIZAR_TEMA', { color: safeColor, nombre_app: payload.ui ? payload.ui.nombre_app : '' });

    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  } finally {
    if (lock) lock.releaseLock();
  }
}

function getDefaultReportExportPolicy_() {
  return {
    schema_version: '1.0',
    formats_enabled: ['PDF', 'XLSX'],
    default_time_scope: 'LAST_90_DAYS',
    max_records_per_section: 50,
    allow_user_override_in_drawer: true,
    formatting: {
      scientific_notation: 'SCIENTIFIC_10N',
      include_normative_thresholds: true,
      include_digital_qr_verification: true
    },
    sections: {
      general_info: {
        enabled: true,
        order: 1,
        label: '1. Información General y Vigencia Normativa'
      },
      technical_readings: {
        enabled: true,
        order: 2,
        label: '2. Lecturas Técnicas y Telemetría Científica',
        only_out_of_spec: false
      },
      capa_resolutions: {
        enabled: true,
        order: 3,
        label: '3. Historial de Resoluciones / Tickets CAPA',
        include_root_cause_rca: true,
        include_mttr_metrics: true,
        include_evidence_links: true
      }
    }
  };
}

function getActiveReportExportPolicy_(ss) {
  const def = getDefaultReportExportPolicy_();
  try {
    const sh = ss.getSheetByName('Cat_Clientes');
    if (!sh || sh.getLastRow() <= 1) return def;
    const data = sh.getDataRange().getValues();
    const session = getUserSession(false);
    const rowIdx = findTenantClientRow_(data, session);
    if (rowIdx === -1) return def;
    const rawJson = data[rowIdx][6];
    if (!rawJson) return def;
    const parsedUi = JSON.parse(String(rawJson));
    const rawPol = parsedUi && parsedUi.report_export_policy;
    if (!rawPol || typeof rawPol !== 'object') return def;
    return {
      ...def,
      ...rawPol,
      formatting: { ...def.formatting, ...(rawPol.formatting || {}) },
      sections: {
        general_info: { ...def.sections.general_info, ...(rawPol.sections?.general_info || {}) },
        technical_readings: { ...def.sections.technical_readings, ...(rawPol.sections?.technical_readings || {}) },
        capa_resolutions: { ...def.sections.capa_resolutions, ...(rawPol.sections?.capa_resolutions || {}) }
      }
    };
  } catch (e) {
    return def;
  }
}

function filterByReportScope_(items, getDateFn, scopeKey, maxRows) {
  const list = Array.isArray(items) ? items.slice() : [];
  const cap = Math.max(1, Math.min(1000, Number(maxRows) || 50));
  if (scopeKey === 'LAST_10_AUDITS') {
    return list.slice(0, Math.min(10, cap));
  }
  if (scopeKey === 'ALL_HISTORY') {
    return list.slice(0, cap);
  }
  const daysMap = {
    'LAST_30_DAYS': 30,
    'LAST_90_DAYS': 90,
    'LAST_12_MONTHS': 365
  };
  const limitDays = daysMap[scopeKey] || 90;
  const cutoffMs = Date.now() - (limitDays * 86400000);
  return list.filter(item => {
    const d = getDateFn(item);
    if (!d || isNaN(d.getTime())) return true;
    return d.getTime() >= cutoffMs;
  }).slice(0, cap);
}

/**
 * 🛡️ RESOLUCIÓN AUTORITATIVA DESDE BD PARA CERTIFICADO ANSI/ESD S20.20 (Anti-Falsificación)
 * Ignora cualquier historial, estatus KPI o metadata enviada por el cliente; consulta exclusivamente
 * DB_Activos, Cat_Areas, Cat_Plantas, Cat_Formularios, DB_Auditorias y DB_Respuestas bajo RLS.
 */
function resolveAuthoritativeStationForCertificate_(ss, session, rawIdActivo, clean) {
  const idEstacion = clean(rawIdActivo);
  if (!idEstacion) {
    throw new Error('id_activo es obligatorio para generar el expediente normativo.');
  }

  const shActivos = ss.getSheetByName('DB_Activos');
  if (!shActivos || shActivos.getLastRow() <= 1) {
    throw new Error(`La estación ${idEstacion} no existe en DB_Activos.`);
  }

  const dataActivos = shActivos.getDataRange().getValues();
  let assetRow = null;
  for (let i = 1; i < dataActivos.length; i++) {
    if (clean(dataActivos[i][0]).toUpperCase() === idEstacion.toUpperCase()) {
      assetRow = dataActivos[i];
      break;
    }
  }
  if (!assetRow) {
    throw new Error(`La estación ${idEstacion} no existe en la base de datos.`);
  }

  const canonicalId = clean(assetRow[0]);
  const rls = getScopedRlsContext_(ss, session);
  if (rls.enforceScope && !rls.allowedAssetIds.has(canonicalId)) {
    throw new Error(`Acceso Denegado: La estación ${canonicalId} está fuera de tu planta o tenant asignado.`);
  }

  const idArea = clean(assetRow[1]);
  const idFormulario = clean(assetRow[2]);
  const descripcion = clean(assetRow[3]) || canonicalId;
  const estadoRegistro = clean(assetRow[4]) || 'ACTIVO';

  let areaNombre = 'N/A';
  let idPlanta = '';
  const shAreas = ss.getSheetByName('Cat_Areas');
  if (shAreas && shAreas.getLastRow() > 1) {
    const dAreas = shAreas.getDataRange().getValues();
    for (let i = 1; i < dAreas.length; i++) {
      if (clean(dAreas[i][0]) === idArea) {
        idPlanta = clean(dAreas[i][1]);
        areaNombre = clean(dAreas[i][2]) || idArea;
        break;
      }
    }
  }

  let plantaNombre = 'Planta Principal';
  const shPlantas = ss.getSheetByName('Cat_Plantas');
  if (shPlantas && shPlantas.getLastRow() > 1) {
    const dPlantas = shPlantas.getDataRange().getValues();
    for (let i = 1; i < dPlantas.length; i++) {
      if (clean(dPlantas[i][0]) === idPlanta) {
        plantaNombre = clean(dPlantas[i][2]) || idPlanta;
        break;
      }
    }
  }

  let protocoloNombre = 'Estándar ESD';
  const shForm = ss.getSheetByName('Cat_Formularios');
  if (shForm && shForm.getLastRow() > 1) {
    const dForm = shForm.getDataRange().getValues();
    for (let i = 1; i < dForm.length; i++) {
      if (clean(dForm[i][0]) === idFormulario) {
        protocoloNombre = clean(dForm[i][1]) || idFormulario;
        break;
      }
    }
  }

  const mapRespuestas = typeof loadDashboardResponsesMap_ === 'function'
    ? loadDashboardResponsesMap_(ss, clean)
    : {};
  const auditoriasMap = typeof loadDashboardAuditsMap_ === 'function'
    ? loadDashboardAuditsMap_(ss, mapRespuestas, clean)
    : {};
  const historial = (auditoriasMap[canonicalId] || []).slice().sort((a, b) => b.fecha - a.fecha);
  const ultimaAud = historial.length > 0 ? historial[0] : null;
  const kpiEval = typeof evaluateAssetKpiStatus_ === 'function'
    ? evaluateAssetKpiStatus_(ultimaAud, estadoRegistro, new Date())
    : { estadoKpi: estadoRegistro, fechaVencimiento: 'N/A' };

  return {
    id_activo: canonicalId,
    descripcion: descripcion,
    planta: plantaNombre,
    area: areaNombre,
    protocolo: protocoloNombre,
    estado_kpi: kpiEval.estadoKpi,
    fecha_vencimiento: kpiEval.fechaVencimiento,
    historial: historial.map(h => ({
      id_auditoria: h.id_auditoria,
      fecha: h.fecha instanceof Date ? h.fecha.toISOString() : String(h.fecha || ''),
      auditor: h.auditor,
      dictamen: h.dictamen,
      modo_ejecucion: h.modo_ejecucion || 'AUDITORIA',
      detalles: h.detalles || []
    }))
  };
}

function resolveCertificatePolicyOptions_(ss, session, requestPayload, clean) {
  const activePolicy = getActiveReportExportPolicy_(ss);
  const canOverride = activePolicy.allow_user_override_in_drawer !== false || session.rol === 'ADMIN';
  const override = (canOverride && requestPayload && requestPayload.override && typeof requestPayload.override === 'object')
    ? requestPayload.override
    : {};

  const incGeneral = override.general_info !== undefined
    ? Boolean(override.general_info)
    : (activePolicy.sections.general_info.enabled !== false);
  const incReadings = override.technical_readings !== undefined
    ? Boolean(override.technical_readings)
    : (activePolicy.sections.technical_readings.enabled !== false);
  const incCapa = override.capa_resolutions !== undefined
    ? Boolean(override.capa_resolutions)
    : (activePolicy.sections.capa_resolutions.enabled !== false);

  if (!incGeneral && !incReadings && !incCapa) {
    throw new Error('Debes habilitar al menos una sección lógica en la política de exportación.');
  }

  return {
    activePolicy,
    format: String((requestPayload && requestPayload.format) || 'PDF').toUpperCase(),
    timeScope: clean(override.time_scope || activePolicy.default_time_scope || 'LAST_90_DAYS'),
    maxRows: Number(override.max_records_per_section || activePolicy.max_records_per_section || 50),
    incGeneral,
    incReadings,
    incCapa
  };
}

function loadStationCapaTicketsForCertificate_(ss, idEstacion, tz, timeScope, maxRows, clean) {
  const shTkt = ss.getSheetByName('DB_Tickets');
  if (!shTkt || shTkt.getLastRow() <= 1) return [];

  const dTkt = shTkt.getDataRange().getValues();
  const rawTickets = [];
  for (let i = 1; i < dTkt.length; i++) {
    if (clean(dTkt[i][1]).toUpperCase() !== idEstacion.toUpperCase()) continue;
    let jData = {};
    try { jData = JSON.parse(clean(dTkt[i][5]) || '{}'); } catch (e) {}
    const fOpen = dTkt[i][3] ? new Date(dTkt[i][3]) : null;
    const fClose = jData.fecha_cierre ? new Date(jData.fecha_cierre) : null;
    const mttrHrs = (fOpen && !isNaN(fOpen.getTime()))
      ? Math.max(0, Math.round((((fClose && !isNaN(fClose.getTime()) ? fClose.getTime() : Date.now()) - fOpen.getTime()) / 3600000) * 10) / 10)
      : 0;
    rawTickets.push({
      id_ticket: clean(dTkt[i][0]),
      fecha_apertura: fOpen && !isNaN(fOpen.getTime()) ? Utilities.formatDate(fOpen, tz, 'yyyy-MM-dd HH:mm') : clean(dTkt[i][3]),
      raw_date: fOpen,
      estado: clean(dTkt[i][4]),
      hallazgo: clean(jData.notas || 'Sin detalle'),
      causa_raiz: clean(jData.causa_raiz || 'En análisis / No especificada'),
      accion_correctiva: clean(jData.accion_correctiva || 'Pendiente de cierre'),
      medicion_cierre: clean(jData.medicion_cierre || '—'),
      responsable: clean(jData.reparado_por || jData.tecnico_reparacion || 'Pendiente'),
      mttr_horas: mttrHrs
    });
  }
  rawTickets.sort((a, b) => ((b.raw_date ? b.raw_date.getTime() : 0) - (a.raw_date ? a.raw_date.getTime() : 0)));
  return filterByReportScope_(rawTickets, (t) => t.raw_date, timeScope, maxRows);
}

function formatAuditReadingsSummary_(audit, fallbackText) {
  return (audit.detalles || []).map(d => {
    const vals = (d.lecturas || []).map(l => `${l.valor} (${l.resultado})`).join(', ');
    return `${d.pregunta}: ${vals}`;
  }).join(' | ') || fallbackText;
}

function buildCertificateHtmlDocument_(ctx) {
  const escapeHtml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const { asset, opts, folio, fechaEmision, session, scopedAudits, scopedTickets } = ctx;

  let html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
    body { font-family: Arial, Helvetica, sans-serif; color: #111827; font-size: 11px; margin: 24px; }
    .hdr { border-bottom: 2px solid #005565; padding-bottom: 10px; margin-bottom: 16px; display: flex; justify-content: space-between; }
    .title { font-size: 15px; font-weight: bold; color: #005565; margin: 0; }
    .sub { font-size: 10px; color: #6b7280; margin-top: 3px; }
    .sec-title { background: #f3f4f6; border-left: 4px solid #005565; padding: 6px 10px; font-weight: bold; font-size: 11px; margin: 16px 0 8px 0; color: #111827; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
    th { background: #1f2937; color: #ffffff; text-align: left; padding: 6px 8px; font-size: 10px; }
    td { border-bottom: 1px solid #e5e7eb; padding: 6px 8px; font-size: 10px; vertical-align: top; }
    .meta-grid td { width: 25%; border: 1px solid #e5e7eb; }
    .lbl { color: #6b7280; font-weight: bold; background: #f9fafb; }
    .ok { color: #047857; font-weight: bold; }
    .fail { color: #be123c; font-weight: bold; }
    .ftr { margin-top: 20px; border-top: 1px solid #e5e7eb; padding-top: 8px; font-size: 9px; color: #6b7280; text-align: right; }
  </style></head><body><div class="hdr"><div>
    <p class="title">EXPEDIENTE DE TRAZABILIDAD NORMATIVA ANSI/ESD S20.20</p>
    <p class="sub">Folio: <b>${escapeHtml(folio)}</b> · Emisión: ${escapeHtml(fechaEmision)} · Ventana: ${escapeHtml(opts.timeScope)} (Máx. ${opts.maxRows} reg/bloque)</p>
  </div></div>`;

  if (opts.incGeneral) {
    html += `<div class="sec-title">1. INFORMACIÓN GENERAL Y VIGENCIA NORMATIVA</div>
    <table class="meta-grid">
      <tr><td class="lbl">ID Estación</td><td><b>${escapeHtml(asset.id_activo)}</b></td><td class="lbl">Descripción</td><td>${escapeHtml(asset.descripcion)}</td></tr>
      <tr><td class="lbl">Planta</td><td>${escapeHtml(asset.planta)}</td><td class="lbl">Área / Zona EPA</td><td>${escapeHtml(asset.area)}</td></tr>
      <tr><td class="lbl">Estatus Normativo</td><td class="${asset.estado_kpi === 'CUMPLE' ? 'ok' : 'fail'}">${escapeHtml(asset.estado_kpi)}</td><td class="lbl">Vigencia Certificación</td><td>${escapeHtml(asset.fecha_vencimiento)}</td></tr>
      <tr><td class="lbl">Protocolo Asignado</td><td>${escapeHtml(asset.protocolo)}</td><td class="lbl">Emitido por</td><td>${escapeHtml(session.email)}</td></tr>
    </table>`;
  }

  if (opts.incReadings) {
    html += `<div class="sec-title">2. LECTURAS TÉCNICAS Y TELEMETRÍA CIENTÍFICA (${scopedAudits.length} registros)</div>`;
    if (scopedAudits.length === 0) {
      html += `<p class="sub">Sin evaluaciones técnicas registradas dentro del alcance seleccionado (${escapeHtml(opts.timeScope)}).</p>`;
    } else {
      html += `<table><thead><tr><th>Folio</th><th>Fecha</th><th>Flujo</th><th>Auditor</th><th>Dictamen</th><th>Lecturas Científicas</th></tr></thead><tbody>`;
      scopedAudits.forEach(a => {
        const cls = (a.dictamen === 'CUMPLE' || a.dictamen === 'PASS') ? 'ok' : 'fail';
        html += `<tr>
          <td>${escapeHtml(a.id_auditoria || 'EVT')}</td>
          <td>${escapeHtml(a.fecha ? String(a.fecha).substring(0, 10) : '')}</td>
          <td>${escapeHtml(a.modo_ejecucion || 'AUDITORIA')}</td>
          <td>${escapeHtml(a.auditor || '')}</td>
          <td class="${cls}">${escapeHtml(a.dictamen || '')}</td>
          <td>${escapeHtml(formatAuditReadingsSummary_(a, 'Confirmación normativa general'))}</td>
        </tr>`;
      });
      html += `</tbody></table>`;
    }
  }

  if (opts.incCapa) {
    html += `<div class="sec-title">3. HISTORIAL DE RESOLUCIONES Y TICKETS CAPA (${scopedTickets.length} registros)</div>`;
    if (scopedTickets.length === 0) {
      html += `<p class="sub">Cero incidentes o acciones correctivas CAPA en la ventana seleccionada.</p>`;
    } else {
      html += `<table><thead><tr><th>Ticket</th><th>Apertura</th><th>Estado</th><th>Hallazgo / RCA</th><th>Acción Correctiva & Cierre</th><th>MTTR</th></tr></thead><tbody>`;
      scopedTickets.forEach(t => {
        html += `<tr>
          <td><b>${escapeHtml(t.id_ticket)}</b></td>
          <td>${escapeHtml(t.fecha_apertura)}</td>
          <td class="${t.estado === 'CERRADO' ? 'ok' : 'fail'}">${escapeHtml(t.estado)}</td>
          <td>${escapeHtml(t.hallazgo)}<br/><i>RCA: ${escapeHtml(t.causa_raiz)}</i></td>
          <td>${escapeHtml(t.accion_correctiva)}<br/><b>Medición: ${escapeHtml(t.medicion_cierre)}</b> (${escapeHtml(t.responsable)})</td>
          <td>${escapeHtml(t.mttr_horas)} h</td>
        </tr>`;
      });
      html += `</tbody></table>`;
    }
  }

  html += `<div class="ftr">Generado dinámicamente por Motor de Exportación Segmentado ESD Control SaaS · Política v${escapeHtml(opts.activePolicy.schema_version)}</div></body></html>`;
  return html;
}

function exportCertificateToSheets_(ctx) {
  const { asset, opts, folio, fechaEmision, session, scopedAudits, scopedTickets } = ctx;
  const bookSS = SpreadsheetApp.create(`Expediente_ESD_${asset.id_activo}_${folio}`);
  const createdSheets = [];

  if (opts.incGeneral) {
    const shGen = bookSS.insertSheet('1_Info_General');
    const genRows = [
      ['1. INFORMACIÓN GENERAL Y VIGENCIA NORMATIVA ANSI/ESD S20.20', ''],
      ['Folio de Expediente', folio],
      ['Fecha de Emisión', fechaEmision],
      ['Ventana Histórica Aplicada', `${opts.timeScope} (Máx. ${opts.maxRows} registros/sección)`],
      ['ID Estación ESD', asset.id_activo],
      ['Descripción Operativa', asset.descripcion],
      ['Planta Industrial', asset.planta],
      ['Área / Zona EPA', asset.area],
      ['Protocolo Asignado', asset.protocolo],
      ['Dictamen Actual', asset.estado_kpi],
      ['Vigencia de Certificación', asset.fecha_vencimiento],
      ['Emitido por', session.email]
    ];
    shGen.getRange(1, 1, genRows.length, 2).setValues(genRows.map(r => sanitizeRow_(r)));
    shGen.getRange(1, 1, 1, 2).merge().setBackground('#005565').setFontColor('#ffffff').setFontWeight('bold');
    shGen.getRange(2, 1, genRows.length - 1, 1).setFontWeight('bold').setBackground('#f8fafc');
    shGen.autoResizeColumns(1, 2);
    createdSheets.push(shGen);
  }

  if (opts.incReadings) {
    const shRead = bookSS.insertSheet('2_Lecturas_Tecnicas');
    const hdr = ['Folio Evento', 'Fecha', 'Flujo Operativo', 'Auditor', 'Dictamen', 'Detalle de Lecturas Científicas'];
    const rows = scopedAudits.map(h => sanitizeRow_([
      h.id_auditoria || 'EVT',
      h.fecha ? String(h.fecha).substring(0, 10) : '',
      h.modo_ejecucion || 'AUDITORIA',
      h.auditor || '',
      h.dictamen || '',
      formatAuditReadingsSummary_(h, 'Confirmación general')
    ]));
    if (rows.length === 0) {
      rows.push(['SIN REGISTROS', fechaEmision, opts.timeScope, session.email, 'N/A', 'Sin lecturas en la ventana seleccionada']);
    }
    const allRead = [hdr, ...rows];
    shRead.getRange(1, 1, allRead.length, 6).setValues(allRead);
    shRead.getRange(1, 1, 1, 6).setBackground('#0f172a').setFontColor('#ffffff').setFontWeight('bold');
    shRead.setFrozenRows(1);
    shRead.autoResizeColumns(1, 6);
    createdSheets.push(shRead);
  }

  if (opts.incCapa) {
    const shCapa = bookSS.insertSheet('3_Historial_CAPA');
    const hdrCapa = ['ID Ticket', 'Fecha Apertura', 'Estado', 'Hallazgo Inicial', 'Causa Raíz (RCA)', 'Acción Correctiva', 'Medición Cierre', 'Certificado Por', 'MTTR (Horas)'];
    const rowsCapa = scopedTickets.map(t => sanitizeRow_([
      t.id_ticket, t.fecha_apertura, t.estado, t.hallazgo, t.causa_raiz,
      t.accion_correctiva, t.medicion_cierre, t.responsable, t.mttr_horas
    ]));
    if (rowsCapa.length === 0) {
      rowsCapa.push(['SIN INCIDENTES', fechaEmision, 'OK', 'Cero tickets en esta ventana', 'N/A', 'N/A', 'N/A', session.email, 0]);
    }
    const allCapa = [hdrCapa, ...rowsCapa];
    shCapa.getRange(1, 1, allCapa.length, 9).setValues(allCapa);
    shCapa.getRange(1, 1, 1, 9).setBackground('#005565').setFontColor('#ffffff').setFontWeight('bold');
    shCapa.setFrozenRows(1);
    shCapa.autoResizeColumns(1, 9);
    createdSheets.push(shCapa);
  }

  const defaultSheet = bookSS.getSheets()[0];
  if (createdSheets.length > 0 && defaultSheet && bookSS.getSheets().length > 1) {
    try { bookSS.deleteSheet(defaultSheet); } catch (e) {}
  }
  SpreadsheetApp.flush();

  const ssId = bookSS.getId();
  logAuditTrail_('TEMPLATE_ENGINE', 'EXPORTAR_EXPEDIENTE_SEGMENTADO', {
    folio, id_activo: asset.id_activo, formato: opts.format, alcance: opts.timeScope, url: bookSS.getUrl()
  });

  return {
    success: true,
    format: opts.format,
    folio,
    url: bookSS.getUrl(),
    xlsxDownloadUrl: `https://docs.google.com/spreadsheets/d/${ssId}/export?format=xlsx`,
    sheetName: createdSheets.map(s => s.getName()).join(', ')
  };
}

/**
 * 📄 MOTOR DE EXPORTACIÓN CONFIGURABLE Y SEGMENTADO (PDF / EXCEL / GOOGLE SHEETS)
 * Acepta únicamente id_activo del cliente; reconstruye toda la evidencia oficial desde la BD bajo RLS.
 */
function exportSegmentedStationReport(requestPayload) {
  try {
    const session = requireRole_(['ADMIN', 'SUPERVISOR', 'TECNICO_CAPA']);
    const ss = getDb();
    const clean = (v) => (v === null || v === undefined) ? '' : String(v).trim();
    const rawIdActivo = (requestPayload && (requestPayload.id_activo || (requestPayload.asset && requestPayload.asset.id_activo))) || '';
    const asset = resolveAuthoritativeStationForCertificate_(ss, session, rawIdActivo, clean);
    const opts = resolveCertificatePolicyOptions_(ss, session, requestPayload, clean);

    const tz = Session.getScriptTimeZone();
    const fechaEmision = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm');
    const folio = 'EXP-' + Utilities.getUuid().substring(0, 8).toUpperCase();

    const scopedAudits = opts.incReadings
      ? filterByReportScope_(
          asset.historial.filter(h => String(h.modo_ejecucion || '').toUpperCase() !== 'RESOLUCION CAPA'),
          (h) => h.fecha ? new Date(h.fecha) : null,
          opts.timeScope,
          opts.maxRows
        )
      : [];
    const scopedTickets = opts.incCapa
      ? loadStationCapaTicketsForCertificate_(ss, asset.id_activo, tz, opts.timeScope, opts.maxRows, clean)
      : [];

    const ctx = { asset, opts, folio, fechaEmision, session, scopedAudits, scopedTickets };

    if (opts.format === 'PDF') {
      const html = buildCertificateHtmlDocument_(ctx);
      const pdfBlob = HtmlService.createHtmlOutput(html).getAs('application/pdf');
      const fileName = `Expediente_ESD_${asset.id_activo}_${folio}.pdf`;
      pdfBlob.setName(fileName);
      const base64Pdf = Utilities.base64Encode(pdfBlob.getBytes());

      logAuditTrail_('TEMPLATE_ENGINE', 'EXPORTAR_EXPEDIENTE_SEGMENTADO', {
        folio,
        id_activo: asset.id_activo,
        formato: 'PDF',
        alcance: opts.timeScope,
        secciones: [opts.incGeneral ? 'GENERAL' : null, opts.incReadings ? 'LECTURAS' : null, opts.incCapa ? 'CAPA' : null].filter(Boolean).join('+')
      });
      return { success: true, format: 'PDF', folio, fileName, base64Pdf };
    }

    return exportCertificateToSheets_(ctx);
  } catch (e) {
    return { success: false, error: e.message };
  }
}

/**
 * 📄 COMPATIBILIDAD LEGACY: Redirige al Motor de Exportación Segmentado en modo Google Sheets / XLSX
 */
function generateStationCertificate(assetPayload) {
  return exportSegmentedStationReport({
    asset: assetPayload,
    format: 'SHEETS'
  });
}
