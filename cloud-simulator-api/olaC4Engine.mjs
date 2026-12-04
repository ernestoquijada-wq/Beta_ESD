import crypto from 'node:crypto';

/**
 * ============================================================================
 * 🏭 OLA C4 ENGINE — TOPOLOGÍA ÚNICA, CAMPOS DINÁMICOS, EQUIPOS MULTIDISCIPLINARIOS,
 *    INSTRUMENTOS CALIBRADOS Y EXPEDIENTE CONSOLIDADO DE AUDITORÍA S20.20
 * ============================================================================
 */

export const VALID_DISCIPLINES = ['CALIDAD', 'MANTENIMIENTO', 'INGENIERIA', 'PRODUCCION'];
export const VALID_CUSTOM_FIELD_TYPES = ['TEXT', 'NUMBER', 'SELECT', 'DATE', 'BOOLEAN'];
export const VALID_INSTRUMENT_TYPES = [
  'MEGOHMETRO',
  'CAMPO_ELECTROSTATICO',
  'CARGA_PLACA_IONIZADOR',
  'VERIFICADOR_MUNEQUERA_CALZADO',
  'TERMOHIGROMETRO',
];

export function computeInstrumentStatus(inst, nowDate = new Date()) {
  if (String(inst?.estado || '').toUpperCase() === 'FUERA_DE_SERVICIO') {
    return 'FUERA_DE_SERVICIO';
  }
  const expMs = new Date(inst?.fecha_vencimiento || '').getTime();
  if (!Number.isFinite(expMs)) return 'VENCIDO';
  const diffDays = (expMs - nowDate.getTime()) / 86_400_000;
  if (diffDays <= 0) return 'VENCIDO';
  if (diffDays <= 30) return 'POR_VENCER';
  return 'VIGENTE';
}

export function getOrgNodeSubtreeIds(nodes, rootNodeId) {
  const cleanRoot = String(rootNodeId || '').trim();
  if (!cleanRoot || cleanRoot === 'ALL' || cleanRoot === 'TODOS') return null;
  const result = new Set([cleanRoot]);
  const list = Array.isArray(nodes) ? nodes : [];
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const n of list) {
      if (n.parent_node_id && result.has(n.parent_node_id) && !result.has(n.node_id)) {
        result.add(n.node_id);
        expanded = true;
      }
    }
  }
  return result;
}

export function resolvePlantIdForOrgNode(nodes, scopeKey) {
  const clean = String(scopeKey || '').trim();
  if (!clean) return null;
  const byId = new Map((nodes || []).map((n) => [n.node_id, n]));
  let cur = byId.get(clean) || null;
  const seen = new Set();
  while (cur && !seen.has(cur.node_id)) {
    seen.add(cur.node_id);
    if (cur.id_planta_ref) return cur.id_planta_ref;
    cur = cur.parent_node_id ? byId.get(cur.parent_node_id) || null : null;
  }
  return null;
}

/**
 * Unifica el catálogo plano heredado (`tenant.areas`) con `tenant.orgHierarchyNodes`
 * como única fuente de verdad (migración transparente bidireccional).
 */
export function syncUnifiedTopologyForTenant(tenant) {
  let dirty = false;
  tenant.orgHierarchyNodes = Array.isArray(tenant.orgHierarchyNodes) ? tenant.orgHierarchyNodes : [];
  tenant.areas = Array.isArray(tenant.areas) ? tenant.areas : [];
  const labels = tenant.orgLevelLabels || {
    level_1: 'Planta / Sede',
    level_2: 'Nave / Edificio',
    level_3: 'Cuadrante / Línea',
    level_4: 'Celda / Zona EPA',
    level_5: 'Estación / Equipo',
  };

  const nowIso = new Date().toISOString();
  const nodeById = new Map(tenant.orgHierarchyNodes.map((n) => [n.node_id, n]));

  // 1. Promover áreas legacy que no tengan nodo en orgHierarchyNodes
  for (const ar of tenant.areas) {
    const targetNodeId = ar.org_node_id || `NOD-${ar.id_area}`;
    if (!nodeById.has(targetNodeId)) {
      const plantNode =
        tenant.orgHierarchyNodes.find((n) => n.id_planta_ref === ar.id_planta && n.level_depth === 2) ||
        tenant.orgHierarchyNodes.find((n) => n.id_planta_ref === ar.id_planta && n.level_depth === 1) ||
        null;
      const depth = plantNode ? Math.min(5, Number(plantNode.level_depth || 1) + 1) : 3;
      const code = String(ar.id_area || 'EPA').replace(/^AREA-/, '').toUpperCase();
      const parentPath = plantNode?.path_materialized || `/${String(ar.id_planta || 'PLT').replace(/^PLT-/, '')}`;
      const createdNode = {
        node_id: targetNodeId,
        tenant_id: tenant.tenant_id,
        parent_node_id: plantNode?.node_id || null,
        id_planta_ref: ar.id_planta || tenant.plantas?.[0]?.id_planta || null,
        level_depth: depth,
        level_type_label: labels[`level_${depth}`] || `Nivel ${depth}`,
        nombre: ar.nombre_area,
        codigo_unico: code,
        color_etiqueta: ar.color_etiqueta || '#0284c7',
        path_materialized: `${parentPath}/${code}`,
        standard_pack_code: 'ANSI_ESD_S2020',
        custom_attributes: ar.custom_attributes || {},
        responsible_teams: {},
        activo: true,
        created_at: nowIso,
        updated_at: nowIso,
      };
      tenant.orgHierarchyNodes.push(createdNode);
      nodeById.set(targetNodeId, createdNode);
      dirty = true;
    }
    if (!ar.org_node_id) {
      ar.org_node_id = targetNodeId;
      dirty = true;
    }
  }

  // 2. Proyectar nodos operativos (depth >= 2) hacia tenant.areas para compatibilidad Plano 2D / filtros legacy
  const areaByNodeId = new Map(tenant.areas.map((a) => [a.org_node_id || `NOD-${a.id_area}`, a]));
  const areaById = new Map(tenant.areas.map((a) => [a.id_area, a]));
  for (const node of tenant.orgHierarchyNodes) {
    if (!node.custom_attributes || typeof node.custom_attributes !== 'object') {
      node.custom_attributes = {};
      dirty = true;
    }
    if (!node.responsible_teams || typeof node.responsible_teams !== 'object') {
      node.responsible_teams = {};
      dirty = true;
    }
    if (Number(node.level_depth || 1) < 2) continue;
    const derivedAreaId = node.node_id.startsWith('NOD-AREA-')
      ? node.node_id.slice(4)
      : `AREA-${node.node_id.replace(/^NOD-/, '')}`;
    const existingArea = areaByNodeId.get(node.node_id) || areaById.get(derivedAreaId);
    if (!existingArea) {
      const projected = {
        id_area: derivedAreaId,
        id_planta: node.id_planta_ref || tenant.plantas?.[0]?.id_planta || 'PLT-AZT-01',
        nombre_area: node.nombre,
        color_etiqueta: node.color_etiqueta || '#0284c7',
        org_node_id: node.node_id,
        path_materialized: node.path_materialized,
        level_depth: node.level_depth,
      };
      tenant.areas.push(projected);
      areaByNodeId.set(node.node_id, projected);
      areaById.set(derivedAreaId, projected);
      dirty = true;
    } else if (existingArea.nombre_area !== node.nombre || existingArea.path_materialized !== node.path_materialized) {
      existingArea.nombre_area = node.nombre;
      existingArea.color_etiqueta = node.color_etiqueta || existingArea.color_etiqueta;
      existingArea.org_node_id = node.node_id;
      existingArea.path_materialized = node.path_materialized;
      existingArea.level_depth = node.level_depth;
      dirty = true;
    }
  }

  // 3. Garantizar org_node_id, org_node_path y custom_attributes en activos
  const updatedNodeById = new Map(tenant.orgHierarchyNodes.map((n) => [n.node_id, n]));
  for (const asset of tenant.activos || []) {
    if (!asset.custom_attributes || typeof asset.custom_attributes !== 'object') {
      asset.custom_attributes = {};
      dirty = true;
    }
    let node = asset.org_node_id ? updatedNodeById.get(asset.org_node_id) : null;
    if (!node && asset.id_area) {
      node =
        updatedNodeById.get(`NOD-${asset.id_area}`) ||
        tenant.orgHierarchyNodes.find((n) => n.nombre === asset.nombre_area && n.id_planta_ref === asset.id_planta) ||
        null;
      if (node) {
        asset.org_node_id = node.node_id;
        dirty = true;
      }
    }
    if (node && asset.org_node_path !== node.path_materialized) {
      asset.org_node_path = node.path_materialized;
      asset.nombre_area = node.nombre;
      dirty = true;
    }
  }

  return dirty;
}

function createDefaultTeamsForTenant(tenant) {
  const nowIso = new Date().toISOString();
  const plantIds = (tenant.plantas || []).map((p) => p.id_planta);
  const defaultPlant = plantIds[0] || null;
  return [
    {
      team_id: 'TEAM-CALIDAD',
      tenant_id: tenant.tenant_id,
      disciplina: 'CALIDAD',
      nombre: 'Calidad y Metrología ESD',
      lider_nombre: 'Ing. Laura Torres',
      lider_email: 'calidad.esd@empresa.com',
      miembros_emails: ['calidad.esd@empresa.com'],
      sla_horas_objetivo: 8,
      id_planta: defaultPlant,
      org_node_ids: [],
      activo: true,
      updated_at: nowIso,
    },
    {
      team_id: 'TEAM-MANTENIMIENTO',
      tenant_id: tenant.tenant_id,
      disciplina: 'MANTENIMIENTO',
      nombre: 'Mantenimiento Eléctrico y Tierras',
      lider_nombre: 'Ing. Miguel Vega',
      lider_email: 'mantenimiento.esd@empresa.com',
      miembros_emails: ['mantenimiento.esd@empresa.com'],
      sla_horas_objetivo: 4,
      id_planta: defaultPlant,
      org_node_ids: [],
      activo: true,
      updated_at: nowIso,
    },
    {
      team_id: 'TEAM-INGENIERIA',
      tenant_id: tenant.tenant_id,
      disciplina: 'INGENIERIA',
      nombre: 'Ingeniería de Procesos EPA',
      lider_nombre: 'Ing. Sofía Reyes',
      lider_email: 'ingenieria.esd@empresa.com',
      miembros_emails: ['ingenieria.esd@empresa.com'],
      sla_horas_objetivo: 12,
      id_planta: defaultPlant,
      org_node_ids: [],
      activo: true,
      updated_at: nowIso,
    },
    {
      team_id: 'TEAM-PRODUCCION',
      tenant_id: tenant.tenant_id,
      disciplina: 'PRODUCCION',
      nombre: 'Supervisión de Producción / Piso',
      lider_nombre: 'Sup. Carlos Méndez',
      lider_email: 'produccion.esd@empresa.com',
      miembros_emails: ['produccion.esd@empresa.com'],
      sla_horas_objetivo: 6,
      id_planta: defaultPlant,
      org_node_ids: [],
      activo: true,
      updated_at: nowIso,
    },
  ];
}

function createDefaultInstrumentsForTenant(tenant) {
  const now = Date.now();
  const calDate = new Date(now - 60 * 86_400_000).toISOString().slice(0, 10);
  const expDate = new Date(now + 305 * 86_400_000).toISOString().slice(0, 10);
  const primaryPlant = tenant.plantas?.[0]?.id_planta || 'PLT-AZT-01';
  const secondPlant = tenant.plantas?.[1]?.id_planta || primaryPlant;
  return [
    {
      id_instrumento: 'INST-PRS801-01',
      tenant_id: tenant.tenant_id,
      id_planta: primaryPlant,
      org_node_id: null,
      tipo_instrumento: 'MEGOHMETRO',
      marca_modelo: 'Prostat PRS-801B Resistance System',
      numero_serie: 'SN-PRS801-2026-014',
      certificado_nist: 'NIST-CAL-2026-88412',
      laboratorio_calibracion: 'MetroLab ISO/IEC 17025',
      fecha_calibracion: calDate,
      fecha_vencimiento: expDate,
      estado: 'VIGENTE',
      updated_at: new Date().toISOString(),
    },
    {
      id_instrumento: 'INST-CPM374-01',
      tenant_id: tenant.tenant_id,
      id_planta: primaryPlant,
      org_node_id: null,
      tipo_instrumento: 'CARGA_PLACA_IONIZADOR',
      marca_modelo: 'Monroe/Trek CPM-374 Charged Plate Monitor',
      numero_serie: 'SN-CPM374-2026-009',
      certificado_nist: 'NIST-CAL-2026-90125',
      laboratorio_calibracion: 'MetroLab ISO/IEC 17025',
      fecha_calibracion: calDate,
      fecha_vencimiento: expDate,
      estado: 'VIGENTE',
      updated_at: new Date().toISOString(),
    },
    {
      id_instrumento: 'INST-ACL750-01',
      tenant_id: tenant.tenant_id,
      id_planta: secondPlant,
      org_node_id: null,
      tipo_instrumento: 'VERIFICADOR_MUNEQUERA_CALZADO',
      marca_modelo: 'ACL Staticide 750 Combo Tester',
      numero_serie: 'SN-ACL750-2026-031',
      certificado_nist: 'NIST-CAL-2026-77310',
      laboratorio_calibracion: 'CalCert Industrial Lab',
      fecha_calibracion: calDate,
      fecha_vencimiento: expDate,
      estado: 'VIGENTE',
      updated_at: new Date().toISOString(),
    },
  ];
}

export function ensureOlaC4State(db) {
  let dirty = false;
  for (const tenant of Object.values(db.tenants || {})) {
    if (!Array.isArray(tenant.customFieldDefinitions)) {
      tenant.customFieldDefinitions = [
        {
          field_id: 'FLD-CUADRANTE-REF',
          field_key: 'cuadrante_operativo',
          label: 'Cuadrante Operativo',
          entity_scope: 'BOTH',
          field_type: 'TEXT',
          required: false,
          options: [],
          placeholder: 'Ej. Cuadrante Norte A-2',
          activo: true,
        },
        {
          field_id: 'FLD-COST-CENTER',
          field_key: 'centro_costos',
          label: 'Centro de Costos',
          entity_scope: 'BOTH',
          field_type: 'TEXT',
          required: false,
          options: [],
          placeholder: 'Ej. CC-4102-SMT',
          activo: true,
        },
      ];
      dirty = true;
    }

    if (!Array.isArray(tenant.multidisciplinaryTeams) || tenant.multidisciplinaryTeams.length === 0) {
      tenant.multidisciplinaryTeams = createDefaultTeamsForTenant(tenant);
      dirty = true;
    }

    if (!Array.isArray(tenant.calibratedInstruments)) {
      tenant.calibratedInstruments = createDefaultInstrumentsForTenant(tenant);
      dirty = true;
    }

    if (syncUnifiedTopologyForTenant(tenant)) {
      dirty = true;
    }

    // Asegurar disciplina y org_node_path en tickets existentes
    const assetMap = new Map((tenant.activos || []).map((a) => [a.id_activo, a]));
    for (const tk of tenant.tickets || []) {
      const asset = assetMap.get(tk.id_activo);
      if (!tk.org_node_id && asset?.org_node_id) {
        tk.org_node_id = asset.org_node_id;
        tk.org_node_path = asset.org_node_path || null;
        dirty = true;
      }
      if (!tk.disciplina_responsable) {
        const routed = resolveDisciplineRoutingForCapa(tenant, asset, tk.sintoma_notas, tk.origen);
        tk.disciplina_responsable = routed.disciplina;
        tk.team_id = routed.team_id;
        tk.asignado_a_nombre = routed.lider_nombre;
        tk.asignado_a_email = routed.lider_email;
        tk.sla_horas = routed.sla_horas;
        dirty = true;
      }
    }
  }
  return dirty;
}

export function resolveDisciplineRoutingForCapa(tenant, asset, sintomaNotes = '', origen = 'AUDITORIA') {
  const txt = `${asset?.tipo_activo || ''} ${asset?.descripcion || ''} ${sintomaNotes || ''} ${origen || ''}`.toLowerCase();
  let disciplina = 'MANTENIMIENTO';
  if (/ioniz|calibr|volt|stm3|offset|certific|instrument/i.test(txt)) {
    disciplina = 'CALIDAD';
  } else if (/proceso|dise[ñn]o|protocolo|sop|estaci[oó]n nueva|ingenier/i.test(txt)) {
    disciplina = 'INGENIERIA';
  } else if (/operador|mu[ñn]equera|talonera|bata|extrav|fuera de zona|triaje/i.test(txt)) {
    disciplina = 'PRODUCCION';
  }

  const teams = (tenant?.multidisciplinaryTeams || []).filter((t) => t.activo !== false);
  // Priorizar equipo vinculado explícitamente al nodo organizacional si existe
  const nodeTeam = asset?.org_node_id
    ? teams.find((t) => t.disciplina === disciplina && Array.isArray(t.org_node_ids) && t.org_node_ids.includes(asset.org_node_id))
    : null;
  const matched =
    nodeTeam ||
    teams.find((t) => t.disciplina === disciplina) ||
    teams[0] || {
      team_id: `TEAM-${disciplina}`,
      disciplina,
      nombre: disciplina,
      lider_nombre: `Responsable ${disciplina}`,
      lider_email: null,
      sla_horas_objetivo: 8,
    };

  return {
    disciplina: matched.disciplina,
    team_id: matched.team_id,
    team_nombre: matched.nombre,
    lider_nombre: matched.lider_nombre || null,
    lider_email: matched.lider_email || null,
    sla_horas: Number(matched.sla_horas_objetivo || 8),
  };
}

export function saveCustomFieldDefinitionRecord(tenant, payload) {
  const label = String(payload?.label || '').trim();
  if (label.length < 2) return { success: false, error: 'La etiqueta del campo personalizado es obligatoria.' };
  const rawKey = String(payload?.field_key || label)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  if (!rawKey) return { success: false, error: 'Clave interna de campo inválida.' };
  const fieldType = VALID_CUSTOM_FIELD_TYPES.includes(String(payload?.field_type || '').toUpperCase())
    ? String(payload.field_type).toUpperCase()
    : 'TEXT';
  const entityScope = ['ASSET', 'ORG_NODE', 'BOTH'].includes(String(payload?.entity_scope || '').toUpperCase())
    ? String(payload.entity_scope).toUpperCase()
    : 'BOTH';

  tenant.customFieldDefinitions = Array.isArray(tenant.customFieldDefinitions) ? tenant.customFieldDefinitions : [];
  const fieldId = String(payload?.field_id || '').trim() || `FLD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const options = Array.isArray(payload?.options)
    ? payload.options.map((o) => String(o).trim()).filter(Boolean)
    : typeof payload?.options === 'string'
      ? payload.options.split(',').map((o) => o.trim()).filter(Boolean)
      : [];

  const record = {
    field_id: fieldId,
    field_key: rawKey,
    label,
    entity_scope: entityScope,
    field_type: fieldType,
    required: Boolean(payload?.required),
    options,
    placeholder: String(payload?.placeholder || '').trim(),
    activo: payload?.activo !== false,
  };

  const idx = tenant.customFieldDefinitions.findIndex(
    (f) => f.field_id === fieldId || f.field_key === rawKey
  );
  if (idx >= 0) tenant.customFieldDefinitions[idx] = { ...tenant.customFieldDefinitions[idx], ...record };
  else tenant.customFieldDefinitions.push(record);
  return { success: true, field: record, definitions: tenant.customFieldDefinitions };
}

export function deleteCustomFieldDefinitionRecord(tenant, fieldId) {
  const id = String(fieldId || '').trim();
  tenant.customFieldDefinitions = (tenant.customFieldDefinitions || []).filter((f) => f.field_id !== id);
  return { success: true, definitions: tenant.customFieldDefinitions };
}

export function saveMultidisciplinaryTeamRecord(tenant, payload) {
  const disciplina = String(payload?.disciplina || '').trim().toUpperCase();
  if (!VALID_DISCIPLINES.includes(disciplina)) {
    return { success: false, error: `Disciplina inválida. Usa: ${VALID_DISCIPLINES.join(', ')}.` };
  }
  const nombre = String(payload?.nombre || '').trim();
  if (nombre.length < 3) return { success: false, error: 'El nombre del equipo es obligatorio.' };
  const teamId = String(payload?.team_id || '').trim() || `TEAM-${disciplina}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const membersRaw = Array.isArray(payload?.miembros_emails)
    ? payload.miembros_emails
    : typeof payload?.miembros_emails === 'string'
      ? payload.miembros_emails.split(',')
      : [];
  const miembros = Array.from(new Set(membersRaw.map((m) => String(m).trim().toLowerCase()).filter(Boolean)));

  const record = {
    team_id: teamId,
    tenant_id: tenant.tenant_id,
    disciplina,
    nombre,
    lider_nombre: String(payload?.lider_nombre || '').trim() || null,
    lider_email: String(payload?.lider_email || '').trim().toLowerCase() || null,
    miembros_emails: miembros,
    sla_horas_objetivo: Math.max(1, Math.min(720, Number(payload?.sla_horas_objetivo || 8))),
    id_planta: payload?.id_planta || null,
    org_node_ids: Array.isArray(payload?.org_node_ids) ? payload.org_node_ids.filter(Boolean) : [],
    activo: payload?.activo !== false,
    updated_at: new Date().toISOString(),
  };

  tenant.multidisciplinaryTeams = Array.isArray(tenant.multidisciplinaryTeams) ? tenant.multidisciplinaryTeams : [];
  const idx = tenant.multidisciplinaryTeams.findIndex((t) => t.team_id === teamId);
  if (idx >= 0) tenant.multidisciplinaryTeams[idx] = { ...tenant.multidisciplinaryTeams[idx], ...record };
  else tenant.multidisciplinaryTeams.push(record);
  return { success: true, team: record, teams: tenant.multidisciplinaryTeams };
}

export function deleteMultidisciplinaryTeamRecord(tenant, teamId) {
  const id = String(teamId || '').trim();
  tenant.multidisciplinaryTeams = (tenant.multidisciplinaryTeams || []).filter((t) => t.team_id !== id);
  return { success: true, teams: tenant.multidisciplinaryTeams };
}

export function routeCapaTicketRecord(tenant, session, payload) {
  const ticketId = String(payload?.id_ticket || '').trim();
  const ticket = (tenant.tickets || []).find((t) => t.id_ticket === ticketId);
  if (!ticket) return { success: false, error: `Ticket CAPA '${ticketId}' no encontrado.` };

  const disciplina = String(payload?.disciplina_responsable || '').trim().toUpperCase();
  if (!VALID_DISCIPLINES.includes(disciplina)) {
    return { success: false, error: `Disciplina inválida: ${disciplina}.` };
  }
  const team =
    (tenant.multidisciplinaryTeams || []).find((t) => t.team_id === payload?.team_id) ||
    (tenant.multidisciplinaryTeams || []).find((t) => t.disciplina === disciplina);

  const prevDisciplina = ticket.disciplina_responsable || 'SIN_ASIGNAR';
  const nextEstado = ['ABIERTO', 'EN_PROCESO', 'EN_VERIFICACION'].includes(String(payload?.estado || '').toUpperCase())
    ? String(payload.estado).toUpperCase()
    : ticket.estado === 'CERRADO'
      ? 'CERRADO'
      : 'EN_PROCESO';

  ticket.disciplina_responsable = disciplina;
  ticket.team_id = team?.team_id || `TEAM-${disciplina}`;
  ticket.asignado_a_nombre = String(payload?.asignado_a_nombre || team?.lider_nombre || '').trim() || null;
  ticket.asignado_a_email = String(payload?.asignado_a_email || team?.lider_email || '').trim().toLowerCase() || null;
  ticket.sla_horas = Number(team?.sla_horas_objetivo || ticket.sla_horas || 8);
  ticket.estado = nextEstado;
  ticket.routing_history = Array.isArray(ticket.routing_history) ? ticket.routing_history : [];
  ticket.routing_history.unshift({
    at: new Date().toISOString(),
    by: session?.email || 'sistema@local',
    from_disciplina: prevDisciplina,
    to_disciplina: disciplina,
    asignado_a: ticket.asignado_a_nombre || ticket.asignado_a_email || 'Sin asignar',
    nota: String(payload?.nota_enrutamiento || '').trim(),
  });

  return { success: true, ticket };
}

export function listCalibratedInstrumentsForTenant(tenant, siteScope = null, nowDate = new Date()) {
  const list = (tenant.calibratedInstruments || [])
    .filter((inst) => !siteScope || siteScope === 'GLOBAL' || !inst.id_planta || inst.id_planta === siteScope)
    .map((inst) => ({
      ...inst,
      estado: computeInstrumentStatus(inst, nowDate),
    }));
  return { success: true, instruments: list };
}

export function saveCalibratedInstrumentRecord(tenant, payload, nowDate = new Date()) {
  const marcaModelo = String(payload?.marca_modelo || '').trim();
  const serie = String(payload?.numero_serie || '').trim();
  const cert = String(payload?.certificado_nist || '').trim();
  const fechaVenc = String(payload?.fecha_vencimiento || '').trim().slice(0, 10);
  if (!marcaModelo || !serie || !cert || !fechaVenc) {
    return {
      success: false,
      error: 'Marca/modelo, número de serie, certificado NIST y fecha de vencimiento son obligatorios.',
    };
  }
  const tipo = VALID_INSTRUMENT_TYPES.includes(String(payload?.tipo_instrumento || '').toUpperCase())
    ? String(payload.tipo_instrumento).toUpperCase()
    : 'MEGOHMETRO';
  const idInst =
    String(payload?.id_instrumento || '').trim().toUpperCase() ||
    `INST-${tipo.slice(0, 4)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  const draft = {
    id_instrumento: idInst,
    tenant_id: tenant.tenant_id,
    id_planta: payload?.id_planta || tenant.plantas?.[0]?.id_planta || null,
    org_node_id: payload?.org_node_id || null,
    tipo_instrumento: tipo,
    marca_modelo: marcaModelo,
    numero_serie: serie,
    certificado_nist: cert,
    laboratorio_calibracion: String(payload?.laboratorio_calibracion || 'Laboratorio ISO/IEC 17025').trim(),
    fecha_calibracion: String(payload?.fecha_calibracion || nowDate.toISOString().slice(0, 10)).slice(0, 10),
    fecha_vencimiento: fechaVenc,
    estado: String(payload?.estado || '').toUpperCase() === 'FUERA_DE_SERVICIO' ? 'FUERA_DE_SERVICIO' : 'VIGENTE',
    certificado_vault_url: payload?.certificado_vault_url || null,
    updated_at: nowDate.toISOString(),
  };
  draft.estado = computeInstrumentStatus(draft, nowDate);

  tenant.calibratedInstruments = Array.isArray(tenant.calibratedInstruments) ? tenant.calibratedInstruments : [];
  const idx = tenant.calibratedInstruments.findIndex((i) => i.id_instrumento === idInst);
  if (idx >= 0) tenant.calibratedInstruments[idx] = { ...tenant.calibratedInstruments[idx], ...draft };
  else tenant.calibratedInstruments.unshift(draft);

  return { success: true, instrument: draft, instruments: listCalibratedInstrumentsForTenant(tenant, null, nowDate).instruments };
}

export function deleteCalibratedInstrumentRecord(tenant, idInstrumento) {
  const id = String(idInstrumento || '').trim();
  tenant.calibratedInstruments = (tenant.calibratedInstruments || []).filter((i) => i.id_instrumento !== id);
  return { success: true, id };
}

/**
 * Valida contra el catálogo maestro de instrumentos calibrados:
 * Si `instrument_id` pertenece al catálogo y está VENCIDO o FUERA_DE_SERVICIO,
 * bloquea la operación automáticamente (interlock duro de metrología S20.20).
 */
export function validateCatalogInstrumentInterlock(tenant, instrumentId, nowDate = new Date()) {
  const cleanId = String(instrumentId || '').trim();
  if (!cleanId) return { ok: true, matched: null };
  const found = (tenant.calibratedInstruments || []).find(
    (i) => String(i.id_instrumento).toUpperCase() === cleanId.toUpperCase()
  );
  if (!found) return { ok: true, matched: null };

  const liveStatus = computeInstrumentStatus(found, nowDate);
  if (liveStatus === 'FUERA_DE_SERVICIO') {
    return {
      ok: false,
      code: 'INSTRUMENT_OUT_OF_SERVICE',
      error: `INSTRUMENT_OUT_OF_SERVICE: El instrumento ${found.id_instrumento} (${found.marca_modelo}) está marcado FUERA DE SERVICIO.`,
    };
  }
  if (liveStatus === 'VENCIDO') {
    return {
      ok: false,
      code: 'CALIBRATION_EXPIRED',
      error: `CALIBRATION_EXPIRED: El instrumento ${found.id_instrumento} (${found.marca_modelo}, Cert. ${found.certificado_nist}) venció el ${found.fecha_vencimiento}. Bloqueo metrológico automático ANSI/ESD S20.20.`,
    };
  }
  return {
    ok: true,
    matched: {
      ...found,
      estado: liveStatus,
    },
  };
}

/**
 * Construye el Paquete Consolidado de Evidencia para Auditoría Externa ANSI/ESD S20.20
 * filtrado por Planta, Cuadrante/Nodo Organizacional (incluyendo subárbol) y Rango de Fechas,
 * con manifiesto criptográfico SHA-256 verificable.
 */
export function buildConsolidatedAuditPackRecord(tenant, session, filters = {}, nowDate = new Date()) {
  syncUnifiedTopologyForTenant(tenant);
  const idPlanta = filters?.id_planta && filters.id_planta !== 'TODAS' && filters.id_planta !== 'ALL'
    ? String(filters.id_planta).trim()
    : null;
  const orgNodeId = filters?.org_node_id && filters.org_node_id !== 'TODOS' && filters.org_node_id !== 'ALL'
    ? String(filters.org_node_id).trim()
    : null;
  const dateFrom = String(filters?.date_from || '').trim().slice(0, 10);
  const dateTo = String(filters?.date_to || '').trim().slice(0, 10);

  const subtreeIds = getOrgNodeSubtreeIds(tenant.orgHierarchyNodes || [], orgNodeId);
  const plantMap = new Map((tenant.plantas || []).map((p) => [p.id_planta, p.nombre_planta]));
  const nodeMap = new Map((tenant.orgHierarchyNodes || []).map((n) => [n.node_id, n]));

  const assets = (tenant.activos || []).filter((a) => {
    if (idPlanta && a.id_planta !== idPlanta) return false;
    if (subtreeIds && (!a.org_node_id || !subtreeIds.has(a.org_node_id))) return false;
    return true;
  });
  const assetIds = new Set(assets.map((a) => a.id_activo));
  const assetById = new Map(assets.map((a) => [a.id_activo, a]));

  const inDateRange = (isoStr) => {
    const day = String(isoStr || '').slice(0, 10);
    if (!day) return true;
    if (dateFrom && day < dateFrom) return false;
    if (dateTo && day > dateTo) return false;
    return true;
  };

  const audits = (tenant.auditorias || [])
    .filter((au) => assetIds.has(au.id_activo) && inDateRange(au.fecha))
    .map((au) => {
      const st = assetById.get(au.id_activo);
      return {
        id_auditoria: au.id_auditoria,
        fecha: au.fecha,
        id_activo: au.id_activo,
        descripcion_activo: st?.descripcion || au.id_activo,
        planta: plantMap.get(st?.id_planta || '') || st?.id_planta || 'Planta Principal',
        cuadrante_path: st?.org_node_path || st?.nombre_area || 'General',
        turno: au.turno || 'T1',
        dictamen: au.dictamen,
        lectura_resumen: au.lectura_resumen || 'N/A',
        instrument_id: au.instrument_id || null,
        instrument_nist_cert: au.instrument_nist_cert || null,
        auditor: au.auditor || 'N/A',
      };
    });

  const tickets = (tenant.tickets || [])
    .filter((t) => assetIds.has(t.id_activo) && inDateRange(t.fecha_creacion))
    .map((t) => {
      const st = assetById.get(t.id_activo);
      return {
        id_ticket: t.id_ticket,
        id_activo: t.id_activo,
        descripcion_activo: st?.descripcion || t.id_activo,
        planta: plantMap.get(st?.id_planta || t.id_planta || '') || t.id_planta || 'Planta Principal',
        cuadrante_path: st?.org_node_path || t.org_node_path || st?.nombre_area || 'General',
        disciplina_responsable: t.disciplina_responsable || 'MANTENIMIENTO',
        asignado_a: t.asignado_a_nombre || t.asignado_a_email || 'Sin asignar',
        estado: t.estado,
        origen: t.origen || 'AUDITORIA',
        fecha_creacion: t.fecha_creacion,
        fecha_cierre: t.fecha_cierre || null,
        causa_raiz: t.causa_raiz || '',
        acciones_correctivas: t.acciones_correctivas || '',
        medicion_cierre: t.medicion_cierre || null,
        ai_quality_score: t.ai_quality_score ?? null,
        sop_referencia: t.sop_referencia || 'ANSI/ESD S20.20',
        mfa_verified_at_utc: t.mfa_verified_at_utc || null,
        mfa_method: t.mfa_method || null,
        reparado_por: t.reparado_por || null,
      };
    });

  const todayIso = nowDate.toISOString().slice(0, 10);
  const activeSops = (tenant.sopDocuments || [])
    .filter((d) => {
      if (String(d.estado_documento || '').toUpperCase() !== 'APROBADO') return false;
      if (d.vigente_hasta && String(d.vigente_hasta).slice(0, 10) < todayIso) return false;
      if (idPlanta && d.id_planta && d.id_planta !== idPlanta) return false;
      return true;
    })
    .map((d) => ({
      codigo_documento: d.codigo_documento,
      version_doc: d.version_doc,
      titulo: d.titulo,
      tipo_activo_target: d.tipo_activo_target || 'ALL',
      standard_pack_code: d.standard_pack_code || 'ANSI_ESD_S2020',
      vigente_hasta: d.vigente_hasta || null,
      aprobado_por: d.aprobado_por || d.subido_por || 'N/A',
      content_sha256: d.content_sha256 || null,
    }));

  const instruments = listCalibratedInstrumentsForTenant(tenant, idPlanta, nowDate).instruments;

  const activeAssets = assets.filter((a) => a.estado !== 'BAJA');
  const compliantAssets = activeAssets.filter((a) => a.estado_kpi === 'CUMPLE').length;
  const closedCapas = tickets.filter((t) => t.estado === 'CERRADO');
  const mfaSignedCapas = closedCapas.filter((t) => Boolean(t.mfa_verified_at_utc)).length;
  const generatedAt = nowDate.toISOString();

  const scopeLabel = [
    idPlanta ? plantMap.get(idPlanta) || idPlanta : 'Todas las Plantas',
    orgNodeId ? nodeMap.get(orgNodeId)?.path_materialized || orgNodeId : 'Todos los Cuadrantes',
    dateFrom || dateTo ? `${dateFrom || 'Inicio'} a ${dateTo || 'Hoy'}` : 'Histórico Completo',
  ].join(' · ');

  const summary = {
    tenant_id: tenant.tenant_id,
    razon_social: tenant.razon_social || 'Organización EPA',
    scope_label: scopeLabel,
    generated_at_utc: generatedAt,
    generated_by: session?.email || 'auditor@local',
    total_assets: activeAssets.length,
    compliant_assets: compliantAssets,
    compliance_rate_pct: activeAssets.length > 0 ? Math.round((compliantAssets / activeAssets.length) * 100) : 100,
    total_audits: audits.length,
    audits_pass: audits.filter((a) => a.dictamen === 'CUMPLE').length,
    audits_fail: audits.filter((a) => a.dictamen !== 'CUMPLE').length,
    total_capas: tickets.length,
    capas_closed: closedCapas.length,
    capas_mfa_verified: mfaSignedCapas,
    active_sops_count: activeSops.length,
    instruments_total: instruments.length,
    instruments_vigentes: instruments.filter((i) => i.estado === 'VIGENTE' || i.estado === 'POR_VENCER').length,
    instruments_vencidos: instruments.filter((i) => i.estado === 'VENCIDO').length,
  };

  const manifestSha256 = crypto
    .createHash('sha256')
    .update(JSON.stringify({ summary, auditsCount: audits.length, ticketsCount: tickets.length, sops: activeSops.map((s) => s.content_sha256), instruments: instruments.map((i) => i.certificado_nist) }))
    .digest('hex');

  return {
    success: true,
    pack: {
      manifest_sha256: manifestSha256,
      summary,
      audits,
      tickets,
      sops: activeSops,
      instruments,
    },
  };
}
