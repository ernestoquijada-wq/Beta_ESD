// ==========================================
// 🏢 MÓDULO 1: ESTRUCTURA E INVENTARIO
// Backend: Mapeo Dinámico y Respuesta Rápida
// ==========================================

const normalizeHeader = (str) => {
  if (!str) return "";
  return String(str).normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");
};

const ESTRUCTURA_ALLOWED_TABLES_ = ['Cat_Plantas', 'Cat_Areas', 'DB_Activos'];

function getEstructuraData() {
  try {
    const session = requireRole_(['ADMIN', 'SUPERVISOR']);
    const ss = getDb();
    const rls = getScopedRlsContext_(ss, session);
    
    const leerTabla = (nombreHoja) => {
      const hoja = ss.getSheetByName(nombreHoja);
      if (!hoja || hoja.getLastRow() <= 1) return [];
      const data = hoja.getDataRange().getValues();
      const headers = data[0].map(normalizeHeader);
      
      const resultado = [];
      for (let i = 1; i < data.length; i++) {
        const pk = String(data[i][0]).trim();
        if (!pk) continue;
        if (rls.enforceScope) {
          if (nombreHoja === 'Cat_Plantas' && !rls.allowedPlantIds.has(pk)) continue;
          if (nombreHoja === 'Cat_Areas' && !rls.allowedAreaIds.has(pk)) continue;
          if (nombreHoja === 'DB_Activos' && !rls.allowedAssetIds.has(pk)) continue;
        }
        let obj = {};
        headers.forEach((colName, idx) => { 
          if(colName) obj[colName] = (data[i][idx] === null || data[i][idx] === undefined) ? "" : String(data[i][idx]).trim(); 
        });
        resultado.push(obj);
      }
      return resultado;
    };

    return { 
      success: true, 
      plantas: leerTabla('Cat_Plantas'), 
      areas: leerTabla('Cat_Areas'), 
      activos: leerTabla('DB_Activos'), 
      formularios: leerTabla('Cat_Formularios') 
    };
  } catch (e) { return { success: false, error: e.message }; }
}

function saveEstructuraItem(tabla, itemObj, idField) {
  let lock = null;
  try {
    const session = requireRole_(['ADMIN', 'SUPERVISOR']);
    if (typeof assertSubscriptionWritable_ === 'function') assertSubscriptionWritable_(session);
    if (!ESTRUCTURA_ALLOWED_TABLES_.includes(tabla)) {
      throw new Error(`Operación no permitida sobre la tabla: ${tabla}`);
    }
    lock = acquireLock_(10000);
    const ss = getDb();
    const sh = ss.getSheetByName(tabla);
    if (!sh) throw new Error(`No existe la tabla ${tabla}.`);
    
    let isNew = false;
    if (!itemObj[idField] || itemObj._isNew) {
      isNew = true;
      delete itemObj._isNew;
      if (!itemObj[idField]) {
        if (tabla === 'DB_Activos') {
          const existingRows = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().flat() : [];
          let maxNum = existingRows.length;
          existingRows.forEach(val => {
            const m = String(val || '').match(/^ESD-(\d{1,6})$/i);
            if (m && parseInt(m[1], 10) > maxNum) maxNum = parseInt(m[1], 10);
          });
          itemObj[idField] = 'ESD-' + String(maxNum + 1).padStart(4, '0');
        } else {
          const prefijos = { 'Cat_Plantas': 'PLN', 'Cat_Areas': 'ARE', 'DB_Activos': 'ESD' };
          itemObj[idField] = (prefijos[tabla] || 'ID') + "-" + Utilities.getUuid().substring(0,8).toUpperCase();
        }
      }
      if (tabla === 'DB_Activos' && !itemObj.fecha_registro) itemObj.fecha_registro = new Date().toISOString();
      if (tabla === 'Cat_Plantas') {
        const callerTenant = String(session.tenant_id || session.id_cliente || 'GLOBAL').trim();
        if (session.plane !== 'CONTROL' && session.rol !== 'SAAS_OWNER') {
          itemObj.id_cliente = callerTenant;
        } else if (!itemObj.id_cliente) {
          itemObj.id_cliente = callerTenant;
        }
      }
    }

    // Auto-sanación de columnas espaciales (coord_x, coord_y) en DB_Activos si aún tiene 6 columnas
    if (tabla === 'DB_Activos' && sh.getLastColumn() < 8) {
      sh.getRange(1, 7, 1, 2).setValues([['coord_x', 'coord_y']]).setFontWeight('bold').setBackground('#1e293b').setFontColor('white');
    }

    // 🧠 MAPEO INTELIGENTE: Escribe el dato en la columna correcta sin hardcodear
    const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(normalizeHeader);
    let rowData = new Array(headers.length).fill("");
    
    headers.forEach((colName, index) => {
      if (colName && itemObj[colName] !== undefined) {
        rowData[index] = itemObj[colName];
      }
    });

    const safeRowData = sanitizeRow_(rowData);

    if (isNew) {
      sh.appendRow(safeRowData);
    } else {
      const data = sh.getDataRange().getValues();
      let found = false;
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][0]).trim() === String(itemObj[idField]).trim()) {
          sh.getRange(i + 1, 1, 1, safeRowData.length).setValues([safeRowData]);
          found = true;
          break;
        }
      }
      if (!found) sh.appendRow(safeRowData);
    }
    
    logAuditTrail_('ESTRUCTURA', isNew ? 'CREAR_REGISTRO' : 'ACTUALIZAR_REGISTRO', {
      tabla: tabla,
      id: itemObj[idField]
    });

    // Retornamos el objeto procesado para que Vue lo inyecte al instante
    return { success: true, item: itemObj, isNew: isNew };
  } catch (e) {
    return { success: false, error: e.message }; 
  } finally {
    if (lock) lock.releaseLock();
  }
}

function deleteEstructuraItem(tabla, idValue) {
  let lock = null;
  try {
    const session = requireRole_(['ADMIN', 'SUPERVISOR']);
    if (typeof assertSubscriptionWritable_ === 'function') assertSubscriptionWritable_(session);
    if (!ESTRUCTURA_ALLOWED_TABLES_.includes(tabla)) {
      throw new Error(`Operación no permitida sobre la tabla: ${tabla}`);
    }
    lock = acquireLock_(10000);
    const ss = getDb();
    const sh = ss.getSheetByName(tabla);
    if (!sh) throw new Error(`No existe la tabla ${tabla}.`);
    const data = sh.getDataRange().getValues();
    
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]).trim() === String(idValue).trim()) {
        sh.deleteRow(i + 1);
        logAuditTrail_('ESTRUCTURA', 'ELIMINAR_REGISTRO', { tabla: tabla, id: idValue });
        return { success: true };
      }
    }
    throw new Error("Registro no encontrado.");
  } catch (e) {
    return { success: false, error: e.message }; 
  } finally {
    if (lock) lock.releaseLock();
  }
}

/**
 * 🗺️ GUARDADO RÁPIDO DE COORDENADAS ESPACIALES + AUTODETECCIÓN DE ZONA (RAY-CASTING)
 */
function saveStationCoordinates(idActivo, coordX, coordY, detectedAreaId) {
  let lock = null;
  try {
    const session = requireRole_(['ADMIN', 'SUPERVISOR']);
    if (typeof assertSubscriptionWritable_ === 'function') assertSubscriptionWritable_(session);
    lock = acquireLock_(10000);
    const ss = getDb();
    const sh = ss.getSheetByName('DB_Activos');
    if (!sh) throw new Error('No existe la tabla DB_Activos.');

    if (sh.getLastColumn() < 8) {
      sh.getRange(1, 7, 1, 2).setValues([['coord_x', 'coord_y']]).setFontWeight('bold').setBackground('#1e293b').setFontColor('white');
    }

    const data = sh.getDataRange().getValues();
    const cleanId = String(idActivo || '').trim().toUpperCase();
    const x = Math.max(2, Math.min(98, Number(coordX) || 50));
    const y = Math.max(2, Math.min(98, Number(coordY) || 50));
    const cleanAreaId = detectedAreaId ? String(detectedAreaId).trim() : '';

    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]).trim().toUpperCase() === cleanId) {
        sh.getRange(i + 1, 7, 1, 2).setValues([[x, y]]);
        if (cleanAreaId) {
          sh.getRange(i + 1, 2).setValue(cleanAreaId);
        }
        logAuditTrail_('MAPA_ESPACIAL', 'UBICAR_ESTACION', {
          id_activo: cleanId,
          coord_x: x,
          coord_y: y,
          id_area_auto: cleanAreaId || 'SIN_CAMBIO'
        });
        return { success: true, id_activo: cleanId, coord_x: x, coord_y: y, id_area: cleanAreaId };
      }
    }
    throw new Error(`No se encontró la estación ${cleanId}.`);
  } catch (e) {
    return { success: false, error: e.message };
  } finally {
    if (lock) lock.releaseLock();
  }
}

/**
 * 🏗️ GUARDADO DE CONFIGURACIÓN DINÁMICA DEL MAPA POR PLANTA (BLUEPRINT URL + POLÍGONOS DE ZONAS)
 */
function saveFloorplanConfig(idPlanta, configObj) {
  let lock = null;
  try {
    const session = requireRole_(['ADMIN', 'SUPERVISOR']);
    if (typeof assertSubscriptionWritable_ === 'function') assertSubscriptionWritable_(session);
    lock = acquireLock_(10000);
    const ss = getDb();
    const sh = ss.getSheetByName('Cat_Plantas');
    if (!sh) throw new Error('No existe la tabla Cat_Plantas.');

    if (sh.getLastColumn() < 6) {
      sh.getRange(1, 6).setValue('config_mapa_json').setFontWeight('bold').setBackground('#1e293b').setFontColor('white');
    }

    const payload = Object.assign({}, configObj || {}, {
      id_planta: idPlanta || 'GLOBAL',
      updated_at: new Date().toISOString(),
      updated_by: session.email || 'ADMIN'
    });
    const jsonStr = JSON.stringify(payload);

    const data = sh.getDataRange().getValues();
    const targetId = String(idPlanta || '').trim();
    if (!targetId) {
      throw new Error('id_planta es obligatorio para guardar el plano espacial.');
    }
    let updatedRow = -1;

    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]).trim() === targetId) {
        updatedRow = i + 1;
        break;
      }
    }
    if (updatedRow === -1) {
      throw new Error(`Planta no encontrada en Cat_Plantas: ${targetId}`);
    }

    sh.getRange(updatedRow, 6).setValue(jsonStr);

    logAuditTrail_('MAPA_ESPACIAL', 'GUARDAR_LAYOUT_ZONAS', {
      id_planta: targetId || 'GLOBAL',
      zonas_count: Array.isArray(payload.zones) ? payload.zones.length : 0
    });

    return { success: true, config: payload };
  } catch (e) {
    return { success: false, error: e.message };
  } finally {
    if (lock) lock.releaseLock();
  }
}
