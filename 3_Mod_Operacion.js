// ==========================================
// ⚡ MÓDULO 3: OPERACIÓN (Modo Kiosco)
// ==========================================

function getAssetForKiosk(assetId) {
  try {
    const session = requireRole_(['ADMIN', 'SUPERVISOR', 'TECNICO_CAPA', 'AUDITOR']);
    const ss = getDb();
    const rls = getScopedRlsContext_(ss, session);
    const clean = (v) => (v === null || v === undefined) ? "" : String(v).trim();
    const id = clean(assetId).toUpperCase();
    
    // 1. Buscar el Activo
    const shActivos = ss.getSheetByName('DB_Activos');
    const dataActivos = shActivos.getDataRange().getValues();
    let activo = null;
    let idAreaActivo = "";
    
    for (let i = 1; i < dataActivos.length; i++) {
      if (clean(dataActivos[i][0]).toUpperCase() === id) {
        idAreaActivo = clean(dataActivos[i][1]);
        activo = {
          id_activo: clean(dataActivos[i][0]),
          id_area: idAreaActivo,
          id_formulario: clean(dataActivos[i][2]),
          descripcion: clean(dataActivos[i][3]),
          estado: clean(dataActivos[i][4])
        };
        break;
      }
    }
    
    if (!activo) throw new Error(`El equipo ${id} no existe en la base de datos.`);
    if (rls.enforceScope && !rls.allowedAssetIds.has(activo.id_activo)) {
      throw new Error(`Acceso Denegado: El equipo ${id} está fuera de tu planta o tenant asignado.`);
    }
    if (!activo.id_formulario) throw new Error(`El equipo ${id} no tiene un Checklist asignado.`);
    if (activo.estado !== 'ACTIVO' && activo.estado !== 'FALLA') {
      throw new Error(`El equipo ${id} está marcado como ${activo.estado}.`);
    }

    // 🔥 2. BUSCAR UBICACIÓN (ÁREA Y PLANTA)
    let nombreArea = "Área Desconocida";
    let idPlanta = "";
    let nombrePlanta = "Planta Desconocida";
    
    const dataAreas = ss.getSheetByName('Cat_Areas').getDataRange().getValues();
    for(let i = 1; i < dataAreas.length; i++) {
      if (clean(dataAreas[i][0]) === idAreaActivo) {
        idPlanta = clean(dataAreas[i][1]);
        nombreArea = clean(dataAreas[i][2]);
        break;
      }
    }
    
    const dataPlantas = ss.getSheetByName('Cat_Plantas').getDataRange().getValues();
    for(let i = 1; i < dataPlantas.length; i++) {
      if (clean(dataPlantas[i][0]) === idPlanta) {
        nombrePlanta = clean(dataPlantas[i][2]);
        break;
      }
    }
    
    // Inyectar ubicación completa al activo
    activo.ubicacion_completa = `${nombrePlanta} • ${nombreArea}`;

    // 3. Recuperar el Formulario y sus Preguntas
    const shRel = ss.getSheetByName('Rel_Form_Preguntas');
    const shPreg = ss.getSheetByName('Cat_Preguntas');
    
    const relData = shRel.getDataRange().getValues();
    const pregData = shPreg.getDataRange().getValues();
    
    const preguntasMap = {};
    for (let i = 1; i < pregData.length; i++) {
      let parsedConfig = null;
      const rawJson = pregData[i].length > 5 ? clean(pregData[i][5]) : "";
      if (rawJson) {
        try { parsedConfig = JSON.parse(rawJson); } catch (err) { parsedConfig = null; }
      }
      preguntasMap[clean(pregData[i][0])] = {
        enunciado: clean(pregData[i][1]),
        tipo_respuesta: clean(pregData[i][2]),
        requerido: String(pregData[i][3]).toUpperCase() === 'TRUE',
        ayuda_visual: clean(pregData[i][4]),
        config: parsedConfig
      };
    }

    const checklist = [];
    for (let i = 1; i < relData.length; i++) {
      if (clean(relData[i][1]) === activo.id_formulario) {
        const rel = parseFormQuestionRelRow_(relData[i]);
        const pDef = preguntasMap[rel.id_pregunta];
        if (pDef) {
          checklist.push({
            id_pregunta: rel.id_pregunta,
            enunciado: pDef.enunciado,
            tipo_respuesta: pDef.tipo_respuesta,
            requerido: pDef.requerido,
            ayuda_visual: pDef.ayuda_visual,
            config: pDef.config || null,
            orden: rel.orden,
            num_iteraciones: rel.num_iteraciones,
            limite_inferior: rel.limite_inferior,
            limite_superior: rel.limite_superior,
            tolerancia: rel.tolerancia,
            alerta_ok: rel.alerta_ok,
            alerta_risk: rel.alerta_risk,
            alerta_fail_up: rel.alerta_fail_up,
            alerta_fail_down: rel.alerta_fail_down,
            aplica_auditoria: rel.aplica_auditoria,
            aplica_verificacion: rel.aplica_verificacion
          });
        }
      }
    }
    
    if (checklist.length === 0) throw new Error(`El checklist asignado (${activo.id_formulario}) está vacío.`);
    checklist.sort((a, b) => a.orden - b.orden);

    return { success: true, activo, checklist };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function saveKioskAudit(payload) {
  let lock = null;
  try {
    const session = requireRole_(['ADMIN', 'SUPERVISOR', 'TECNICO_CAPA', 'AUDITOR']);
    if (typeof assertSubscriptionWritable_ === 'function') assertSubscriptionWritable_(session);
    if (!payload || !String(payload.id_activo || '').trim()) {
      throw new Error('id_activo es obligatorio para registrar auditoría.');
    }
    lock = acquireLock_(10000);
    const ss = getDb();
    const rls = getScopedRlsContext_(ss, session);
    const cleanAssetId = String(payload.id_activo).trim();
    if (rls.enforceScope && !rls.allowedAssetIds.has(cleanAssetId)) {
      throw new Error(`Acceso Denegado: El equipo ${cleanAssetId} está fuera de tu planta o tenant asignado.`);
    }

    const respuestas = Array.isArray(payload.respuestas) ? payload.respuestas : [];
    const hasFailedReading = respuestas.some(r => {
      const ev = String(r && r.resultado_evaluacion || '').trim().toUpperCase();
      return ev === 'FAIL' || ev === 'FALLA' || ev === 'REPROBADO';
    });
    const rawDictamen = String(payload.dictamen_final || 'CUMPLE').trim().toUpperCase();
    const dictamenFinal = (hasFailedReading || rawDictamen === 'NO CUMPLE' || rawDictamen === 'FALLA')
      ? 'NO CUMPLE'
      : 'CUMPLE';

    const userEmail = session.email || 'kiosco@sistema.com';
    const auditId = "AUD-" + Utilities.getUuid().substring(0,8).toUpperCase();
    
    const shAud = ss.getSheetByName('DB_Auditorias');
    const fechaFin = new Date();
    const fechaInicio = new Date(payload.fecha_inicio || fechaFin.getTime() - 60000);
    const segundos = Math.round((fechaFin.getTime() - fechaInicio.getTime()) / 1000);
    const modoEjecucion = payload.modo_ejecucion || 'AUDITORIA';
    
    shAud.appendRow(sanitizeRow_([
      auditId, 
      cleanAssetId, 
      fechaInicio.toISOString(), 
      fechaFin.toISOString(), 
      userEmail, 
      dictamenFinal, 
      segundos,
      modoEjecucion
    ]));

    const shResp = ss.getSheetByName('DB_Respuestas');
    if (respuestas.length > 0) {
      const rowsToInsert = respuestas.map(r => sanitizeRow_([
        "RES-" + Utilities.getUuid().substring(0,8).toUpperCase(),
        auditId,
        r.id_pregunta,
        r.num_iteracion,
        (r.valor_principal !== null && r.valor_principal !== undefined) ? r.valor_principal : "",
        (r.valor_secundario !== null && r.valor_secundario !== undefined) ? r.valor_secundario : "",
        r.resultado_evaluacion || "N/A"
      ]));
      shResp.getRange(shResp.getLastRow() + 1, 1, rowsToInsert.length, 7).setValues(rowsToInsert);
    }

    const shActivos = ss.getSheetByName('DB_Activos');
    const dataActivos = shActivos.getDataRange().getValues();
    for (let i = 1; i < dataActivos.length; i++) {
      if (String(dataActivos[i][0]).trim().toUpperCase() === cleanAssetId.toUpperCase()) {
        const nuevoEstado = dictamenFinal === 'NO CUMPLE' ? 'FALLA' : 'ACTIVO';
        shActivos.getRange(i + 1, 5).setValue(nuevoEstado);
        break;
      }
    }

    if (dictamenFinal === 'NO CUMPLE') {
        const shTkt = ss.getSheetByName('DB_Tickets');
        const tktId = "TKT-" + Utilities.getUuid().substring(0,8).toUpperCase();
        
        const fallas = respuestas.filter(r => {
          const ev = String(r && r.resultado_evaluacion || '').trim().toUpperCase();
          return ev === 'FAIL' || ev === 'FALLA' || ev === 'REPROBADO';
        });
        let resumen = "Falla detectada durante evaluación en Kiosco";
        if (fallas.length > 0) {
          resumen = fallas.map(f => {
            let valStr = f.valor_principal;
            if (f.valor_secundario !== "" && f.valor_secundario !== null && f.valor_secundario !== undefined) {
              valStr += " x 10^" + f.valor_secundario;
            }
            return `${f.enunciado || f.id_pregunta} (Lectura ${f.num_iteracion}: ${valStr})`;
          }).join(" | ");
        }

        const jsonDatos = {
          origen: modoEjecucion === 'VERIFICACION' ? 'VERIFICACION' : 'KIOSCO',
          notas: `El equipo reprobó en: ${resumen}`
        };

        shTkt.appendRow(sanitizeRow_([
          tktId, 
          cleanAssetId, 
          auditId, 
          fechaFin.toISOString(), 
          "ABIERTO", 
          JSON.stringify(jsonDatos)
        ]));
    }

    if (typeof invalidateWorkspaceCache_ === 'function') {
      invalidateWorkspaceCache_(session.tenant_id || session.id_cliente, session.id_planta);
    }
    logAuditTrail_('KIOSCO', 'REGISTRAR_AUDITORIA', {
      id_auditoria: auditId,
      id_activo: cleanAssetId,
      dictamen: dictamenFinal,
      modo: modoEjecucion
    });
    return { success: true, auditId, dictamen: dictamenFinal };
  } catch (e) {
    return { success: false, error: e.message };
  } finally {
    if (lock) lock.releaseLock();
  }
}
