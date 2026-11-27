// ==========================================
// 📋 MÓDULO 2: CALIDAD (Motor Dinámico EAV)
// Backend: Gestión de Preguntas y Formularios
// ==========================================

function getCalidadData() {
  try {
    requireRole_(['ADMIN', 'SUPERVISOR']);
    const ss = getDb();
    const clean = (v) => (v === null || v === undefined) ? "" : String(v).trim();
    
    // Leer Preguntas (Incluye soporte polimórfico config_json en Columna F)
    const preguntas = [];
    const shPreg = ss.getSheetByName('Cat_Preguntas');
    if (shPreg && shPreg.getLastRow() > 1) {
      const data = shPreg.getDataRange().getValues();
      for(let i=1; i<data.length; i++) {
        let parsedConfig = null;
        const rawJson = data[i].length > 5 ? clean(data[i][5]) : "";
        if (rawJson) {
          try { parsedConfig = JSON.parse(rawJson); } catch (err) { parsedConfig = null; }
        }
        preguntas.push({
          id_pregunta: clean(data[i][0]),
          enunciado: clean(data[i][1]),
          tipo_respuesta: clean(data[i][2]),
          requerido: String(data[i][3]).toUpperCase() === 'TRUE',
          ayuda_visual: clean(data[i][4]),
          config: parsedConfig
        });
      }
    }

    // Leer Formularios
    const formularios = [];
    const shForm = ss.getSheetByName('Cat_Formularios');
    if (shForm && shForm.getLastRow() > 1) {
      const data = shForm.getDataRange().getValues();
      for(let i=1; i<data.length; i++) {
        formularios.push({
          id_formulario: clean(data[i][0]),
          nombre_formulario: clean(data[i][1]),
          descripcion: clean(data[i][2])
        });
      }
    }

    // Leer Relaciones (El Checklist, Iteraciones, Límites, Alertas y Modos)
    const relaciones = [];
    const shRel = ss.getSheetByName('Rel_Form_Preguntas');
    if (shRel && shRel.getLastRow() > 1) {
      const data = shRel.getDataRange().getValues();
      for(let i=1; i<data.length; i++) {
        relaciones.push({
          id_relacion: clean(data[i][0]),
          id_formulario: clean(data[i][1]),
          id_pregunta: clean(data[i][2]),
          orden: parseInt(data[i][3]) || 1,
          num_iteraciones: parseInt(data[i][4]) || 1,
          limite_inferior: data[i][5] === "" ? null : Number(data[i][5]),
          limite_superior: data[i][6] === "" ? null : Number(data[i][6]),
          tolerancia: data[i][7] === "" ? null : Number(data[i][7]),
          alerta_ok: clean(data[i][8]) || 'RANGO ACEPTABLE (OK)',
          alerta_risk: clean(data[i][9]) || 'ALERTA: CERCA DEL LÍMITE',
          alerta_fail_up: clean(data[i][10]) || 'REPROBADO: EXCEDE LÍMITE SUPERIOR',
          alerta_fail_down: clean(data[i][11]) || 'REPROBADO: DEBAJO DEL LÍMITE INFERIOR',
          // 🔥 NUEVOS CAMPOS: Modos de Operación (Columnas M y N)
          aplica_auditoria: clean(data[i][12]) === "" ? true : String(data[i][12]).toUpperCase() === 'TRUE',
          aplica_verificacion: clean(data[i][13]) === "" ? false : String(data[i][13]).toUpperCase() === 'TRUE'
        });
      }
    }

    return { success: true, preguntas, formularios, relaciones };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

function savePregunta(obj) {
  let lock = null;
  try {
    const session = requireRole_(['ADMIN', 'SUPERVISOR']);
    if (typeof assertSubscriptionWritable_ === 'function') assertSubscriptionWritable_(session);
    lock = acquireLock_(10000);
    const ss = getDb();
    const sh = ss.getSheetByName('Cat_Preguntas');
    const id = obj.id_pregunta || "PRG-" + Utilities.getUuid().substring(0,8).toUpperCase();
    const configJsonStr = obj.config ? JSON.stringify(obj.config) : "";

    // Auto-sanación de cabecera si Cat_Preguntas aún tiene 5 columnas
    if (sh.getLastColumn() < 6) {
      sh.getRange(1, 6).setValue('config_json').setFontWeight('bold').setBackground('#1e293b').setFontColor('white');
    }
    
    const data = sh.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]).trim() === String(id).trim()) {
        sh.getRange(i + 1, 2, 1, 5).setValues([sanitizeRow_([
          obj.enunciado,
          obj.tipo_respuesta,
          Boolean(obj.requerido),
          obj.ayuda_visual || "",
          configJsonStr
        ])]);
        logAuditTrail_('CALIDAD', 'ACTUALIZAR_PREGUNTA', { id_pregunta: id, tipo: obj.tipo_respuesta });
        return { success: true, id };
      }
    }
    sh.appendRow(sanitizeRow_([
      id,
      obj.enunciado,
      obj.tipo_respuesta,
      Boolean(obj.requerido),
      obj.ayuda_visual || "",
      configJsonStr
    ]));
    logAuditTrail_('CALIDAD', 'CREAR_PREGUNTA', { id_pregunta: id, tipo: obj.tipo_respuesta });
    return { success: true, id };
  } catch (e) {
    return { success: false, error: e.message };
  } finally {
    if (lock) lock.releaseLock();
  }
}

function deletePregunta(id) {
  let lock = null;
  try {
    requireRole_(['ADMIN', 'SUPERVISOR']);
    lock = acquireLock_(10000);
    const ss = getDb();
    const cleanId = String(id || '').trim();
    if (!cleanId) throw new Error('ID de pregunta inválido.');

    const shPreg = ss.getSheetByName('Cat_Preguntas');
    if (!shPreg || shPreg.getLastRow() <= 1) throw new Error('No se encontró el catálogo de preguntas.');

    const dataPreg = shPreg.getDataRange().getValues();
    let deleted = false;
    for (let i = dataPreg.length - 1; i >= 1; i--) {
      if (String(dataPreg[i][0]).trim() === cleanId) {
        shPreg.deleteRow(i + 1);
        deleted = true;
        break;
      }
    }
    if (!deleted) throw new Error('La pregunta especificada no existe.');

    // Limpiar referencias huérfanas en Rel_Form_Preguntas en lote
    const shRel = ss.getSheetByName('Rel_Form_Preguntas');
    if (shRel && shRel.getLastRow() > 1) {
      const relData = shRel.getDataRange().getValues();
      const keptRows = [];
      for (let i = 1; i < relData.length; i++) {
        if (String(relData[i][2]).trim() !== cleanId) {
          const padded = relData[i].slice(0, 14);
          while (padded.length < 14) padded.push('');
          keptRows.push(padded);
        }
      }
      shRel.getRange(2, 1, relData.length - 1, 14).clearContent();
      if (keptRows.length > 0) {
        shRel.getRange(2, 1, keptRows.length, 14).setValues(keptRows);
      }
    }

    logAuditTrail_('CALIDAD', 'ELIMINAR_PREGUNTA', { id_pregunta: cleanId });
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  } finally {
    if (lock) lock.releaseLock();
  }
}

function saveFormulario(payload) {
  let lock = null;
  try {
    requireRole_(['ADMIN', 'SUPERVISOR']);
    lock = acquireLock_(10000);
    const ss = getDb();
    
    // 1. Guardar Formulario
    const shForm = ss.getSheetByName('Cat_Formularios');
    const formId = payload.id_formulario || "FRM-" + Utilities.getUuid().substring(0,8).toUpperCase();
    const formData = shForm.getDataRange().getValues();
    let isNewForm = true;
    for (let i = 1; i < formData.length; i++) {
      if (String(formData[i][0]) === formId) {
        shForm.getRange(i + 1, 2, 1, 2).setValues([sanitizeRow_([payload.nombre_formulario, payload.descripcion || ""])]);
        isNewForm = false; break;
      }
    }
    if (isNewForm) shForm.appendRow(sanitizeRow_([formId, payload.nombre_formulario, payload.descripcion || ""]));

    // 2. Reescritura Batch de Relaciones (Evita deleteRow en bucle y timeouts)
    const shRel = ss.getSheetByName('Rel_Form_Preguntas');
    const relData = shRel.getDataRange().getValues();
    const otherFormRows = [];
    for (let i = 1; i < relData.length; i++) {
      if (String(relData[i][1]).trim() !== String(formId).trim()) {
        const row14 = relData[i].slice(0, 14);
        while (row14.length < 14) row14.push("");
        otherFormRows.push(row14);
      }
    }

    const relacionesArray = payload.relaciones || [];
    const newFormRows = relacionesArray.map((r, index) => sanitizeRow_([
      "REL-" + Utilities.getUuid().substring(0,8).toUpperCase(),
      formId,
      r.id_pregunta,
      index + 1, // Orden
      r.num_iteraciones || 1,
      r.limite_inferior !== null && r.limite_inferior !== undefined ? r.limite_inferior : "",
      r.limite_superior !== null && r.limite_superior !== undefined ? r.limite_superior : "",
      r.tolerancia !== null && r.tolerancia !== undefined ? r.tolerancia : 0.8,
      r.alerta_ok || 'RANGO ACEPTABLE (OK)',
      r.alerta_risk || 'ALERTA: CERCA DEL LÍMITE',
      r.alerta_fail_up || 'REPROBADO: EXCEDE LÍMITE SUPERIOR',
      r.alerta_fail_down || 'REPROBADO: DEBAJO DEL LÍMITE INFERIOR',
      r.aplica_auditoria !== false,
      r.aplica_verificacion === true
    ]));

    const finalRelRows = [...otherFormRows, ...newFormRows];
    if (relData.length > 1) {
      shRel.getRange(2, 1, relData.length - 1, 14).clearContent();
    }
    if (finalRelRows.length > 0) {
      shRel.getRange(2, 1, finalRelRows.length, 14).setValues(finalRelRows);
    }

    logAuditTrail_('CALIDAD', isNewForm ? 'CREAR_FORMULARIO' : 'ACTUALIZAR_FORMULARIO', {
      id_formulario: formId,
      metricas: (relacionesArray || []).length
    });
    return { success: true, formId };
  } catch (e) {
    return { success: false, error: e.message };
  } finally {
    if (lock) lock.releaseLock();
  }
}
