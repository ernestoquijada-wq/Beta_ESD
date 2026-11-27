// ==========================================
// 🛠️ MÓDULO 4: CAPA (Tickets y Evidencias)
// Backend: Gestión de Fallas y Reparaciones
// ==========================================

function getCAPAData() {
  try {
    const session = requireRole_(['ADMIN', 'SUPERVISOR', 'TECNICO_CAPA']);
    const ss = getDb();
    const rls = getScopedRlsContext_(ss, session);
    const clean = (v) => (v === null || v === undefined) ? "" : String(v).trim();
    
    const shTickets = ss.getSheetByName('DB_Tickets');
    if (!shTickets || shTickets.getLastRow() <= 1) return { success: true, tickets: [] };
    
    const dataTickets = shTickets.getDataRange().getValues();
    const dataActivos = ss.getSheetByName('DB_Activos').getDataRange().getValues();
    
    const activosMap = {};
    for (let i = 1; i < dataActivos.length; i++) {
      activosMap[clean(dataActivos[i][0])] = {
        descripcion: clean(dataActivos[i][3]),
        id_area: clean(dataActivos[i][1])
      };
    }

    const evidenciasMap = {};
    const shEvidencias = ss.getSheetByName('DB_Evidencias');
    if (shEvidencias && shEvidencias.getLastRow() > 1) {
      const dataEvid = shEvidencias.getDataRange().getValues();
      for (let eIdx = 1; eIdx < dataEvid.length; eIdx++) {
        const tId = clean(dataEvid[eIdx][1]);
        const evUrl = clean(dataEvid[eIdx][3]);
        if (tId && evUrl) {
          if (!evidenciasMap[tId]) evidenciasMap[tId] = [];
          evidenciasMap[tId].push(evUrl);
        }
      }
    }

    const tickets = [];
    for (let i = 1; i < dataTickets.length; i++) {
      const idTicket = clean(dataTickets[i][0]);
      const idActivo = clean(dataTickets[i][1]);
      if (rls.enforceScope && idActivo && !rls.allowedAssetIds.has(idActivo)) continue;
      let jsonData = {};
      try { jsonData = JSON.parse(dataTickets[i][5] || '{}'); } catch(e){}

      tickets.push({
        id_ticket: idTicket,
        id_activo: idActivo,
        descripcion_activo: activosMap[idActivo] ? activosMap[idActivo].descripcion : 'Desconocido',
        id_auditoria_origen: clean(dataTickets[i][2]),
        fecha_apertura: clean(dataTickets[i][3]),
        fecha_creacion: clean(dataTickets[i][3]),
        estado: clean(dataTickets[i][4]), 
        notas: jsonData.notas || 'Sin notas iniciales',
        origen: jsonData.origen || 'KIOSCO',
        causa_raiz: jsonData.causa_raiz || '',
        accion_correctiva: jsonData.accion_correctiva || '',
        medicion_cierre: jsonData.medicion_cierre || '',
        fecha_cierre: jsonData.fecha_cierre || '',
        reparado_por: jsonData.reparado_por || jsonData.tecnico_reparacion || '',
        evidencias: evidenciasMap[idTicket] || []
      });
    }

    tickets.sort((a, b) => {
      if (a.estado === 'ABIERTO' && b.estado === 'CERRADO') return -1;
      if (a.estado === 'CERRADO' && b.estado === 'ABIERTO') return 1;
      return new Date(b.fecha_apertura) - new Date(a.fecha_apertura);
    });

    return { success: true, tickets };
  } catch (e) { return { success: false, error: e.message }; }
}

/**
 * 📁 RESOLUCIÓN SEGURA DE CARPETA DE EVIDENCIAS EN DRIVE
 * Compatible con Unidades Compartidas (Shared Drives) y configuración por ScriptProperties.
 */
function getEvidenceFolder_(ss) {
  const customFolderId = PropertiesService.getScriptProperties().getProperty('EVIDENCE_FOLDER_ID');
  if (customFolderId) {
    try { return DriveApp.getFolderById(customFolderId); } catch (e) {}
  }

  const folderName = SYS_CONFIG.DEFAULT_EVIDENCE_FOLDER || "EVIDENCIAS_REPARACION_ESD";
  let parentFolder = null;
  try {
    const parents = DriveApp.getFileById(ss.getId()).getParents();
    if (parents.hasNext()) parentFolder = parents.next();
  } catch (e) {}

  if (!parentFolder) parentFolder = DriveApp.getRootFolder();

  const folders = parentFolder.getFoldersByName(folderName);
  return folders.hasNext() ? folders.next() : parentFolder.createFolder(folderName);
}

function resolveTicket(payload) {
  let lock = null;
  try {
    const session = requireRole_(['ADMIN', 'SUPERVISOR', 'TECNICO_CAPA']);
    if (typeof assertSubscriptionWritable_ === 'function') assertSubscriptionWritable_(session);
    lock = acquireLock_(15000);
    const ss = getDb();
    const shTickets = ss.getSheetByName('DB_Tickets');
    const shEvidencias = ss.getSheetByName('DB_Evidencias');
    const dataTickets = shTickets.getDataRange().getValues();

    // 0. Validar existencia y estado del ticket ANTES de cualquier efecto secundario (idempotencia)
    const targetTicketId = String(payload && payload.id_ticket || '').trim();
    if (!targetTicketId) {
      throw new Error('id_ticket es obligatorio para resolver un ticket CAPA.');
    }
    let ticketRowIdx = -1;
    for (let i = 1; i < dataTickets.length; i++) {
      if (String(dataTickets[i][0]).trim() === targetTicketId) {
        ticketRowIdx = i;
        break;
      }
    }
    if (ticketRowIdx === -1) {
      throw new Error(`Ticket CAPA no encontrado: ${targetTicketId}`);
    }
    if (String(dataTickets[ticketRowIdx][4] || '').trim().toUpperCase() === 'CERRADO') {
      return { success: true, alreadyClosed: true, photoUrls: [] };
    }

    // 1. Subir fotos a Drive con permisos restringidos al Dominio
    const photoUrls = [];
    if (payload.fotos && payload.fotos.length > 0) {
      const targetFolder = getEvidenceFolder_(ss);
      const mimeToExt = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
        'image/gif': 'gif'
      };

      payload.fotos.slice(0, 3).forEach((fileObj, idx) => {
        const rawData = String(fileObj && fileObj.data || '');
        const match = rawData.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/);
        if (!match) {
          throw new Error('Formato de archivo no permitido o Data URI inválido. Solo se aceptan imágenes base64.');
        }
        const contentType = match[1];
        const ext = mimeToExt[contentType] || 'jpg';
        const bytes = Utilities.base64Decode(match[2]);
        const blob = Utilities.newBlob(bytes, contentType);
        blob.setName(`${targetTicketId}_REPARACION_${idx+1}.${ext}`);
        
        const file = targetFolder.createFile(blob);
        // Restringir acceso al dominio corporativo (nunca público en internet abierto)
        try { file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW); } catch(e) {}
        
        const url = file.getUrl();
        photoUrls.push(url);
        
        shEvidencias.appendRow(sanitizeRow_([
          "EVD-" + Utilities.getUuid().substring(0,8).toUpperCase(),
          targetTicketId,
          "CIERRE",
          url,
          new Date().toISOString()
        ]));
      });
    }

    const autorEmail = session.email || 'tecnico@sistema.com';

    // 2. Actualizar DB_Tickets con la Acción Correctiva y la Medición de Cierre
    let oldJson = {};
    try { oldJson = JSON.parse(dataTickets[ticketRowIdx][5] || '{}'); } catch(e){}
    if (payload.causa_raiz) {
      oldJson.causa_raiz = sanitizeCell_(payload.causa_raiz);
    }
    oldJson.accion_correctiva = sanitizeCell_(payload.accion_correctiva);
    oldJson.medicion_cierre = sanitizeCell_(payload.medicion_cierre);
    oldJson.fecha_cierre = new Date().toISOString();
    oldJson.reparado_por = autorEmail;
    oldJson.tecnico_reparacion = autorEmail;

    shTickets.getRange(ticketRowIdx + 1, 5).setValue('CERRADO');
    shTickets.getRange(ticketRowIdx + 1, 6).setValue(JSON.stringify(oldJson));
    
    // 3. Volver a poner el activo en "ACTIVO"
    const shActivos = ss.getSheetByName('DB_Activos');
    const dataActivos = shActivos.getDataRange().getValues();
    for (let i = 1; i < dataActivos.length; i++) {
        if(String(dataActivos[i][0]) === payload.id_activo) {
            shActivos.getRange(i+1, 5).setValue('ACTIVO');
            break;
        }
    }

    // 🔥 4. Insertar auditoría exitosa para reactivar el Dashboard (con las 8 columnas completas)
    const shAud = ss.getSheetByName('DB_Auditorias');
    const newAudId = "AUD-" + Utilities.getUuid().substring(0,8).toUpperCase();
    const nowIso = new Date().toISOString();
    shAud.appendRow(sanitizeRow_([
      newAudId,
      payload.id_activo,
      nowIso,
      nowIso,
      autorEmail,
      'CUMPLE',
      0,
      'RESOLUCION CAPA'
    ]));

    if (typeof invalidateWorkspaceCache_ === 'function') {
      invalidateWorkspaceCache_(session.tenant_id || session.id_cliente, session.id_planta);
    }
    logAuditTrail_('CAPA', 'RESOLVER_TICKET', {
      id_ticket: payload.id_ticket,
      id_activo: payload.id_activo,
      evidencias: photoUrls.length
    });

    return { success: true, photoUrls };
  } catch (e) {
    return { success: false, error: e.message };
  } finally {
    if (lock) lock.releaseLock();
  }
}
