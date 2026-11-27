// ==========================================
// 📊 MÓDULO 6: DASHBOARD, KPIs Y PAYLOAD INICIAL CONSOLIDADO
// ==========================================

function readBrandingThemeFromSheet_(ss, tenantId) {
  const clean = (v) => (v === null || v === undefined) ? '' : String(v).trim();
  const defaultMenu = [
    { id: 'dashboard', label: 'Dashboard', icon: 'fa-chart-pie' },
    { id: 'kiosco', label: 'Modo Kiosco', icon: 'fa-bolt' },
    { id: 'estructura', label: 'Inventario Activos', icon: 'fa-boxes' },
    { id: 'calidad', label: 'Motor de Calidad', icon: 'fa-clipboard-check' },
    { id: 'capa', label: 'CAPA (Tickets)', icon: 'fa-tools' },
    { id: 'admin', label: 'Administración', icon: 'fa-cogs' }
  ];
  const tema = {
    primario: '#1e40af',
    color_primario: '#1e40af',
    ui: {
      nombre_app: 'PLEXUS',
      menu: defaultMenu
    }
  };
  const shClientes = ss.getSheetByName('Cat_Clientes');
  if (shClientes && shClientes.getLastRow() > 1) {
    const dataCli = shClientes.getDataRange().getValues();
    let rowIdx = 1;
    if (tenantId) {
      const target = String(tenantId).trim().toUpperCase();
      for (let i = 1; i < dataCli.length; i++) {
        if (clean(dataCli[i][0]).toUpperCase() === target) {
          rowIdx = i;
          break;
        }
      }
    }
    if (dataCli[rowIdx][3]) {
      tema.primario = clean(dataCli[rowIdx][3]);
      tema.color_primario = tema.primario;
    }
    if (dataCli[rowIdx][6]) {
      try {
        const parsedUi = JSON.parse(dataCli[rowIdx][6]);
        if (parsedUi && typeof parsedUi === 'object') {
          if (parsedUi.menu && !Array.isArray(parsedUi.menu)) {
            const old = parsedUi.menu;
            parsedUi.menu = [
              { id: 'dashboard', label: old.dashboard || 'Dashboard', icon: 'fa-chart-pie' },
              { id: 'kiosco', label: old.kiosco || 'Modo Kiosco', icon: 'fa-bolt' },
              { id: 'estructura', label: old.estructura || 'Inventario Activos', icon: 'fa-boxes' },
              { id: 'calidad', label: old.calidad || 'Motor de Calidad', icon: 'fa-clipboard-check' },
              { id: 'capa', label: old.capa || 'CAPA (Tickets)', icon: 'fa-tools' },
              { id: 'admin', label: old.admin || 'Administración', icon: 'fa-cogs' }
            ];
          } else if (Array.isArray(parsedUi.menu)) {
            defaultMenu.forEach(defItem => {
              if (!parsedUi.menu.some(m => m && m.id === defItem.id)) {
                parsedUi.menu.push(defItem);
              }
            });
          } else {
            parsedUi.menu = defaultMenu;
          }
          tema.ui = parsedUi;
        }
      } catch (e) {}
    }
  }
  return tema;
}

function readBasicCatalogsFromSheet_(ss, effectivePlantScope, tenantId) {
  const clean = (v) => (v === null || v === undefined) ? '' : String(v).trim();
  const scopedPlant = clean(effectivePlantScope);
  const scopedTenant = clean(tenantId).toUpperCase();

  const plantasMap = {};
  const plantasList = [];
  const allowedPlantIds = new Set();
  const shPlantas = ss.getSheetByName('Cat_Plantas');
  if (shPlantas && shPlantas.getLastRow() > 1) {
    const dataPlantas = shPlantas.getDataRange().getValues();
    for (let i = 1; i < dataPlantas.length; i++) {
      const idPlanta = clean(dataPlantas[i][0]);
      if (!idPlanta) continue;
      const rowCliente = clean(dataPlantas[i][1]).toUpperCase();
      if (scopedTenant && rowCliente && rowCliente !== 'CLI-001' && rowCliente !== scopedTenant) {
        continue;
      }
      if (scopedPlant && idPlanta !== scopedPlant) continue;
      const nombrePlanta = clean(dataPlantas[i][2]) || idPlanta;
      plantasMap[idPlanta] = nombrePlanta;
      allowedPlantIds.add(idPlanta);
      let parsedMapConfig = null;
      if (dataPlantas[i].length > 5 && clean(dataPlantas[i][5])) {
        try { parsedMapConfig = JSON.parse(dataPlantas[i][5]); } catch (err) {}
      }
      plantasList.push({
        id_planta: idPlanta,
        nombre_planta: nombrePlanta,
        ubicacion: clean(dataPlantas[i][3]),
        activo: clean(dataPlantas[i][4]) || 'TRUE',
        config_mapa: parsedMapConfig
      });
    }
  }

  const areasMap = {};
  const areaPlantaMap = {};
  const areasList = [];
  const shAreas = ss.getSheetByName('Cat_Areas');
  if (shAreas && shAreas.getLastRow() > 1) {
    const dataAreas = shAreas.getDataRange().getValues();
    for (let i = 1; i < dataAreas.length; i++) {
      const idArea = clean(dataAreas[i][0]);
      if (!idArea) continue;
      const idPlantaArea = clean(dataAreas[i][1]);
      if (scopedPlant && idPlantaArea && idPlantaArea !== scopedPlant) continue;
      if (allowedPlantIds.size > 0 && idPlantaArea && !allowedPlantIds.has(idPlantaArea)) continue;
      const nombreArea = clean(dataAreas[i][2]);
      areasMap[idArea] = nombreArea;
      areaPlantaMap[idArea] = idPlantaArea;
      areasList.push({
        id_area: idArea,
        id_planta: idPlantaArea,
        nombre_area: nombreArea,
        color_etiqueta: clean(dataAreas[i][3]) || '#005565'
      });
    }
  }

  const formulariosMap = {};
  const formulariosList = [];
  const shFormularios = ss.getSheetByName('Cat_Formularios');
  if (shFormularios && shFormularios.getLastRow() > 1) {
    const dataForm = shFormularios.getDataRange().getValues();
    for (let i = 1; i < dataForm.length; i++) {
      const idForm = clean(dataForm[i][0]);
      if (!idForm) continue;
      const nombreForm = clean(dataForm[i][1]) || idForm;
      formulariosMap[idForm] = nombreForm;
      formulariosList.push({
        id_formulario: idForm,
        nombre_formulario: nombreForm,
        descripcion: clean(dataForm[i][2])
      });
    }
  }

  return {
    plantasMap,
    plantasList,
    areasMap,
    areaPlantaMap,
    areasList,
    formulariosMap,
    formulariosList
  };
}

function evaluateAssetKpiStatus_(ultimaAud, estadoRegistro, hoy) {
  let estadoKpi = 'SIN_AUDITORIA';
  let fechaVencimiento = 'N/A';

  if (ultimaAud && ultimaAud.fecha instanceof Date && !isNaN(ultimaAud.fecha.getTime())) {
    const fVencimiento = new Date(ultimaAud.fecha);
    fVencimiento.setFullYear(fVencimiento.getFullYear() + 1);
    fVencimiento.setMonth(fVencimiento.getMonth() + 1, 0);
    fechaVencimiento = fVencimiento.toLocaleDateString();

    const diasRestantes = Math.ceil((fVencimiento.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24));
    const isFail = (ultimaAud.dictamen === 'NO CUMPLE' || ultimaAud.dictamen === 'FALLA');
    if (diasRestantes < 0) estadoKpi = 'VENCIDO';
    else if (diasRestantes <= 30) estadoKpi = isFail ? 'FALLA' : 'POR_VENCER';
    else estadoKpi = isFail ? 'FALLA' : 'CUMPLE';
  }

  if (estadoRegistro === 'INACTIVO' || estadoRegistro === 'BAJA') {
    estadoKpi = 'BAJA';
  }
  return { estadoKpi, fechaVencimiento };
}

/**
 * ⚡ CONSTRUCTOR LIGERO DEL PAYLOAD CONSOLIDADO DE ARRANQUE (CacheService)
 * Evita leer DB_Respuestas / Cat_Preguntas y evita cualquier escritura al arrancar.
 */
function buildInitialWorkspaceCacheBundle_(ss, userSession, effectivePlantScope) {
  const clean = (v) => (v === null || v === undefined) ? '' : String(v).trim();
  const tenantId = clean(userSession.tenant_id || userSession.id_cliente) || 'TNT-PLEXUS-01';
  const brandingTheme = readBrandingThemeFromSheet_(ss, tenantId);
  const catalogs = readBasicCatalogsFromSheet_(ss, effectivePlantScope, tenantId);

  const entitlements = (typeof getTenantSubscriptionRecord_ === 'function')
    ? getTenantSubscriptionRecord_(tenantId, userSession.org_id || 'ORG-DEFAULT')
    : {
        tenant_id: tenantId,
        org_id: userSession.org_id || 'ORG-DEFAULT',
        plan_codigo: 'ENTERPRISE_AI',
        estado_suscripcion: 'ACTIVO',
        currency_code: 'USD',
        billing_cycle: 'MONTHLY',
        read_only_mode: false,
        modules_entitled: {
          dashboard: true, kiosco: true, estructura: true, calidad: true,
          capa: true, datahub: true, copiloto_ia: true, predictive_log10: true
        },
        ai_monthly_quota: 10000
      };

  // Última auditoría por activo (sin leer DB_Respuestas para mantener latencia < 2s)
  const latestAuditByAsset = {};
  const shAud = ss.getSheetByName('DB_Auditorias');
  if (shAud && shAud.getLastRow() > 1) {
    const dataAud = shAud.getDataRange().getValues();
    for (let i = 1; i < dataAud.length; i++) {
      const idActivo = clean(dataAud[i][1]);
      if (!idActivo) continue;
      const fFinRaw = dataAud[i][3] ? new Date(dataAud[i][3]) : (dataAud[i][2] ? new Date(dataAud[i][2]) : null);
      const fechaValida = (fFinRaw && !isNaN(fFinRaw.getTime())) ? fFinRaw : new Date();
      const prev = latestAuditByAsset[idActivo];
      if (!prev || fechaValida.getTime() >= prev.fecha.getTime()) {
        latestAuditByAsset[idActivo] = {
          fecha: fechaValida,
          dictamen: clean(dataAud[i][5])
        };
      }
    }
  }

  // Activos permitidos por RLS y conteo ligero de KPIs
  const allowedAssetIds = new Set();
  const shActivos = ss.getSheetByName('DB_Activos');
  const hoy = new Date();
  const kpiSnapshot = {
    total: 0,
    cumple: 0,
    porVencer: 0,
    vencidos: 0,
    falla: 0,
    baja: 0,
    sinAuditoria: 0,
    complianceRate: 0,
    openTicketsCount: 0,
    nextConsecutiveAssetId: 'ESD-0001'
  };
  let maxConsecutiveNum = 0;

  if (shActivos && shActivos.getLastRow() > 1) {
    const dataActivos = shActivos.getDataRange().getValues();
    for (let i = 1; i < dataActivos.length; i++) {
      const idActivo = clean(dataActivos[i][0]);
      if (!idActivo) continue;
      const idAreaActivo = clean(dataActivos[i][1]);
      const plantOfAsset = catalogs.areaPlantaMap[idAreaActivo] || '';

      // Filtro Row-Level Security (RLS) por Planta
      if (effectivePlantScope && plantOfAsset !== effectivePlantScope) {
        continue;
      }

      allowedAssetIds.add(idActivo);
      const numMatch = idActivo.match(/^ESD-(\d{1,6})$/i);
      if (numMatch) {
        const parsedNum = parseInt(numMatch[1], 10);
        if (parsedNum > maxConsecutiveNum) maxConsecutiveNum = parsedNum;
      }

      const estadoReg = clean(dataActivos[i][4]);
      const kpiEval = evaluateAssetKpiStatus_(latestAuditByAsset[idActivo] || null, estadoReg, hoy);
      kpiSnapshot.total++;
      if (kpiEval.estadoKpi === 'CUMPLE') kpiSnapshot.cumple++;
      else if (kpiEval.estadoKpi === 'POR_VENCER') kpiSnapshot.porVencer++;
      else if (kpiEval.estadoKpi === 'VENCIDO') kpiSnapshot.vencidos++;
      else if (kpiEval.estadoKpi === 'FALLA') kpiSnapshot.falla++;
      else if (kpiEval.estadoKpi === 'BAJA') kpiSnapshot.baja++;
      else kpiSnapshot.sinAuditoria++;
    }
  }

  const activeOps = Math.max(0, kpiSnapshot.total - kpiSnapshot.baja);
  kpiSnapshot.complianceRate = activeOps > 0 ? Math.round((kpiSnapshot.cumple / activeOps) * 100) : 0;
  kpiSnapshot.nextConsecutiveAssetId = 'ESD-' + String(Math.max(kpiSnapshot.total, maxConsecutiveNum) + 1).padStart(4, '0');

  // Tickets abiertos acotados a los activos permitidos por RLS
  let openTicketsCount = 0;
  const shTkt = ss.getSheetByName('DB_Tickets');
  if (shTkt && shTkt.getLastRow() > 1) {
    const dataTkt = shTkt.getDataRange().getValues();
    for (let i = 1; i < dataTkt.length; i++) {
      const estadoTkt = clean(dataTkt[i][4]);
      if (estadoTkt !== 'ABIERTO' && estadoTkt !== 'EN_VALIDACION') continue;
      const idActivo = clean(dataTkt[i][1]);
      if (effectivePlantScope && idActivo && !allowedAssetIds.has(idActivo)) continue;
      openTicketsCount++;
    }
  }
  kpiSnapshot.openTicketsCount = openTicketsCount;

  const syncRaw = CacheService.getScriptCache().get('ESD_SYNC_STATE');
  let syncVersion = Date.now();
  if (syncRaw) {
    try { syncVersion = JSON.parse(syncRaw).version || syncVersion; } catch (e) {}
  }

  return {
    tenant_id: tenantId,
    id_planta: effectivePlantScope || 'GLOBAL',
    brandingTheme,
    entitlements,
    catalogos: {
      plantas: catalogs.plantasList,
      areas: catalogs.areasList,
      formularios: catalogs.formulariosList
    },
    kpiSnapshot,
    openTicketsCount,
    syncVersion,
    cachedAt: new Date().toISOString()
  };
}

function getDashboardData(forceRefresh) {
  try {
    const userSession = getUserSession(false);
    if (!userSession || userSession.success === false) {
      return { success: false, error: (userSession && userSession.error) || 'Sesión inválida (Fail-Closed).' };
    }
    const clean = (v) => (v === null || v === undefined) ? "" : String(v).trim();
    const tenantId = clean(userSession.tenant_id || userSession.id_cliente) || 'TNT-PLEXUS-01';
    const userPlantScope = (userSession && userSession.id_planta && userSession.id_planta !== 'GLOBAL')
      ? clean(userSession.id_planta)
      : '';
    const safeTenantSeg = typeof normalizeWorkspaceCacheSegment_ === 'function'
      ? normalizeWorkspaceCacheSegment_(tenantId, 'TNT-PLEXUS-01')
      : tenantId.toUpperCase().replace(/[^A-Z0-9_-]/g, '_');
    const safePlantSeg = typeof normalizeWorkspaceCacheSegment_ === 'function'
      ? normalizeWorkspaceCacheSegment_(userPlantScope || 'GLOBAL', 'GLOBAL')
      : (userPlantScope || 'GLOBAL').toUpperCase().replace(/[^A-Z0-9_-]/g, '_');
    const dashCacheKey = 'DASH_DATA_' + safeTenantSeg + '_' + safePlantSeg;
    const cache = CacheService.getScriptCache();

    if (!forceRefresh) {
      const cachedRaw = cache.get(dashCacheKey);
      if (cachedRaw) {
        try {
          const cachedDash = JSON.parse(cachedRaw);
          if (cachedDash && cachedDash.tenant_id === tenantId && Array.isArray(cachedDash.activos)) {
            return {
              success: true,
              activos: cachedDash.activos,
              catalogos: cachedDash.catalogos,
              tema: cachedDash.tema,
              entitlements: typeof getTenantSubscriptionRecord_ === 'function'
                ? getTenantSubscriptionRecord_(tenantId, userSession && userSession.org_id)
                : null,
              userSession,
              openTicketsCount: cachedDash.openTicketsCount,
              syncVersion: cachedDash.syncVersion,
              cacheHit: true
            };
          }
        } catch (parseErr) {}
      }
    }

    const ss = getDb();

    // 0. Cargar Branding y Catálogos usando helpers compartidos con RLS
    const tema = readBrandingThemeFromSheet_(ss, tenantId);
    const catalogs = readBasicCatalogsFromSheet_(ss, userPlantScope, tenantId);
    const plantasMap = catalogs.plantasMap;
    const plantasList = catalogs.plantasList;
    const areasMap = catalogs.areasMap;
    const areaPlantaMap = catalogs.areaPlantaMap;
    const areasList = catalogs.areasList;
    const formulariosMap = catalogs.formulariosMap;
    const formulariosList = catalogs.formulariosList;

    // 1. Cargar Activos
    const shActivos = ss.getSheetByName('DB_Activos');
    if (!shActivos || shActivos.getLastRow() <= 1) {
      return { success: true, activos: [], catalogos: { plantas: plantasList, areas: areasList, formularios: formulariosList }, tema, userSession, openTicketsCount: 0 };
    }
    const dataActivos = shActivos.getDataRange().getValues();

    // 3. Cargar Preguntas (Diccionario)
    const mapPreguntas = {};
    const shPreg = ss.getSheetByName('Cat_Preguntas');
    if (shPreg && shPreg.getLastRow() > 1) {
        const dPreg = shPreg.getDataRange().getValues();
        for(let i=1; i < dPreg.length; i++){
            mapPreguntas[clean(dPreg[i][0])] = clean(dPreg[i][1]);
        }
    }

    // 🔥 4. Cargar Respuestas (Formato Científico y Numérico)[cite: 8]
    const mapRespuestas = {}; 
    const shResp = ss.getSheetByName('DB_Respuestas');
    if (shResp && shResp.getLastRow() > 1) {
        const dResp = shResp.getDataRange().getValues();
        for(let i=1; i < dResp.length; i++){
            const idAud = clean(dResp[i][1]);
            if(!mapRespuestas[idAud]) mapRespuestas[idAud] = {};
            
            const idPreg = clean(dResp[i][2]);
            const nombrePregunta = mapPreguntas[idPreg] || idPreg;
            
            if(!mapRespuestas[idAud][nombrePregunta]) {
                mapRespuestas[idAud][nombrePregunta] = [];
            }
            
            const val1 = clean(dResp[i][4]);
            const val2 = clean(dResp[i][5]);
            
            // Reconstruimos el valor para mostrarlo
            let valorMostrado = val1;
            if (val2 && val2 !== "") valorMostrado = `${val1} x 10^${val2}`;
            
            mapRespuestas[idAud][nombrePregunta].push({
                iteracion: clean(dResp[i][3]) || 1,
                valor: valorMostrado,
                resultado: clean(dResp[i][6])
            });
        }
    }

    // 🔥 5. Cargar Auditorías y Verificaciones del Kiosco[cite: 8]
    const auditoriasMap = {};
    const shAud = ss.getSheetByName('DB_Auditorias');
    if (shAud && shAud.getLastRow() > 1) {
      const dataAud = shAud.getDataRange().getValues();
      for (let i = 1; i < dataAud.length; i++) {
        const idActivo = clean(dataAud[i][1]);
        const idAuditoria = clean(dataAud[i][0]);
        
        if (!auditoriasMap[idActivo]) auditoriasMap[idActivo] = [];
        
        const groupedDetalles = [];
        const agrupado = mapRespuestas[idAuditoria] || {};
        for (const [pregunta, lecturas] of Object.entries(agrupado)) {
            lecturas.sort((a, b) => parseInt(a.iteracion) - parseInt(b.iteracion));
            groupedDetalles.push({ pregunta, lecturas });
        }

        const fInicioRaw = dataAud[i][2] ? new Date(dataAud[i][2]) : null;
        const fFinRaw = dataAud[i][3] ? new Date(dataAud[i][3]) : fInicioRaw;
        const fechaValida = (fFinRaw && !isNaN(fFinRaw.getTime())) ? fFinRaw : new Date();
        const tiempoSeg = Number(dataAud[i][6]) || (fInicioRaw && fFinRaw && !isNaN(fInicioRaw.getTime()) ? Math.max(0, Math.round((fFinRaw.getTime() - fInicioRaw.getTime()) / 1000)) : 0);

        auditoriasMap[idActivo].push({
          id_auditoria: idAuditoria,
          fecha_inicio: (fInicioRaw && !isNaN(fInicioRaw.getTime())) ? fInicioRaw : fechaValida,
          fecha: fechaValida, 
          dictamen: clean(dataAud[i][5]), 
          auditor: clean(dataAud[i][4]),
          tiempo_segundos: tiempoSeg,
          modo_ejecucion: clean(dataAud[i][7]) || 'AUDITORIA', // Rescatamos el Modo
          detalles: groupedDetalles
        });
      }
    }

    // 🔥 6. INYECTAR LAS RESOLUCIONES DE CAPA AL HISTORIAL Y CONTAR TICKETS ABIERTOS
    let openTicketsCount = 0;
    const ticketsByAuditMap = {};
    const openTicketsByAsset = {};
    const shTkt = ss.getSheetByName('DB_Tickets');
    if (shTkt && shTkt.getLastRow() > 1) {
        const dataTkt = shTkt.getDataRange().getValues();
        for (let i = 1; i < dataTkt.length; i++) {
            const idTicket = clean(dataTkt[i][0]);
            const idActivo = clean(dataTkt[i][1]);
            const idAudOrigen = clean(dataTkt[i][2]);
            const fAperturaRaw = dataTkt[i][3] ? new Date(dataTkt[i][3]) : null;
            const estadoTkt = clean(dataTkt[i][4]);
            const jsonStr = clean(dataTkt[i][5]);
            let parsedTkt = {};
            if (jsonStr) {
                try { parsedTkt = JSON.parse(jsonStr) || {}; } catch (e) {}
            }
            const fCierreRaw = parsedTkt.fecha_cierre ? new Date(parsedTkt.fecha_cierre) : null;
            const horasResolucion = (fAperturaRaw && !isNaN(fAperturaRaw.getTime()))
                ? Math.max(0, Math.round((((fCierreRaw && !isNaN(fCierreRaw.getTime()) ? fCierreRaw.getTime() : Date.now()) - fAperturaRaw.getTime()) / 3600000) * 10) / 10)
                : 0;

            if (idAudOrigen) {
                ticketsByAuditMap[idAudOrigen] = {
                    id_ticket: idTicket,
                    estado: estadoTkt,
                    horas_resolucion: horasResolucion,
                    causa_raiz: clean(parsedTkt.causa_raiz || parsedTkt.diagnostico || ''),
                    accion_correctiva: clean(parsedTkt.accion_correctiva || parsedTkt.solucion || '')
                };
            }

            if (estadoTkt === 'ABIERTO' || estadoTkt === 'EN_VALIDACION') {
                openTicketsCount++;
                if (idActivo) {
                    openTicketsByAsset[idActivo] = (openTicketsByAsset[idActivo] || 0) + 1;
                }
            } else if (estadoTkt === 'CERRADO') {
                if (jsonStr) {
                    try {
                        const parsed = parsedTkt;
                        // Si el técnico registró una medición final en CAPA
                        if (parsed.medicion_cierre) {
                            if (!auditoriasMap[idActivo]) auditoriasMap[idActivo] = [];
                            const fechaCierre = new Date(parsed.fecha_cierre || dataTkt[i][3]);
                            const detallesCapa = [{
                                pregunta: 'Verificación Post-Reparación (CAPA)',
                                lecturas: [{
                                    iteracion: 1,
                                    valor: parsed.medicion_cierre,
                                    resultado: 'PASS'
                                }]
                            }];

                            // Evitar duplicados si resolveTicket ya insertó la fila en DB_Auditorias
                            const existingCapaAud = auditoriasMap[idActivo].find(a =>
                                a.modo_ejecucion === 'RESOLUCION CAPA' &&
                                (!a.detalles || a.detalles.length === 0) &&
                                Math.abs(a.fecha.getTime() - fechaCierre.getTime()) < 60000
                            );

                            if (existingCapaAud) {
                                existingCapaAud.detalles = detallesCapa;
                                existingCapaAud.auditor = parsed.reparado_por || parsed.tecnico_reparacion || existingCapaAud.auditor;
                                existingCapaAud.causa_raiz = clean(parsed.causa_raiz || '');
                                existingCapaAud.accion_correctiva = clean(parsed.accion_correctiva || '');
                                existingCapaAud.horas_resolucion = horasResolucion;
                            } else {
                                auditoriasMap[idActivo].push({
                                    id_auditoria: clean(dataTkt[i][0]),
                                    fecha: fechaCierre,
                                    dictamen: 'CUMPLE',
                                    auditor: parsed.reparado_por || parsed.tecnico_reparacion || 'Técnico CAPA',
                                    tiempo_segundos: Math.round(horasResolucion * 3600),
                                    horas_resolucion: horasResolucion,
                                    causa_raiz: clean(parsed.causa_raiz || ''),
                                    accion_correctiva: clean(parsed.accion_correctiva || ''),
                                    modo_ejecucion: 'RESOLUCION CAPA',
                                    detalles: detallesCapa
                                });
                            }
                        }
                    } catch(e) {} // Ignorar JSON malformado
                }
            }
        }
    }

    // 7. Evaluar KPIs Finales (Con Aislamiento Multi-Planta RLS y Coordenadas Espaciales 2D)
    const hoy = new Date();
    const activosDashboard = [];

    for (let i = 1; i < dataActivos.length; i++) {
      const id = clean(dataActivos[i][0]);
      if (!id) continue;
      const idAreaActivo = clean(dataActivos[i][1]);

      // Filtro Row-Level Security (RLS) por Planta si el usuario no es GLOBAL
      if (userPlantScope && areaPlantaMap[idAreaActivo] !== userPlantScope) {
        continue;
      }

      const estadoRegistro = clean(dataActivos[i][4]); 
      
      const historial = auditoriasMap[id] || [];
      // Ordenar todo cronológicamente (Auditorías, Verificaciones y Tickets)
      historial.sort((a, b) => b.fecha - a.fecha);
      const ultimaAud = historial.length > 0 ? historial[0] : null;

      const kpiEval = evaluateAssetKpiStatus_(ultimaAud, estadoRegistro, hoy);
      const estadoKpi = kpiEval.estadoKpi;
      const fechaVencimiento = kpiEval.fechaVencimiento;

      const historialParaFrontend = historial.map(h => {
          const linkedTicket = ticketsByAuditMap[h.id_auditoria] || null;
          return {
              id_auditoria: h.id_auditoria,
              fecha: h.fecha.toISOString(), 
              dictamen: h.dictamen,
              auditor: h.auditor,
              tiempo_segundos: Number(h.tiempo_segundos) || 0,
              horas_resolucion: Number(h.horas_resolucion || (linkedTicket ? linkedTicket.horas_resolucion : 0)) || 0,
              causa_raiz: h.causa_raiz || (linkedTicket ? linkedTicket.causa_raiz : ''),
              accion_correctiva: h.accion_correctiva || (linkedTicket ? linkedTicket.accion_correctiva : ''),
              ticket_capa: linkedTicket,
              modo_ejecucion: h.modo_ejecucion,
              detalles: h.detalles 
          };
      });

      // Coordenadas espaciales (0-100%) para el Mapa 2D de Estaciones
      const rawX = dataActivos[i].length > 6 ? Number(dataActivos[i][6]) : NaN;
      const rawY = dataActivos[i].length > 7 ? Number(dataActivos[i][7]) : NaN;
      const defaultCol = ((i - 1) % 4);
      const defaultRow = Math.floor((i - 1) / 4);
      const coordX = (!isNaN(rawX) && rawX > 0) ? rawX : Math.min(88, 18 + (defaultCol * 22));
      const coordY = (!isNaN(rawY) && rawY > 0) ? rawY : Math.min(85, 24 + (defaultRow * 22));

      const idPlantaActivo = areaPlantaMap[idAreaActivo] || '';
      const idFormDefault = clean(dataActivos[i][2]);
      const fechaRegRaw = dataActivos[i][5] ? new Date(dataActivos[i][5]) : null;
      const fechaRegistroIso = (fechaRegRaw && !isNaN(fechaRegRaw.getTime())) ? fechaRegRaw.toISOString() : '';

      activosDashboard.push({
        id_activo: id,
        id_area: idAreaActivo,
        area: areasMap[idAreaActivo] || 'Sin Área',
        id_planta: idPlantaActivo,
        planta: plantasMap[idPlantaActivo] || 'Planta Principal',
        id_formulario_default: idFormDefault,
        protocolo: formulariosMap[idFormDefault] || 'Protocolo Estándar ESD',
        descripcion: clean(dataActivos[i][3]),
        estado: estadoRegistro || 'ACTIVO',
        fecha_registro: fechaRegistroIso,
        estado_kpi: estadoKpi,
        tickets_abiertos: openTicketsByAsset[id] || 0,
        fecha_vencimiento: fechaVencimiento,
        ultimo_auditor: ultimaAud ? ultimaAud.auditor : 'Sin registro',
        coord_x: coordX,
        coord_y: coordY,
        historial: historialParaFrontend 
      });
    }

    const syncRaw = cache.get('ESD_SYNC_STATE');
    let syncVersion = Date.now();
    if (syncRaw) {
      try { syncVersion = JSON.parse(syncRaw).version || syncVersion; } catch (e) {}
    } else {
      try {
        cache.put('ESD_SYNC_STATE', JSON.stringify({ version: syncVersion, modulo: 'BOOT', accion: 'INIT' }), 21600);
      } catch (e) {}
    }

    const dashPayload = {
      tenant_id: tenantId,
      activos: activosDashboard,
      catalogos: {
        plantas: plantasList,
        areas: areasList,
        formularios: formulariosList
      },
      tema,
      openTicketsCount,
      syncVersion
    };

    try {
      const serialized = JSON.stringify(dashPayload);
      if (serialized.length < 95000) {
        cache.put(dashCacheKey, serialized, 900);
        if (typeof trackWorkspaceCacheKey_ === 'function') {
          trackWorkspaceCacheKey_(dashCacheKey);
        }
      }
    } catch (cacheErr) {}

    return {
      success: true,
      activos: dashPayload.activos,
      catalogos: dashPayload.catalogos,
      tema: dashPayload.tema,
      entitlements: typeof getTenantSubscriptionRecord_ === 'function'
        ? getTenantSubscriptionRecord_(tenantId, userSession && userSession.org_id)
        : null,
      userSession,
      openTicketsCount: dashPayload.openTicketsCount,
      syncVersion: dashPayload.syncVersion,
      cacheHit: false
    };
  } catch (e) { return { success: false, error: e.message }; }
}