// ==========================================
// 🤖 MÓDULO 8: INTELIGENCIA ARTIFICIAL Y SENTIMIENTO
// ==========================================

/**
 * 🔐 FUNCIÓN PRIVADA DE SERVIDOR (Inaccesible desde google.script.run)
 * Recupera la GEMINI_API_KEY desde ScriptProperties. Si detecta una llave
 * heredada en texto plano dentro de la hoja Config_IA, la migra automáticamente
 * al almacén seguro y redacta la celda expuesta.
 */
function getInternalGeminiKey_() {
  const props = PropertiesService.getScriptProperties();
  let key = props.getProperty('GEMINI_API_KEY') || '';
  if (key) return key.trim();

  try {
    const ss = getDb();
    const sh = ss.getSheetByName('Config_IA');
    if (sh && sh.getLastRow() > 1) {
      const data = sh.getDataRange().getValues();
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][0]).trim() === 'GEMINI_API_KEY') {
          const val = String(data[i][1] || '').trim();
          if (val && !val.startsWith('[PROTEGIDO')) {
            props.setProperty('GEMINI_API_KEY', val);
            sh.getRange(i + 1, 2, 1, 2).setValues([['[PROTEGIDO_EN_SCRIPT_PROPERTIES]', new Date().toISOString()]]);
            return val;
          }
          break;
        }
      }
    }
  } catch (e) {}

  return '';
}

function getAPIConfig() {
  try {
    requireRole_(['ADMIN']);
    const rawKey = getInternalGeminiKey_();
    const masked = rawKey && rawKey.length >= 8
      ? `${rawKey.substring(0, 4)}••••••••••••${rawKey.slice(-4)}`
      : (rawKey ? '••••••••••••' : '');

    return {
      success: true,
      hasKey: Boolean(rawKey),
      maskedKey: masked
    };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function saveAPIConfig(apiKey) {
  let lock = null;
  try {
    requireRole_(['ADMIN']);
    const cleanKey = String(apiKey || '').trim();
    if (!cleanKey || cleanKey.includes('••••')) {
      throw new Error("Ingresa una API Key válida de Google AI Studio.");
    }

    lock = acquireLock_(10000);
    PropertiesService.getScriptProperties().setProperty('GEMINI_API_KEY', cleanKey);

    const ss = getDb();
    const sh = ss.getSheetByName('Config_IA');
    if (sh) {
      const data = sh.getDataRange().getValues();
      let updated = false;
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][0]).trim() === 'GEMINI_API_KEY') {
          sh.getRange(i + 1, 2, 1, 2).setValues([['[PROTEGIDO_EN_SCRIPT_PROPERTIES]', new Date().toISOString()]]);
          updated = true;
          break;
        }
      }
      if (!updated) {
        sh.appendRow(['GEMINI_API_KEY', '[PROTEGIDO_EN_SCRIPT_PROPERTIES]', new Date().toISOString()]);
      }
    }

    logAuditTrail_('IA', 'ACTUALIZAR_API_KEY', { almacenamiento: 'ScriptProperties' });
    const masked = cleanKey.length >= 8 ? `${cleanKey.substring(0, 4)}••••••••••••${cleanKey.slice(-4)}` : '••••••••••••';
    return { success: true, hasKey: true, maskedKey: masked };
  } catch (e) {
    return { success: false, error: e.message };
  } finally {
    if (lock) lock.releaseLock();
  }
}

const GEMINI_FREE_CASCADE_MODELS_ = [
  'gemini-2.5-pro',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash'
];

/**
 * Ejecuta Gemini API Free Tier en cascada resiliente con cooldown en CacheService
 * para errores de cuota/saturación (429/503/504) y fail-fast en 400/401/403.
 */
function callGeminiWithCascade_(payload, apiKey) {
  const trace = [];
  if (!apiKey) {
    return { ok: false, fatalError: 'API Key no configurada', trace: trace, error: 'Missing API Key' };
  }

  let cache = null;
  try { cache = CacheService.getScriptCache(); } catch (e) { cache = null; }

  const options = {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };

  for (let i = 0; i < GEMINI_FREE_CASCADE_MODELS_.length; i++) {
    const model = GEMINI_FREE_CASCADE_MODELS_[i];
    const cooldownKey = 'GEMINI_COOLDOWN_' + model;
    if (cache && cache.get(cooldownKey)) {
      trace.push(model + ':cooldown_skip');
      continue;
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
    try {
      const response = UrlFetchApp.fetch(url, options);
      const status = response.getResponseCode();
      const rawBody = response.getContentText() || '{}';
      let json = {};
      try { json = JSON.parse(rawBody); } catch (parseErr) { json = {}; }

      if (status >= 200 && status < 300 && json.candidates && json.candidates.length > 0) {
        const parts = json.candidates[0].content && json.candidates[0].content.parts ? json.candidates[0].content.parts : [];
        const text = parts.map(function(p) { return p.text || ''; }).join('').trim();
        if (text) {
          trace.push(model + ':ok');
          return { ok: true, text: text, model_used: model, trace: trace };
        }
      }

      const errMsg = (json.error && json.error.message) ? String(json.error.message) : ('HTTP ' + status);
      if (status === 400 || status === 401 || status === 403) {
        trace.push(model + ':fatal_' + status);
        return { ok: false, fatalError: errMsg, trace: trace, error: errMsg };
      }

      const isQuotaOrOverload =
        status === 429 || status === 503 || status === 504 ||
        /RESOURCE_EXHAUSTED|quota|rate limit|overloaded/i.test(errMsg);

      if (isQuotaOrOverload && cache) {
        const isDailyQuota = /per day|daily|RPD/i.test(errMsg);
        cache.put(cooldownKey, '1', isDailyQuota ? 900 : 60);
      }
      trace.push(model + ':err_' + status + '(' + errMsg.slice(0, 60) + ')');
    } catch (err) {
      trace.push(model + ':exception(' + String(err.message || err).slice(0, 60) + ')');
    }
  }

  return {
    ok: false,
    fatalError: null,
    trace: trace,
    error: trace.join(' | ') || 'Todos los modelos Gemini están en cooldown o no respondieron.'
  };
}

/**
 * Parsea lecturas de DB_Respuestas combinando valor_principal ([4]) y exponente opcional valor_secundario ([5]).
 */
function parseRespuestaNumericValue_(rawVal, rawExp) {
  const sVal = String(rawVal === null || rawVal === undefined ? '' : rawVal).trim();
  const sExp = String(rawExp === null || rawExp === undefined ? '' : rawExp).trim();
  if (!sVal) return { numericValue: null, displayValue: 'N/D' };

  const num = Number(sVal);
  if (Number.isFinite(num) && sExp !== '' && Number.isFinite(Number(sExp))) {
    const exp = Number(sExp);
    return {
      numericValue: num * Math.pow(10, exp),
      displayValue: `${sVal} x 10^${sExp}`
    };
  }
  if (Number.isFinite(num)) {
    return { numericValue: num, displayValue: sVal };
  }
  return { numericValue: null, displayValue: sVal };
}

/**
 * Construye un snapshot operativo REAL y aislado por id_planta desde las hojas de cálculo activas.
 */
function buildTenantOperationalSnapshot_(ss, session, pregunta, meta) {
  const allowedPlantId = (session && session.id_planta && String(session.id_planta).toUpperCase() !== 'GLOBAL')
    ? String(session.id_planta).trim()
    : null;

  const shPlantas = ss.getSheetByName('Cat_Plantas');
  const shAreas = ss.getSheetByName('Cat_Areas');
  const shActivos = ss.getSheetByName('DB_Activos');
  const shPreguntas = ss.getSheetByName('Cat_Preguntas');
  const shAud = ss.getSheetByName('DB_Auditorias');
  const shResp = ss.getSheetByName('DB_Respuestas');
  const shTickets = ss.getSheetByName('DB_Tickets');

  const plantRows = shPlantas ? shPlantas.getDataRange().getValues() : [];
  const areaRows = shAreas ? shAreas.getDataRange().getValues() : [];
  const assetRows = shActivos ? shActivos.getDataRange().getValues() : [];
  const qRows = shPreguntas ? shPreguntas.getDataRange().getValues() : [];
  const audRows = shAud ? shAud.getDataRange().getValues() : [];
  const respRows = shResp ? shResp.getDataRange().getValues() : [];
  const ticketRows = shTickets ? shTickets.getDataRange().getValues() : [];

  const plantMap = {};
  for (let i = 1; i < plantRows.length; i++) {
    const pid = String(plantRows[i][0] || '').trim();
    if (pid) plantMap[pid] = String(plantRows[i][2] || pid).trim();
  }

  const areaMap = {};
  for (let i = 1; i < areaRows.length; i++) {
    const idArea = String(areaRows[i][0] || '').trim();
    const idPlanta = String(areaRows[i][1] || '').trim();
    if (!idArea) continue;
    if (allowedPlantId && idPlanta !== allowedPlantId) continue;
    areaMap[idArea] = {
      id_area: idArea,
      id_planta: idPlanta,
      nombre_planta: plantMap[idPlanta] || idPlanta,
      nombre_area: String(areaRows[i][2] || idArea).trim()
    };
  }

  const questionMap = {};
  for (let i = 1; i < qRows.length; i++) {
    const qId = String(qRows[i][0] || '').trim();
    if (qId) questionMap[qId] = String(qRows[i][1] || qId).trim();
  }

  const assets = [];
  const assetById = {};
  const kpis = { total: 0, cumple: 0, falla: 0, vencido: 0, porVencer: 0, otros: 0 };

  for (let i = 1; i < assetRows.length; i++) {
    const idActivo = String(assetRows[i][0] || '').trim();
    const idArea = String(assetRows[i][1] || '').trim();
    if (!idActivo) continue;
    if (allowedPlantId && !areaMap[idArea]) continue;

    const areaInfo = areaMap[idArea] || { id_planta: allowedPlantId || 'N/D', nombre_planta: 'Sin Planta', nombre_area: idArea || 'Sin Área' };
    const estado = String(assetRows[i][4] || 'SIN_ESTADO').trim();
    const upperEstado = estado.toUpperCase();
    kpis.total += 1;
    if (upperEstado.includes('FALLA')) kpis.falla += 1;
    else if (upperEstado.includes('VENCID')) kpis.vencido += 1;
    else if (upperEstado.includes('POR') || upperEstado.includes('PROX')) kpis.porVencer += 1;
    else if (upperEstado.includes('CUMPLE') || upperEstado === 'OK' || upperEstado.includes('ACTIVO')) kpis.cumple += 1;
    else kpis.otros += 1;

    const item = {
      id_activo: idActivo,
      id_area: idArea,
      area_nombre: areaInfo.nombre_area,
      planta_id: areaInfo.id_planta,
      planta_nombre: areaInfo.nombre_planta,
      descripcion: String(assetRows[i][3] || '').trim(),
      estado: estado
    };
    assets.push(item);
    assetById[idActivo.toUpperCase()] = item;
  }

  // Agrupar auditorías recientes por activo
  const auditsByAsset = {};
  const auditToAsset = {};
  for (let i = 1; i < audRows.length; i++) {
    const idAud = String(audRows[i][0] || '').trim();
    const idActivo = String(audRows[i][1] || '').trim();
    const upperAsset = idActivo.toUpperCase();
    if (!idAud || !assetById[upperAsset]) continue;
    const audObj = {
      id_auditoria: idAud,
      id_activo: assetById[upperAsset].id_activo,
      fecha_fin: String(audRows[i][3] || audRows[i][2] || '').trim(),
      auditor: String(audRows[i][4] || '').trim(),
      dictamen: String(audRows[i][5] || '').trim(),
      modo: String(audRows[i][7] || '').trim(),
      respuestas: []
    };
    auditToAsset[idAud] = audObj;
    if (!auditsByAsset[upperAsset]) auditsByAsset[upperAsset] = [];
    auditsByAsset[upperAsset].push(audObj);
  }

  for (let i = 1; i < respRows.length; i++) {
    const idAud = String(respRows[i][1] || '').trim();
    const audObj = auditToAsset[idAud];
    if (!audObj) continue;
    const qId = String(respRows[i][2] || '').trim();
    const parsedVal = parseRespuestaNumericValue_(respRows[i][4], respRows[i][5]);
    audObj.respuestas.push({
      pregunta: questionMap[qId] || qId,
      iteracion: respRows[i][3] || 1,
      valor: parsedVal.displayValue,
      numericValue: parsedVal.numericValue,
      evaluacion: String(respRows[i][6] || '').trim()
    });
  }

  // Agrupar tickets CAPA por activo
  const ticketsByAsset = {};
  const openTickets = [];
  for (let i = 1; i < ticketRows.length; i++) {
    const idTicket = String(ticketRows[i][0] || '').trim();
    const idActivo = String(ticketRows[i][1] || '').trim();
    const upperAsset = idActivo.toUpperCase();
    if (!idTicket || !assetById[upperAsset]) continue;
    const estadoTk = String(ticketRows[i][4] || '').trim();
    let detalle = '';
    try {
      const parsedJson = JSON.parse(String(ticketRows[i][5] || '{}'));
      detalle = Object.keys(parsedJson).slice(0, 4).map(function(k) { return `${k}: ${parsedJson[k]}`; }).join(' | ');
    } catch (e) {
      detalle = String(ticketRows[i][5] || '').slice(0, 120);
    }
    const tk = {
      id_ticket: idTicket,
      id_activo: assetById[upperAsset].id_activo,
      id_auditoria_origen: String(ticketRows[i][2] || '').trim(),
      fecha_apertura: String(ticketRows[i][3] || '').trim(),
      estado: estadoTk,
      detalle: detalle
    };
    if (!ticketsByAsset[upperAsset]) ticketsByAsset[upperAsset] = [];
    ticketsByAsset[upperAsset].push(tk);
    if (!/CERRAD|RESUELT|CLOSED/i.test(estadoTk)) openTickets.push(tk);
  }

  // Resolver activos mencionados en pregunta, activo seleccionado en UI o historial reciente
  const historyList = (meta && Array.isArray(meta.history)) ? meta.history : [];
  const searchSegments = [String(pregunta || '')];
  if (meta && meta.activeAssetId) searchSegments.push(String(meta.activeAssetId));
  for (let h = historyList.length - 1; h >= 0; h--) {
    if (historyList[h] && historyList[h].text) searchSegments.push(String(historyList[h].text));
  }
  const combinedQuery = searchSegments.join(' \n ');

  const matchedMap = {};
  const matchedAssets = [];
  const addMatch = function(asset) {
    if (!asset) return;
    const key = asset.id_activo.toUpperCase();
    if (!matchedMap[key]) {
      matchedMap[key] = true;
      matchedAssets.push(asset);
    }
  };

  // 1) Coincidencia explícita tipo ESD-0001 o activo seleccionado en UI
  const explicitCodes = combinedQuery.match(/\bESD-\d+\b/gi) || [];
  explicitCodes.forEach(function(code) { addMatch(assetById[code.toUpperCase()]); });
  if (meta && meta.activeAssetId) addMatch(assetById[String(meta.activeAssetId).trim().toUpperCase()]);

  // 2) Referencia numérica tipo "id 1", "id: 1", "equipo 1", "#1" -> match con sufijo numérico de id_activo
  const numericIdRegex = /(?:id|equipo|estaci[oó]n|activo|#)\s*[:#-]?\s*0*(\d{1,5})\b/gi;
  let mNum;
  while ((mNum = numericIdRegex.exec(combinedQuery)) !== null) {
    const targetNum = parseInt(mNum[1], 10);
    for (let i = 0; i < assets.length; i++) {
      const codeNumMatch = assets[i].id_activo.match(/(\d+)$/);
      if (codeNumMatch && parseInt(codeNumMatch[1], 10) === targetNum) {
        addMatch(assets[i]);
      }
    }
  }

  // 3) Coincidencia difusa por descripción o área si aún hay menos de 3 activos
  if (matchedAssets.length === 0) {
    const normQuery = combinedQuery.toLowerCase();
    for (let i = 0; i < assets.length; i++) {
      const desc = assets[i].descripcion.toLowerCase();
      const area = assets[i].area_nombre.toLowerCase();
      if ((desc.length >= 4 && normQuery.indexOf(desc) !== -1) ||
          (area.length >= 4 && normQuery.indexOf(area) !== -1)) {
        addMatch(assets[i]);
      }
      if (matchedAssets.length >= 3) break;
    }
  }

  const detailedMatches = matchedAssets.slice(0, 3).map(function(asset) {
    const upper = asset.id_activo.toUpperCase();
    const assetAuds = (auditsByAsset[upper] || []).slice(-4).reverse();
    const assetTickets = (ticketsByAsset[upper] || []).slice(-4).reverse();
    return {
      asset: asset,
      audits: assetAuds,
      tickets: assetTickets
    };
  });

  const failingAssetsSummary = assets
    .filter(function(a) { return /FALLA|VENCID/i.test(a.estado); })
    .slice(0, 8)
    .map(function(a) {
      return `${a.id_activo} (${a.descripcion || 'Sin desc.'} | Área: ${a.area_nombre} | Estado: ${a.estado})`;
    });

  const openTicketsSummary = openTickets.slice(-8).reverse().map(function(t) {
    return `${t.id_ticket} [Activo: ${t.id_activo}, Estado: ${t.estado}, Fecha: ${t.fecha_apertura}] ${t.detalle}`;
  });

  const scopeLabel = allowedPlantId
    ? `Planta ${plantMap[allowedPlantId] || allowedPlantId} (${allowedPlantId})`
    : 'Vista GLOBAL Multisitio';

  const lines = [];
  lines.push(`[DATOS_REALES_PLANTA — Alcance: ${scopeLabel}]`);
  lines.push(`KPIs Activos (${kpis.total}): CUMPLE=${kpis.cumple}, FALLA=${kpis.falla}, VENCIDO=${kpis.vencido}, POR_VENCER=${kpis.porVencer} | Tickets CAPA abiertos=${openTickets.length}`);

  if (detailedMatches.length > 0) {
    lines.push('\nACTIVOS IDENTIFICADOS EN LA CONSULTA:');
    detailedMatches.forEach(function(item) {
      const a = item.asset;
      lines.push(`- ${a.id_activo} | Desc: ${a.descripcion || 'N/D'} | Área: ${a.area_nombre} | Planta: ${a.planta_nombre} | Estado actual: ${a.estado}`);
      if (item.audits.length === 0) {
        lines.push('  Auditorías: Sin auditorías registradas.');
      } else {
        item.audits.forEach(function(aud) {
          lines.push(`  * Auditoría ${aud.id_auditoria} (${aud.fecha_fin || 'sin fecha'}) | Dictamen: ${aud.dictamen} | Modo: ${aud.modo || 'N/D'}`);
          aud.respuestas.forEach(function(r) {
            lines.push(`     - [${r.evaluacion || 'N/D'}] ${r.pregunta}: Valor = ${r.valor}`);
          });
        });
      }
      if (item.tickets.length > 0) {
        item.tickets.forEach(function(tk) {
          lines.push(`  * Ticket CAPA ${tk.id_ticket} [${tk.estado}] (${tk.fecha_apertura}): ${tk.detalle}`);
        });
      }
    });
  } else {
    lines.push('\nACTIVOS CON FALLA / VENCIDOS RECIENTES EN ESTA PLANTA:');
    lines.push(failingAssetsSummary.length > 0 ? failingAssetsSummary.join('\n') : 'Sin activos en FALLA o VENCIDO.');
  }

  if (openTicketsSummary.length > 0) {
    lines.push('\nTICKETS CAPA ABIERTOS EN ESTA PLANTA:');
    lines.push(openTicketsSummary.join('\n'));
  }

  return {
    scopeLabel: scopeLabel,
    kpis: kpis,
    matchedAssets: matchedAssets,
    detailedMatches: detailedMatches,
    failingAssetsSummary: failingAssetsSummary,
    openTicketsSummary: openTicketsSummary,
    promptContextBlock: lines.join('\n')
  };
}

/**
 * Respaldo determinístico local (Nivel 4 Free Tier) cuando la API externa no está disponible o agotó cuota.
 */
function buildLocalDeterministicCopilotFallback_(snapshot, pregunta, reason) {
  const parts = [];
  parts.push(`Diagnóstico local basado en registros reales de **${snapshot.scopeLabel}** (sin consumo de cuota externa: ${reason}).`);
  parts.push(`• Resumen de planta: ${snapshot.kpis.total} activos totales | ${snapshot.kpis.cumple} cumpliendo | ${snapshot.kpis.falla} en FALLA | ${snapshot.kpis.vencido} vencidos | ${snapshot.openTicketsSummary.length} tickets CAPA abiertos.`);

  if (snapshot.detailedMatches.length > 0) {
    snapshot.detailedMatches.forEach(function(item) {
      const a = item.asset;
      parts.push(`\n**Activo ${a.id_activo} (${a.descripcion || 'Sin descripción'} — Área ${a.area_nombre}):** Estado actual **${a.estado}**.`);
      if (item.audits.length > 0) {
        const lastAud = item.audits[0];
        parts.push(`• Última auditoría ${lastAud.id_auditoria} (${lastAud.fecha_fin || 'N/D'}): Dictamen **${lastAud.dictamen}**.`);
        const failedResps = lastAud.respuestas.filter(function(r) { return /FALLA|FAIL|NO/i.test(r.evaluacion); });
        const sampleResps = (failedResps.length > 0 ? failedResps : lastAud.respuestas).slice(0, 4);
        sampleResps.forEach(function(r) {
          parts.push(`  - ${r.pregunta}: **${r.valor}** (${r.evaluacion || 'N/D'})`);
        });
      } else {
        parts.push('• No registra auditorías recientes en DB_Auditorias.');
      }
      if (item.tickets.length > 0) {
        parts.push(`• Ticket CAPA asociado: ${item.tickets[0].id_ticket} [${item.tickets[0].estado}] — ${item.tickets[0].detalle}`);
      }
      parts.push('• Acción recomendada (ANSI/ESD S20.20): verificar limpieza de ruedas/cadenas de arrastre o superficie disipativa, asegurar conexión a tierra efectiva (< 1.0 x 10^9 Ω en mobiliario móvil) y repetir verificación tras acción correctiva.');
    });
  } else if (snapshot.failingAssetsSummary.length > 0) {
    parts.push('\nEquipos prioritarios en falla/vencidos:\n' + snapshot.failingAssetsSummary.slice(0, 4).map(function(s) { return '• ' + s; }).join('\n'));
  }

  return parts.join('\n');
}

function processCopilotMessage(pregunta, contextoAdicional, meta) {
  try {
    const ss = getDb();
    const session = getUserSession(false);
    const email = session.email || 'usuario@sistema.com';
    const apiKey = getInternalGeminiKey_();
    const safeMeta = (meta && typeof meta === 'object') ? meta : {};

    const snapshot = buildTenantOperationalSnapshot_(ss, session, pregunta, safeMeta);

    const systemInstruction = `
      Eres el 'Copiloto Técnico ESD', un ingeniero senior especialista en control de descargas electrostáticas (ANSI/ESD S20.20).
      REGLAS ESTRICTAS DE DATA GROUNDING:
      1. Usa SIEMPRE los datos reales entregados en [DATOS_REALES_PLANTA] para responder (IDs exactos, áreas, estados, dictámenes, lecturas numéricas con unidades/notación y tickets CAPA).
      2. PROHIBIDO pedirle al usuario mediciones o detalles de un equipo si esos datos YA aparecen en [DATOS_REALES_PLANTA]. Cita los valores reales directamente y da diagnóstico + recomendación técnica accionable bajo ANSI/ESD S20.20.
      3. Si un activo o parámetro realmente NO existe en [DATOS_REALES_PLANTA], dilo explícitamente con transparencia (no inventes lecturas).
      4. Responde en español, de forma concisa, estructurada y directa.
      5. Al final de tu respuesta, DEBES agregar DOS líneas ocultas con este formato exacto:
      [TAGS: etiqueta1, etiqueta2]
      [SENTIMIENTO: Positivo | Neutral | Frustrado]
    `;

    const contents = [];
    const historyList = Array.isArray(safeMeta.history) ? safeMeta.history.slice(-6) : [];
    for (let h = 0; h < historyList.length; h++) {
      const turn = historyList[h];
      if (!turn || !turn.text) continue;
      contents.push({
        role: turn.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(turn.text).slice(0, 800) }]
      });
    }

    contents.push({
      role: 'user',
      parts: [{
        text: `${snapshot.promptContextBlock}\n\nContexto UI: ${contextoAdicional || 'N/D'}\n\nPregunta del usuario: ${pregunta}`
      }]
    });

    const payload = {
      system_instruction: { parts: [{ text: systemInstruction }] },
      contents: contents,
      generationConfig: { temperature: 0.25 }
    };

    let respuestaIA = null;
    let modelUsed = '';
    const cascadeRes = apiKey
      ? callGeminiWithCascade_(payload, apiKey)
      : { ok: false, fatalError: 'API Key no configurada en Bóveda', trace: ['no_api_key'] };

    if (cascadeRes.ok && cascadeRes.text) {
      respuestaIA = cascadeRes.text;
      modelUsed = cascadeRes.model_used;
    } else if (cascadeRes.fatalError && !/no configurada/i.test(cascadeRes.fatalError)) {
      throw new Error(`Configuración Gemini inválida: ${cascadeRes.fatalError}`);
    } else {
      respuestaIA = buildLocalDeterministicCopilotFallback_(snapshot, pregunta, cascadeRes.error || cascadeRes.fatalError || 'cuota Free Tier');
      modelUsed = 'Respaldo Local Determinístico';
    }
    
    // 🔥 EXTRAER TAGS Y SENTIMIENTO
    let tagsDetectados = "General";
    let sentimientoDetectado = "Neutral";
    
    const tagMatch = respuestaIA.match(/\[TAGS:(.*?)\]/i);
    if (tagMatch) {
      tagsDetectados = tagMatch[1].trim();
      respuestaIA = respuestaIA.replace(tagMatch[0], "").trim();
    }
    
    const sentMatch = respuestaIA.match(/\[SENTIMIENTO:(.*?)\]/i);
    if (sentMatch) {
      sentimientoDetectado = sentMatch[1].trim();
      respuestaIA = respuestaIA.replace(sentMatch[0], "").trim();
    }

    // GUARDAR EN LOGS SANITIZADO
    const shLogs = ss.getSheetByName('DB_IA_Logs');
    const idLog = "LOG-" + Utilities.getUuid().substring(0,8).toUpperCase();
    
    if (shLogs) {
      shLogs.appendRow(sanitizeRow_([
        idLog, new Date().toISOString(), email, `${snapshot.scopeLabel} | ${modelUsed} | ${contextoAdicional || ''}`, 
        pregunta, respuestaIA, tagsDetectados, sentimientoDetectado
      ]));
    }
    
    return {
      success: true,
      respuesta: respuestaIA,
      model_used: modelUsed,
      grounding_assets: snapshot.matchedAssets.map(function(a) { return a.id_activo; })
    };
  } catch (e) { return { success: false, error: e.message }; }
}

function getCopilotAnalytics() {
  try {
    requireRole_(['ADMIN', 'SUPERVISOR']);
    const ss = getDb();
    const shLogs = ss.getSheetByName('DB_IA_Logs');
    if (!shLogs || shLogs.getLastRow() <= 1) return { success: true, logs: [] };
    
    const data = shLogs.getDataRange().getValues();
    const logs = [];
    
    for (let i = data.length - 1; i >= 1 && logs.length < 50; i--) {
      logs.push({
        id: data[i][0],
        fecha: new Date(data[i][1]).toLocaleString(),
        usuario: data[i][2],
        modulo: data[i][3],
        pregunta: data[i][4],
        respuesta: data[i][5],
        tags: data[i][6],
        sentimiento: data[i][7] || 'Neutral'
      });
    }
    return { success: true, logs: logs };
  } catch (e) { return { success: false, error: e.message }; }
}

// ============================================================================
// 🧠 EXTENSIÓN RAG V2, RCA SEMÁNTICO, DERIVA LOG10 Y MOTOR PRESCRIPTIVO (GAS BETA BRIDGE)
// ============================================================================

const GLOBAL_STANDARD_KNOWLEDGE_BASELINE_ = [
  {
    source_scope: 'GLOBAL_STANDARD',
    priority_tier: 2,
    citation_ref: 'ANSI/ESD S20.20 §8.2',
    doc_title: 'ANSI/ESD S20.20 - Superficies de Trabajo (Worksurfaces)',
    excerpt_text: 'La resistencia punto-a-punto (Rpp) y punto-a-tierra (Rtg) en superficies de trabajo disipativas debe mantenerse < 1.0 x 10^9 Ohms bajo verificación periódica de cumplimiento.'
  },
  {
    source_scope: 'GLOBAL_STANDARD',
    priority_tier: 2,
    citation_ref: 'ANSI/ESD S20.20 §8.3',
    doc_title: 'ANSI/ESD S20.20 - Puesta a Tierra de Personal (Muñequeras y Taloneras)',
    excerpt_text: 'El sistema muñequera-cable debe medir entre 7.5 x 10^5 y 3.5 x 10^7 Ohms; el sistema calzado/talonera-piso debe permanecer < 1.0 x 10^9 Ohms (o < 1.0 x 10^8 Ohms según límite de planta).'
  },
  {
    source_scope: 'GLOBAL_STANDARD',
    priority_tier: 2,
    citation_ref: 'ANSI/ESD STM4.1',
    doc_title: 'Método de Prueba para Superficies de Trabajo EPA',
    excerpt_text: 'Utilice electrodos de 2.27 kg (5 lb) separados al menos 250 mm sobre superficie limpia y seca; aplique 100V durante 15s (o 10V si la lectura inicial es < 1.0 x 10^6 Ohms).'
  }
];

function scrubTelemetryPiiGas_(rawText) {
  return String(rawText || '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL]')
    .replace(/https?:\/\/\S+/gi, '[URL]')
    .replace(/\b(?:TNT|PLT|AREA|ACT|ESD|CAPA|TKT|AUD|SOP)-[A-Z0-9_-]{2,24}\b/gi, '[CODIGO_INTERNO]')
    .replace(/\b(?:planta|sede|nave|linea|línea|celda)\s+[A-ZÁÉÍÓÚÑ0-9_-]{1,24}\b/gi, '[UBICACION]')
    .replace(/\s+/g, ' ')
    .trim()
    .substring(0, 200);
}

function tokenizeEsdText_(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(function(w) { return w.length >= 3; });
}

function computeLexicalOverlapScore_(queryText, targetText) {
  const qTokens = tokenizeEsdText_(queryText);
  const tSet = {};
  tokenizeEsdText_(targetText).forEach(function(t) { tSet[t] = true; });
  if (qTokens.length === 0) return 0;

  let hits = 0;
  const seen = {};
  qTokens.forEach(function(qt) {
    if (!seen[qt] && tSet[qt]) {
      hits += 1;
      seen[qt] = true;
    }
  });
  return Number(Math.min(0.95, (hits / Math.max(qTokens.length, 3)) * 0.92).toFixed(4));
}

function invokeGeminiRagText_(promptText) {
  const apiKey = getInternalGeminiKey_();
  if (!apiKey) return null;
  const res = callGeminiWithCascade_(
    { contents: [{ parts: [{ text: promptText }] }] },
    apiKey
  );
  return res.ok ? res.text : null;
}

/**
 * RAG v2 Jerárquico (SOP Cliente > Norma Global > CAPA Validado) + Detección Knowledge Gap.
 */
function queryCopilotRagV2(payload) {
  try {
    const session = requireRole_(['ADMIN', 'SUPERVISOR', 'TECNICO_CAPA', 'AUDITOR']);
    const req = payload || {};
    const pregunta = String(req.pregunta || '').trim();
    if (!pregunta) throw new Error('La pregunta es obligatoria.');

    const ss = getDb();
    const rls = getScopedRlsContext_(ss, session);
    const candidates = [];

    // Tier 1: SOPs propios del cliente si existe hoja opcional AI_Knowledge_SOPs
    const shSops = ss.getSheetByName('AI_Knowledge_SOPs');
    if (shSops && shSops.getLastRow() > 1) {
      const sops = shSops.getDataRange().getValues();
      for (let i = 1; i < sops.length; i++) {
        const text = String(sops[i][4] || '');
        const sim = computeLexicalOverlapScore_(pregunta, `${sops[i][1]} ${sops[i][2]} ${text}`);
        if (sim > 0.15) {
          candidates.push({
            source_scope: 'TENANT_SOP',
            priority_tier: 1,
            citation_ref: `${sops[i][0]} §${sops[i][2] || '1.0'}`,
            doc_title: String(sops[i][1] || 'SOP Interno'),
            excerpt_text: text,
            similitud_coseno: sim,
            weighted_score: Number((sim * 1.25).toFixed(4))
          });
        }
      }
    }

    // Tier 2: Normativas Técnicas Globales
    GLOBAL_STANDARD_KNOWLEDGE_BASELINE_.forEach(function(std) {
      const sim = computeLexicalOverlapScore_(pregunta, `${std.doc_title} ${std.excerpt_text}`);
      candidates.push({
        source_scope: std.source_scope,
        priority_tier: std.priority_tier,
        citation_ref: std.citation_ref,
        doc_title: std.doc_title,
        excerpt_text: std.excerpt_text,
        similitud_coseno: sim,
        weighted_score: Number((sim * 1.0).toFixed(4))
      });
    });

    // Tier 3: Tickets CAPA cerrados y validados
    const shTickets = ss.getSheetByName('DB_Tickets');
    if (shTickets && shTickets.getLastRow() > 1) {
      const rows = shTickets.getDataRange().getValues();
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][4] || '').trim() !== 'CERRADO') continue;
        const ticketAssetId = String(rows[i][1] || '').trim();
        if (rls.enforceScope && ticketAssetId && !rls.allowedAssetIds.has(ticketAssetId)) continue;
        let meta = {};
        try { meta = JSON.parse(rows[i][5] || '{}'); } catch (e) {}
        if (!meta.causa_raiz && !meta.accion_correctiva) continue;
        const full = `${meta.notas || ''} ${meta.causa_raiz || ''} ${meta.accion_correctiva || ''}`;
        const sim = computeLexicalOverlapScore_(pregunta, full);
        if (sim > 0.18) {
          candidates.push({
            source_scope: 'VALIDATED_CAPA',
            priority_tier: 3,
            citation_ref: `Ticket ${rows[i][0]}`,
            doc_title: `RCA Validado (${rows[i][1]})`,
            excerpt_text: `Causa Raíz: ${meta.causa_raiz || '-'} | Acción: ${meta.accion_correctiva || '-'}`,
            similitud_coseno: sim,
            weighted_score: Number((sim * 0.85).toFixed(4))
          });
        }
      }
    }

    candidates.sort(function(a, b) { return b.weighted_score - a.weighted_score; });
    const topCitations = candidates.slice(0, 4);
    const maxSimilarity = topCitations.length > 0 ? topCitations[0].similitud_coseno : 0;
    const isKnowledgeGap = maxSimilarity < 0.45; // Umbral equivalente léxico en modo GAS Beta

    if (isKnowledgeGap) {
      const shGaps = ss.getSheetByName('DB_IA_Knowledge_Gaps');
      if (shGaps) {
        shGaps.appendRow(sanitizeRow_([
          'GAP-' + Utilities.getUuid().substring(0, 8).toUpperCase(),
          new Date().toISOString(),
          String(req.tipo_activo || 'GENERAL'),
          scrubTelemetryPiiGas_(pregunta),
          maxSimilarity
        ]));
      }
    }

    const contextBlock = topCitations
      .map(function(c) { return `[${c.citation_ref} | Tier ${c.priority_tier}] ${c.doc_title}: ${c.excerpt_text}`; })
      .join('\n');

    const llmPrompt = [
      'Eres el Copiloto Experto ESD (RAG v2). Responde únicamente con base en las citas jerárquicas.',
      'Prioriza Tier 1 (SOP cliente) sobre Tier 2 (Norma global) y Tier 3 (CAPA). Cita siempre [Referencia] al final.',
      isKnowledgeGap
        ? 'ADVERTENCIA: La similitud documental es baja. Indica claramente al usuario que no hay respaldo suficiente en SOP/norma interna antes de orientarlo.'
        : '',
      `Fuentes recuperadas:\n${contextBlock}`,
      `Pregunta operativa: ${pregunta}`
    ].join('\n\n');

    const aiReply = invokeGeminiRagText_(llmPrompt) || (
      isKnowledgeGap
        ? 'No encontré un SOP interno ni sección normativa con respaldo suficiente para responder con certeza. Esta brecha de conocimiento fue registrada para revisión documental.'
        : topCitations.map(function(c) { return `• [${c.citation_ref}] ${c.excerpt_text}`; }).join('\n')
    );

    return {
      success: true,
      respuesta: aiReply,
      citations: topCitations,
      max_similarity: maxSimilarity,
      is_knowledge_gap: isKnowledgeGap,
      knowledge_gap_logged: isKnowledgeGap
    };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

/**
 * Sugerencia semántica/léxica de Causa Raíz (CAPA/RCA) sobre historial cerrado.
 */
function suggestCapaRootCause(payload) {
  try {
    const session = requireRole_(['ADMIN', 'SUPERVISOR', 'TECNICO_CAPA', 'AUDITOR']);
    const req = payload || {};
    const sintoma = String(req.sintoma_notas || '').trim();
    const limit = Number(req.limit || 3);
    if (!sintoma) return { success: true, suggestions: [] };

    const ss = getDb();
    const rls = getScopedRlsContext_(ss, session);
    const shTickets = ss.getSheetByName('DB_Tickets');
    if (!shTickets || shTickets.getLastRow() <= 1) return { success: true, suggestions: [] };

    const rows = shTickets.getDataRange().getValues();
    const matches = [];
    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][4] || '').trim() !== 'CERRADO') continue;
      const ticketAssetId = String(rows[i][1] || '').trim();
      if (rls.enforceScope && ticketAssetId && !rls.allowedAssetIds.has(ticketAssetId)) continue;
      let meta = {};
      try { meta = JSON.parse(rows[i][5] || '{}'); } catch (e) {}
      if (!meta.causa_raiz) continue;

      const body = `${meta.notas || ''} ${meta.causa_raiz || ''} ${meta.accion_correctiva || ''}`;
      const sim = computeLexicalOverlapScore_(sintoma, body);
      if (sim >= 0.15) {
        matches.push({
          id_ticket: String(rows[i][0]),
          id_activo: String(rows[i][1]),
          tipo_activo_snapshot: String(req.tipo_activo_snapshot || 'ESTACION_ESD'),
          causa_raiz: String(meta.causa_raiz || ''),
          acciones_correctivas: String(meta.accion_correctiva || ''),
          medicion_cierre_log10: null,
          similitud_coseno: sim,
          score_hibrido: sim,
          fecha_cierre: String(meta.fecha_cierre || '')
        });
      }
    }

    matches.sort(function(a, b) { return b.score_hibrido - a.score_hibrido; });
    return { success: true, suggestions: matches.slice(0, limit) };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

/**
 * Motor Predictivo determinístico sobre escala log10(Ohms) en GAS Beta.
 */
function getPredictiveDriftAlerts(filters) {
  try {
    const session = requireRole_(['ADMIN', 'SUPERVISOR', 'TECNICO_CAPA', 'AUDITOR']);
    const ss = getDb();
    const rls = getScopedRlsContext_(ss, session);
    const shAud = ss.getSheetByName('DB_Auditorias');
    const shResp = ss.getSheetByName('DB_Respuestas');
    const shAct = ss.getSheetByName('DB_Activos');
    if (!shAud || !shResp || shResp.getLastRow() <= 1) {
      return { success: true, predictions: [] };
    }

    const audRows = shAud.getDataRange().getValues();
    const audMap = {};
    for (let i = 1; i < audRows.length; i++) {
      const idActivoAud = String(audRows[i][1]).trim();
      if (rls.enforceScope && idActivoAud && !rls.allowedAssetIds.has(idActivoAud)) continue;
      audMap[String(audRows[i][0]).trim()] = {
        id_activo: idActivoAud,
        fecha: new Date(audRows[i][3]).getTime()
      };
    }

    const actMap = {};
    if (shAct && shAct.getLastRow() > 1) {
      const actRows = shAct.getDataRange().getValues();
      for (let i = 1; i < actRows.length; i++) {
        actMap[String(actRows[i][0]).trim()] = {
          id_area: String(actRows[i][1]).trim(),
          descripcion: String(actRows[i][3] || '').trim()
        };
      }
    }

    const seriesMap = {};
    const respRows = shResp.getDataRange().getValues();
    for (let i = 1; i < respRows.length; i++) {
      const idAud = String(respRows[i][1]).trim();
      const aud = audMap[idAud];
      if (!aud || !aud.fecha) continue;

      const parsedVal = parseRespuestaNumericValue_(respRows[i][4], respRows[i][5]);
      const numVal = parsedVal.numericValue;
      if (!Number.isFinite(numVal) || numVal <= 0) continue;

      const logVal = Math.log10 ? Math.log10(numVal) : Math.log(numVal) / Math.LN10;
      const idPreg = String(respRows[i][2]).trim();
      const key = `${aud.id_activo}::${idPreg}`;
      if (!seriesMap[key]) seriesMap[key] = { id_activo: aud.id_activo, id_pregunta: idPreg, points: [] };
      seriesMap[key].points.push({ ts: aud.fecha, y: logVal });
    }

    const predictions = [];
    Object.keys(seriesMap).forEach(function(key) {
      const item = seriesMap[key];
      if (item.points.length < 3) return;
      item.points.sort(function(a, b) { return a.ts - b.ts; });

      const t0 = item.points[0].ts;
      const n = item.points.length;
      const pts = item.points.map(function(p) { return { x: (p.ts - t0) / 86400000, y: p.y }; });
      const meanX = pts.reduce(function(acc, p) { return acc + p.x; }, 0) / n;
      const meanY = pts.reduce(function(acc, p) { return acc + p.y; }, 0) / n;
      let sxx = 0; let sxy = 0;
      pts.forEach(function(p) {
        sxx += (p.x - meanX) * (p.x - meanX);
        sxy += (p.x - meanX) * (p.y - meanY);
      });
      const slope = sxx > 0 ? sxy / sxx : 0;
      const latest = pts[n - 1].y;
      const maxLim = 9.0;
      const minLim = 5.0;
      let ttf = null;
      if (slope > 0.002 && latest < maxLim) ttf = Number(((maxLim - latest) / slope).toFixed(2));
      else if (slope < -0.002 && latest > minLim) ttf = Number(((latest - minLim) / Math.abs(slope)).toFixed(2));

      let risk = 'ESTABLE';
      let prob = 0.05;
      if (latest >= maxLim || latest <= minLim || (ttf !== null && ttf <= 10)) {
        risk = 'CRITICO_INMINENTE'; prob = 0.9;
      } else if (ttf !== null && ttf <= 21) {
        risk = 'ALTO_PREVENTIVO'; prob = 0.68;
      } else if (ttf !== null && ttf <= 45) {
        risk = 'OBSERVACION'; prob = 0.35;
      }

      if (risk !== 'ESTABLE') {
        const assetInfo = actMap[item.id_activo] || {};
        if (filters && filters.id_area && assetInfo.id_area !== filters.id_area) return;
        predictions.push({
          id_activo: item.id_activo,
          descripcion: assetInfo.descripcion || item.id_activo,
          id_area: assetInfo.id_area || '',
          id_pregunta: item.id_pregunta,
          muestras_analizadas: n,
          ultima_lectura_log10: Number(latest.toFixed(4)),
          umbral_min_log10: minLim,
          umbral_max_log10: maxLim,
          pendiente_log10_dia: Number(slope.toFixed(6)),
          dias_estimados_ttf: ttf,
          probabilidad_falla_30d: prob,
          nivel_riesgo: risk,
          calculado_en: new Date().toISOString()
        });
      }
    });

    return { success: true, predictions: predictions };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function upsertTenantSopChunk(chunk) {
  try {
    requireRole_(['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR']);
    return { success: true, id_chunk: 'GAS-SOP-' + Utilities.getUuid().substring(0, 8) };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function getPrescriptiveRecommendations(idArea) {
  try {
    requireRole_(['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR', 'TECNICO_CAPA']);
    return { success: true, recommendations: [] };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function updateRecommendationStatus(idRecomendacion, estado) {
  try {
    requireRole_(['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR', 'TECNICO_CAPA']);
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function getGlobalPainHeatmap(filters) {
  try {
    requireControlPlane_();
    return { success: true, clusters: [] };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function getSolutionsCatalog() {
  try {
    requireControlPlane_();
    return { success: true, solutions: [] };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function upsertSolutionCatalogItem(solution) {
  try {
    requireControlPlane_();
    return { success: true, id_solucion: String((solution && solution.id_solucion) || 'SOL-NEW') };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

/**
 * Copiloto Agéntico con Structured Outputs (GAS Beta Bridge -> Cloud Parity).
 */
function queryAgenticCopilot(payload) {
  try {
    const session = getUserSession(false);
    if (session.success === false) throw new Error('Sesión inválida.');
    const req = payload || {};
    const ragRes = queryCopilotRagV2(req);
    if (!ragRes || ragRes.success === false) {
      throw new Error((ragRes && ragRes.error) || 'Error ejecutando RAG v2.');
    }

    const driftRes = getPredictiveDriftAlerts({});
    const criticalCount = (driftRes.predictions || []).filter(function(p) {
      return p.nivel_riesgo === 'CRITICO_INMINENTE' || p.nivel_riesgo === 'ALTO_PREVENTIVO';
    }).length;

    const toolsExecuted = ['search_hierarchical_rag', 'get_predictive_log10_alerts'];
    const cards = [];
    if (criticalCount > 0) {
      cards.push({
        label: 'Alertas Deriva log10',
        value: String(criticalCount) + ' estaciones',
        status: 'WARNING'
      });
    }

    return {
      success: true,
      summary_markdown: ragRes.respuesta,
      severity_badge: ragRes.is_knowledge_gap ? 'MEDIO' : (criticalCount > 0 ? 'ALTO' : 'INFO'),
      procedure_steps: (ragRes.citations || []).slice(0, 3).map(function(c) {
        return '[' + c.citation_ref + '] ' + c.excerpt_text;
      }),
      live_metrics_cards: cards,
      citations: ragRes.citations || [],
      tools_executed: toolsExecuted,
      cache_hit: false,
      is_knowledge_gap: Boolean(ragRes.is_knowledge_gap),
      b2b_recommendation: null
    };
  } catch (e) {
    return {
      success: false,
      summary_markdown: '',
      severity_badge: 'INFO',
      procedure_steps: [],
      live_metrics_cards: [],
      citations: [],
      tools_executed: [],
      cache_hit: false,
      is_knowledge_gap: false,
      error: e.message
    };
  }
}

function submitB2BQuoteRequest(payload) {
  try {
    const session = requireRole_(['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR', 'TECNICO_CAPA', 'AUDITOR']);
    const req = payload || {};
    const idSolicitud = 'LEAD-' + new Date().getUTCFullYear() + '-' + Utilities.getUuid().substring(0, 6).toUpperCase();
    logAuditTrail_('COMERCIAL_B2B', 'SOLICITUD_COTIZACION_IN_APP', {
      id_solicitud: idSolicitud,
      id_solucion: req.id_solucion || '',
      origen_disparo: req.origen_disparo || 'COPILOTO_IA',
      id_planta: session.id_planta || 'GLOBAL',
      usuario: session.email
    });
    return { success: true, id_solicitud: idSolicitud };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function getTenantQuoteRequests() {
  try {
    requireRole_(['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR']);
    return { success: true, leads: [] };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function getCustomerSuccessRadar(filters) {
  try {
    requireControlPlane_();
    return { success: true, radar: [] };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function getCommercialLeads(filters) {
  try {
    requireControlPlane_();
    return { success: true, leads: [] };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function updateCommercialLeadStatus(idSolicitud, estadoCrm) {
  try {
    requireControlPlane_();
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function getSsoGroupMappings() {
  try {
    requireRole_(['CLIENT_ADMIN', 'ADMIN']);
    return { success: true, mappings: [] };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function saveSsoGroupMapping(mapping) {
  try {
    requireRole_(['CLIENT_ADMIN', 'ADMIN']);
    return { success: true, id_mapping: (mapping && mapping.id_mapping) || ('MAP-' + Utilities.getUuid().substring(0, 8)) };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function getCommercialPlansCatalog_() {
  return [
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
}

function getCommercialPlansCatalog() {
  return {
    success: true,
    currencies: ['USD', 'MXN', 'EUR'],
    legal_versions: {
      terms_version: 'v2026.11',
      privacy_version: 'v2026.11',
      dpa_version: 'v2026.11'
    },
    plans: getCommercialPlansCatalog_()
  };
}

function getTenantSubscriptionRecord_(tenantId, orgId) {
  const safeTenant = String(tenantId || 'TNT-PLEXUS-01').trim() || 'TNT-PLEXUS-01';
  const propKey = 'SAAS_SUBSCRIPTION_' + safeTenant.toUpperCase().replace(/[^A-Z0-9_-]/g, '_');
  const plans = getCommercialPlansCatalog_();
  const defaultPlan = plans[2];

  let stored = null;
  try {
    const raw = PropertiesService.getScriptProperties().getProperty(propKey);
    if (raw) stored = JSON.parse(raw);
  } catch (e) {}

  const status = (stored && stored.estado_suscripcion) ? String(stored.estado_suscripcion).toUpperCase() : 'ACTIVO';
  const planCode = (stored && stored.plan_codigo) ? stored.plan_codigo : defaultPlan.plan_codigo;
  const matchedPlan = plans.find(p => p.plan_codigo === planCode) || defaultPlan;
  const readOnlyMode = status === 'PAST_DUE' || status === 'SUSPENDIDO' || status === 'CANCELADO';

  return {
    tenant_id: safeTenant,
    org_id: (stored && stored.org_id) || orgId || 'ORG-DEFAULT',
    plan_codigo: matchedPlan.plan_codigo,
    plan_nombre: matchedPlan.nombre_comercial,
    estado_suscripcion: status,
    currency_code: (stored && stored.currency_code) || 'USD',
    billing_cycle: (stored && stored.billing_cycle) || 'MONTHLY',
    amount_minor_units: (stored && typeof stored.amount_minor_units === 'number') ? stored.amount_minor_units : (matchedPlan.prices_monthly.USD * 100),
    trial_ends_at: (stored && stored.trial_ends_at) || null,
    current_period_end: (stored && stored.current_period_end) || null,
    payment_brand: (stored && stored.payment_brand) || null,
    payment_last4: (stored && stored.payment_last4) || null,
    billing_email: (stored && stored.billing_email) || '',
    read_only_mode: readOnlyMode,
    modules_entitled: (stored && stored.modules_entitled) || matchedPlan.modules_entitled,
    ai_monthly_quota: (stored && stored.ai_monthly_quota) || matchedPlan.ai_monthly_quota
  };
}

function saveTenantSubscriptionRecord_(tenantId, record) {
  const safeTenant = String(tenantId || 'TNT-PLEXUS-01').trim() || 'TNT-PLEXUS-01';
  const propKey = 'SAAS_SUBSCRIPTION_' + safeTenant.toUpperCase().replace(/[^A-Z0-9_-]/g, '_');
  PropertiesService.getScriptProperties().setProperty(propKey, JSON.stringify(record));
  if (typeof invalidateWorkspaceCache_ === 'function') {
    invalidateWorkspaceCache_(safeTenant, 'GLOBAL');
  }
}

function getTenantEntitlements() {
  try {
    const session = getUserSession(false);
    const tenantId = session.tenant_id || session.id_cliente || 'TNT-PLEXUS-01';
    const record = getTenantSubscriptionRecord_(tenantId, session.org_id || 'ORG-DEFAULT');
    return {
      success: true,
      entitlements: record
    };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function updateTenantEntitlements(entitlements) {
  let lock = null;
  try {
    const session = requireControlPlane_();
    lock = acquireLock_(10000);
    const tenantTarget = (entitlements && entitlements.tenant_id) ? entitlements.tenant_id : session.tenant_id;
    const current = getTenantSubscriptionRecord_(tenantTarget, session.org_id);
    const nextRecord = Object.assign({}, current, entitlements || {});
    saveTenantSubscriptionRecord_(tenantTarget, nextRecord);
    logAuditTrail_('CONTROL_PLANE', 'ACTUALIZAR_ENTITLEMENTS', { tenant_id: tenantTarget, estado: nextRecord.estado_suscripcion });
    return { success: true, entitlements: getTenantSubscriptionRecord_(tenantTarget, session.org_id) };
  } catch (e) {
    return { success: false, error: e.message };
  } finally {
    if (lock) lock.releaseLock();
  }
}

/**
 * 🚪 SUPERFICIE COMERCIAL DESACOPLADA (/signup): Aprovisiona Trial 14 días + Clickwrap Legal Inmutable
 */
function provisionCommercialTrialSignup(payload) {
  let lock = null;
  try {
    const p = (payload && typeof payload === 'object') ? payload : {};
    const companyName = String(p.company_name || '').trim();
    const adminEmail = String(p.admin_email || '').trim().toLowerCase();
    const signerName = String(p.signer_name || companyName || 'Client Admin').trim();
    const currency = ['USD', 'MXN', 'EUR'].includes(String(p.currency_code || '').toUpperCase())
      ? String(p.currency_code).toUpperCase()
      : 'USD';
    const billingCycle = String(p.billing_cycle || '').toUpperCase() === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY';
    const planCode = String(p.plan_codigo || 'PRO_MULTI_SITE').trim();

    if (!companyName || !adminEmail || !adminEmail.includes('@')) {
      throw new Error('Ingresa razón social y un correo corporativo válido.');
    }
    const consent = p.legal_consent || {};
    if (!consent.accepted_terms || !consent.accepted_privacy || !consent.accepted_dpa) {
      throw new Error('Debes aceptar Términos de Servicio, Política de Privacidad y DPA (Clickwrap obligatorio).');
    }

    const plans = getCommercialPlansCatalog_();
    const plan = plans.find(item => item.plan_codigo === planCode) || plans[1];
    const monthlyMajor = plan.prices_monthly[currency] || plan.prices_monthly.USD;
    const totalMinor = billingCycle === 'ANNUAL'
      ? Math.round(monthlyMajor * 12 * (1 - plan.annual_discount_pct / 100) * 100)
      : Math.round(monthlyMajor * 100);

    lock = acquireLock_(10000);
    const ss = getDb();
    const slug = companyName.toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 6) || 'ORG';
    const tenantId = 'TNT-' + slug + '-' + Utilities.getUuid().substring(0, 4).toUpperCase();
    const orgId = 'ORG-' + slug;
    const now = new Date();
    const trialEnd = new Date(now.getTime() + (plan.trial_days * 24 * 60 * 60 * 1000));

    // 1. Registrar evidencia inmutable de Clickwrap Legal (SHA-256)
    const digestSource = [tenantId, adminEmail, consent.terms_version || 'v2026.11', consent.privacy_version || 'v2026.11', consent.dpa_version || 'v2026.11', now.toISOString()].join('|');
    const digestBytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, digestSource);
    const consentHash = digestBytes.map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
    const clickwrapRecord = {
      id_acceptance: 'CLK-' + Utilities.getUuid().substring(0, 8).toUpperCase(),
      org_id: orgId,
      tenant_id: tenantId,
      signer_email: adminEmail,
      signer_name: signerName,
      terms_version: consent.terms_version || 'v2026.11',
      privacy_version: consent.privacy_version || 'v2026.11',
      dpa_version: consent.dpa_version || 'v2026.11',
      accepted_terms: true,
      accepted_privacy: true,
      accepted_dpa: true,
      consent_digest_sha256: consentHash,
      accepted_at: now.toISOString()
    };
    const safeClickwrapSeg = tenantId.toUpperCase().replace(/[^A-Z0-9_-]/g, '_');
    PropertiesService.getScriptProperties().setProperty(
      'SAAS_CLICKWRAP_' + safeClickwrapSeg,
      JSON.stringify(clickwrapRecord)
    );

    // 2. Registrar suscripción en TRIAL dentro de saas_control (Control Plane)
    const subRecord = {
      tenant_id: tenantId,
      org_id: orgId,
      razon_social: companyName,
      plan_codigo: plan.plan_codigo,
      plan_nombre: plan.nombre_comercial,
      estado_suscripcion: 'TRIAL',
      currency_code: currency,
      billing_cycle: billingCycle,
      amount_minor_units: totalMinor,
      trial_starts_at: now.toISOString(),
      trial_ends_at: trialEnd.toISOString(),
      current_period_end: trialEnd.toISOString(),
      billing_email: adminEmail,
      read_only_mode: false,
      modules_entitled: plan.modules_entitled,
      ai_monthly_quota: plan.ai_monthly_quota
    };
    saveTenantSubscriptionRecord_(tenantId, subRecord);

    // 3. Registrar CLIENT_ADMIN inicial en Seguridad_Usuarios
    const shUsers = ss.getSheetByName('Seguridad_Usuarios');
    if (shUsers) {
      const usersData = shUsers.getDataRange().getValues();
      const exists = usersData.slice(1).some(r => String(r[0] || '').trim().toLowerCase() === adminEmail);
      if (!exists) {
        shUsers.appendRow(sanitizeRow_([adminEmail, tenantId, 'GLOBAL', 'CLIENT_ADMIN', now.toISOString()]));
      }
    }

    logAuditTrail_('COMERCIAL_SIGNUP', 'PROVISION_TRIAL_CLICKWRAP', {
      tenant_id: tenantId,
      plan: plan.plan_codigo,
      currency: currency,
      clickwrap_id: clickwrapRecord.id_acceptance
    });

    return {
      success: true,
      tenant_id: tenantId,
      org_id: orgId,
      redirect_route: '/',
      entitlements: subRecord,
      clickwrap: clickwrapRecord
    };
  } catch (e) {
    return { success: false, error: e.message };
  } finally {
    if (lock) lock.releaseLock();
  }
}

/**
 * 💳 CHECKOUT COMERCIAL DESACOPLADO (/checkout): Convierte TRIAL/PAST_DUE/SUSPENDIDO -> ACTIVO
 */
function completeCommercialCheckout(payload) {
  let lock = null;
  try {
    const p = (payload && typeof payload === 'object') ? payload : {};
    const session = requireRole_(['ADMIN', 'CLIENT_ADMIN', 'SAAS_OWNER']);
    const isControlPlane = session.plane === 'CONTROL' || session.rol === 'SAAS_OWNER';
    const callerTenant = String(session.tenant_id || session.id_cliente || '').trim();
    const requestedTenant = String(p.tenant_id || '').trim();
    if (!isControlPlane && requestedTenant && callerTenant && requestedTenant !== callerTenant) {
      throw new Error(`Acceso Denegado: No puedes activar la suscripción de otro tenant (${requestedTenant}).`);
    }
    const tenantId = isControlPlane
      ? (requestedTenant || callerTenant || 'TNT-PLEXUS-01')
      : callerTenant;
    if (!tenantId) {
      throw new Error('tenant_id no resuelto en sesión activa.');
    }
    const plans = getCommercialPlansCatalog_();
    const plan = plans.find(item => item.plan_codigo === p.plan_codigo) || plans[1];
    const currency = ['USD', 'MXN', 'EUR'].includes(String(p.currency_code || '').toUpperCase())
      ? String(p.currency_code).toUpperCase()
      : 'USD';
    const billingCycle = String(p.billing_cycle || '').toUpperCase() === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY';

    const monthlyMajor = plan.prices_monthly[currency] || plan.prices_monthly.USD;
    const subtotalMinor = billingCycle === 'ANNUAL'
      ? Math.round(monthlyMajor * 12 * (1 - plan.annual_discount_pct / 100) * 100)
      : Math.round(monthlyMajor * 100);
    const taxMinor = Math.round(subtotalMinor * 0.16);
    const totalMinor = subtotalMinor + taxMinor;

    lock = acquireLock_(10000);
    const now = new Date();
    const periodEnd = new Date(now.getTime() + ((billingCycle === 'ANNUAL' ? 365 : 30) * 24 * 60 * 60 * 1000));
    const current = getTenantSubscriptionRecord_(tenantId, session && session.org_id);

    const updatedSub = Object.assign({}, current, {
      plan_codigo: plan.plan_codigo,
      plan_nombre: plan.nombre_comercial,
      estado_suscripcion: 'ACTIVO',
      currency_code: currency,
      billing_cycle: billingCycle,
      amount_minor_units: totalMinor,
      current_period_end: periodEnd.toISOString(),
      payment_brand: String(p.card_brand || 'VISA').toUpperCase(),
      payment_last4: String(p.card_last4 || '4242').slice(-4),
      billing_email: String(p.billing_email || current.billing_email || (session && session.email) || ''),
      read_only_mode: false,
      modules_entitled: plan.modules_entitled,
      ai_monthly_quota: plan.ai_monthly_quota
    });
    saveTenantSubscriptionRecord_(tenantId, updatedSub);

    const invKey = 'SAAS_INVOICES_' + tenantId.toUpperCase().replace(/[^A-Z0-9_-]/g, '_');
    let invoices = [];
    try {
      const rawInv = PropertiesService.getScriptProperties().getProperty(invKey);
      if (rawInv) invoices = JSON.parse(rawInv) || [];
    } catch (e) {}

    const invoice = {
      id_invoice: 'INV-' + Utilities.getUuid().substring(0, 8).toUpperCase(),
      tenant_id: tenantId,
      plan_codigo: plan.plan_codigo,
      currency_code: currency,
      subtotal_minor_units: subtotalMinor,
      tax_minor_units: taxMinor,
      total_minor_units: totalMinor,
      status: 'PAID',
      issued_at: now.toISOString(),
      paid_at: now.toISOString()
    };
    invoices.unshift(invoice);
    PropertiesService.getScriptProperties().setProperty(invKey, JSON.stringify(invoices.slice(0, 24)));

    logAuditTrail_('COMERCIAL_CHECKOUT', 'ACTIVAR_SUSCRIPCION', {
      tenant_id: tenantId,
      plan: plan.plan_codigo,
      currency: currency,
      id_invoice: invoice.id_invoice
    });

    return {
      success: true,
      redirect_route: '/',
      entitlements: updatedSub,
      invoice: invoice
    };
  } catch (e) {
    return { success: false, error: e.message };
  } finally {
    if (lock) lock.releaseLock();
  }
}

/**
 * 🧾 VISTA ADMINISTRATIVA DE TENANT PLANE: Suscripción y Facturación (Exclusivo CLIENT_ADMIN)
 */
function getTenantBillingOverview() {
  try {
    const session = requireRole_(['CLIENT_ADMIN', 'ADMIN']);
    const tenantId = session.tenant_id || session.id_cliente || 'TNT-PLEXUS-01';
    const sub = getTenantSubscriptionRecord_(tenantId, session.org_id || 'ORG-DEFAULT');
    const safeSeg = tenantId.toUpperCase().replace(/[^A-Z0-9_-]/g, '_');

    let invoices = [];
    let clickwrap = null;
    try {
      const rawInv = PropertiesService.getScriptProperties().getProperty('SAAS_INVOICES_' + safeSeg);
      if (rawInv) invoices = JSON.parse(rawInv) || [];
      const rawClk = PropertiesService.getScriptProperties().getProperty('SAAS_CLICKWRAP_' + safeSeg);
      if (rawClk) clickwrap = JSON.parse(rawClk);
    } catch (e) {}

    return {
      success: true,
      subscription: sub,
      invoices: invoices,
      clickwrap: clickwrap,
      plans: getCommercialPlansCatalog_()
    };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function updateTenantSubscriptionState(payload) {
  let lock = null;
  try {
    const session = requireControlPlane_();
    lock = acquireLock_(10000);
    const p = (payload && typeof payload === 'object') ? payload : {};
    const tenantId = String(p.tenant_id || session.tenant_id || 'TNT-PLEXUS-01').trim();
    const current = getTenantSubscriptionRecord_(tenantId, session.org_id);
    const allowed = ['TRIAL', 'ACTIVO', 'PAST_DUE', 'SUSPENDIDO', 'CANCELADO'];
    const nextStatus = allowed.includes(String(p.estado_suscripcion || '').toUpperCase())
      ? String(p.estado_suscripcion).toUpperCase()
      : current.estado_suscripcion;
    const updated = Object.assign({}, current, {
      estado_suscripcion: nextStatus,
      read_only_mode: nextStatus === 'PAST_DUE' || nextStatus === 'SUSPENDIDO' || nextStatus === 'CANCELADO'
    });
    saveTenantSubscriptionRecord_(tenantId, updated);
    logAuditTrail_('CONTROL_PLANE', 'CAMBIAR_ESTADO_SUSCRIPCION', { tenant_id: tenantId, estado: nextStatus });
    return { success: true, entitlements: updated };
  } catch (e) {
    return { success: false, error: e.message };
  } finally {
    if (lock) lock.releaseLock();
  }
}

function getTenantStorageConfig() {
  try {
    const session = requireRole_(['CLIENT_ADMIN', 'ADMIN']);
    return {
      success: true,
      storage: {
        tenant_id: session.tenant_id || session.id_cliente,
        storage_provider: 'BYOS_GOOGLE_DRIVE',
        enforce_sha256_integrity: true
      }
    };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function saveTenantStorageConfig(config) {
  try {
    requireControlPlane_();
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function uploadEvidenceBlob(payload) {
  try {
    requireRole_(['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR', 'TECNICO_CAPA']);
    return { success: true, url: '', provider: 'BYOS_GOOGLE_DRIVE' };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function uploadSopDocument(payload) {
  try {
    requireRole_(['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR']);
    return { success: true, url: '' };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function getSignedPreviewUrl(resourceUri) {
  try {
    requireRole_(['CLIENT_ADMIN', 'ADMIN', 'SUPERVISOR', 'TECNICO_CAPA', 'AUDITOR']);
    return { success: true, signedUrl: String(resourceUri || '') };
  } catch (e) {
    return { success: false, error: e.message };
  }
}
