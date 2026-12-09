import crypto from 'node:crypto';
import { isControlPlaneRole, normalizeControlPlaneRole } from './ola5Sprint1Engine.mjs';
import { computeAssetLifecycleProfile } from './sprint3Engine.mjs';
import { resolvePlantIdForOrgNode, syncUnifiedTopologyForTenant } from './olaC4Engine.mjs';

/**
 * ============================================================================
 * 🏛️ OLA 5 SPRINT 2 ENGINE — JERARQUÍA 5 NIVELES, SECUENCIAS, TURNOS & BI 360°
 * ============================================================================
 * Motor del Cloud Simulator API para:
 * 1. Jerarquía Organizacional Dinámica (hasta 5 niveles con etiquetas editables).
 * 2. Secuencias independientes de ID por sede/nodo (SEQUENTIAL y ALPHANUM_RANDOM).
 * 3. Turnos enriquecidos con responsable, correo, celular/WhatsApp y extensión.
 * 4. Self-Service BI Canvas 360° (Tenant Plane & Control Plane acotado por RBAC)
 *    + BI Read-Only Token (SHA-256) para Power BI / Looker Studio externo.
 * 5. Propagación multi-estándar `standard_pack_code` ('ANSI_ESD_S2020' por defecto).
 */

export const VALID_STANDARD_PACKS = new Set([
  'ANSI_ESD_S2020',
  'LPA_LAYERED_AUDIT',
  'ISO_9001_IATF',
  'CUSTOM_INDUSTRIAL'
]);

const SAFE_ALPHANUM = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function normalizeStandardPack(raw) {
  const upper = String(raw || '').trim().toUpperCase();
  return VALID_STANDARD_PACKS.has(upper) ? upper : 'ANSI_ESD_S2020';
}

export function createDefaultOrgLevelLabels() {
  return {
    level_1: 'Planta / Sede',
    level_2: 'Nave / Edificio',
    level_3: 'Línea / Proyecto',
    level_4: 'Celda / Zona EPA',
    level_5: 'Estación / Equipo'
  };
}

export function recomputeAllMaterializedPaths(nodes) {
  const byId = new Map((nodes || []).map((n) => [n.node_id, n]));
  for (const node of nodes || []) {
    const segs = [];
    const seen = new Set();
    let cur = node;
    while (cur && !seen.has(cur.node_id) && segs.length < 12) {
      seen.add(cur.node_id);
      segs.unshift(String(cur.codigo_unico || cur.node_id).trim().toUpperCase());
      cur = cur.parent_node_id ? byId.get(cur.parent_node_id) : null;
    }
    node.path_materialized = `/${segs.join('/')}`;
  }
}

export function ensureOla5Sprint2State(db) {
  let dirty = false;
  if (!db.controlPlane) {
    db.controlPlane = {};
    dirty = true;
  }
  if (!Array.isArray(db.controlPlane.internalBiDashboards)) {
    db.controlPlane.internalBiDashboards = [
      {
        dashboard_id: 'BI-CP-DEFAULT-01',
        plane_scope: 'CONTROL',
        tenant_id: null,
        owner_email: 'ernesto.quijada@electrotech-ems.com',
        allowed_roles: ['SAAS_OWNER', 'SAAS_SALES_B2B', 'SAAS_PRODUCT_ANALYST'],
        nombre: 'Radar Ejecutivo SaaS · Dolor B2B y Fricción UX',
        descripcion: 'Cruce matricial de señales comerciales B2B y fricción de adopción por módulo.',
        is_shared_org: true,
        standard_pack_code: 'ALL',
        widgets: [
          {
            widget_id: 'w-cp-radar-heat',
            title: 'Mapa de Calor Comercial B2B (Categoría × Severidad)',
            widget_type: 'HEATMAP_MATRIX',
            dataset: 'COMMERCIAL_RADAR',
            metric: 'COUNT',
            row_dimension: 'ASSET_CATEGORY',
            col_dimension: 'SEVERITY',
            standard_pack_filter: 'ALL'
          },
          {
            widget_id: 'w-cp-ux-bar',
            title: 'Fricción UX por Módulo/Componente',
            widget_type: 'BAR_SERIES',
            dataset: 'UX_FRICTION',
            metric: 'COUNT',
            row_dimension: 'COMPONENT',
            col_dimension: null,
            standard_pack_filter: 'ALL'
          }
        ],
        updated_at: new Date().toISOString()
      }
    ];
    dirty = true;
  }

  if (!Array.isArray(db.controlPlane.uxFrictionTelemetry) || db.controlPlane.uxFrictionTelemetry.length === 0) {
    db.controlPlane.uxFrictionTelemetry = [
      { id_ux: 'UX-01', module_name: 'kiosco', component: 'Captura 10^n', severity: 'ALTA', plant: 'Pod MX-BAJIO', standard_pack: 'ANSI_ESD_S2020', cycle_minutes: 4.8, failed: true, count: 14 },
      { id_ux: 'UX-02', module_name: 'capa', component: 'Cierre Estructurado IA', severity: 'MEDIA', plant: 'Pod MX-NORTE', standard_pack: 'ANSI_ESD_S2020', cycle_minutes: 3.1, failed: false, count: 9 },
      { id_ux: 'UX-03', module_name: 'datahub', component: 'Configuración Webhooks', severity: 'MEDIA', plant: 'Pod LATAM', standard_pack: 'ANSI_ESD_S2020', cycle_minutes: 5.5, failed: true, count: 7 },
      { id_ux: 'UX-04', module_name: 'rtls', component: 'Vinculación Tag RFID', severity: 'BAJA', plant: 'Pod NA-EU', standard_pack: 'ANSI_ESD_S2020', cycle_minutes: 2.2, failed: false, count: 5 },
      { id_ux: 'UX-05', module_name: 'sops', component: 'Carga PDF N1', severity: 'BAJA', plant: 'Pod MX-BAJIO', standard_pack: 'LPA_LAYERED_AUDIT', cycle_minutes: 1.9, failed: false, count: 6 }
    ];
    dirty = true;
  }

  for (const tenant of Object.values(db.tenants || {})) {
    if (!tenant.orgLevelLabels) {
      tenant.orgLevelLabels = createDefaultOrgLevelLabels();
      dirty = true;
    }

    if (!Array.isArray(tenant.orgHierarchyNodes) || tenant.orgHierarchyNodes.length === 0) {
      const nowIso = new Date().toISOString();
      const nodes = [];
      for (const pl of tenant.plantas || []) {
        const plantCode = String(pl.id_planta || 'PLT').replace(/^PLT-/, '').slice(0, 8).toUpperCase();
        const plantNodeId = `NOD-${pl.id_planta}`;
        nodes.push({
          node_id: plantNodeId,
          tenant_id: tenant.tenant_id,
          parent_node_id: null,
          id_planta_ref: pl.id_planta,
          level_depth: 1,
          level_type_label: tenant.orgLevelLabels.level_1,
          nombre: pl.nombre_planta,
          codigo_unico: plantCode,
          color_etiqueta: '#1e40af',
          path_materialized: `/${plantCode}`,
          standard_pack_code: 'ANSI_ESD_S2020',
          activo: true,
          created_at: nowIso,
          updated_at: nowIso
        });

        const naveId = `NOD-NAVE-${pl.id_planta}`;
        nodes.push({
          node_id: naveId,
          tenant_id: tenant.tenant_id,
          parent_node_id: plantNodeId,
          id_planta_ref: pl.id_planta,
          level_depth: 2,
          level_type_label: tenant.orgLevelLabels.level_2,
          nombre: `Nave Principal · ${pl.nombre_planta.split('·')[0].trim()}`,
          codigo_unico: `${plantCode}-N1`,
          color_etiqueta: '#0f766e',
          path_materialized: `/${plantCode}/${plantCode}-N1`,
          standard_pack_code: 'ANSI_ESD_S2020',
          activo: true,
          created_at: nowIso,
          updated_at: nowIso
        });

        const plantAreas = (tenant.areas || []).filter((ar) => ar.id_planta === pl.id_planta);
        for (const ar of plantAreas) {
          const areaCode = String(ar.id_area || 'EPA').replace(/^AREA-/, '').toUpperCase();
          nodes.push({
            node_id: `NOD-${ar.id_area}`,
            tenant_id: tenant.tenant_id,
            parent_node_id: naveId,
            id_planta_ref: pl.id_planta,
            level_depth: 3,
            level_type_label: tenant.orgLevelLabels.level_3,
            nombre: ar.nombre_area,
            codigo_unico: areaCode,
            color_etiqueta: ar.color_etiqueta || '#0284c7',
            path_materialized: `/${plantCode}/${plantCode}-N1/${areaCode}`,
            standard_pack_code: 'ANSI_ESD_S2020',
            activo: true,
            created_at: nowIso,
            updated_at: nowIso
          });
        }
      }
      recomputeAllMaterializedPaths(nodes);
      tenant.orgHierarchyNodes = nodes;
      dirty = true;
    }

    if (!Array.isArray(tenant.assetSequenceScopes) || tenant.assetSequenceScopes.length === 0) {
      const nowIso = new Date().toISOString();
      tenant.assetSequenceScopes = (tenant.plantas || []).map((pl, idx) => {
        const prefixHint = /guadalajara|azteca/i.test(pl.nombre_planta || '')
          ? 'GDL-ESD-'
          : /monterrey/i.test(pl.nombre_planta || '')
            ? 'MTY-ESD-'
            : /m[eé]rida|maya/i.test(pl.nombre_planta || '')
              ? 'MID-ESD-'
              : `S${idx + 1}-ESD-`;
        return {
          scope_key: pl.id_planta,
          scope_label: pl.nombre_planta,
          id_planta: pl.id_planta,
          org_node_id: `NOD-${pl.id_planta}`,
          id_mode: 'SEQUENTIAL',
          prefix: prefixHint,
          padding_digits: 4,
          ultimo_consecutivo: (tenant.activos || []).filter((a) => a.id_planta === pl.id_planta).length,
          random_length: 4,
          standard_pack_code: 'ANSI_ESD_S2020',
          updated_at: nowIso
        };
      });
      dirty = true;
    }

    // Propagar standard_pack_code y org_node_id a activos/protocolos/turnos existentes sin romper compatibilidad
    for (const a of tenant.activos || []) {
      if (!a.standard_pack_code) {
        a.standard_pack_code = 'ANSI_ESD_S2020';
        dirty = true;
      }
      if (!a.org_node_id && a.id_area) {
        const matchedNode = (tenant.orgHierarchyNodes || []).find((n) => n.node_id === `NOD-${a.id_area}`);
        if (matchedNode) {
          a.org_node_id = matchedNode.node_id;
          a.org_node_path = matchedNode.path_materialized;
          dirty = true;
        }
      }
    }

    for (const f of tenant.formularios || []) {
      if (!f.standard_pack_code) {
        f.standard_pack_code = 'ANSI_ESD_S2020';
        dirty = true;
      }
    }

    for (const trn of tenant.turnos || []) {
      if (!trn.standard_pack_code) {
        trn.standard_pack_code = 'ANSI_ESD_S2020';
        dirty = true;
      }
      if (trn.responsable_nombre === undefined) {
        trn.responsable_nombre = trn.codigo_turno === 'T1' ? 'Laura Torres' : trn.codigo_turno === 'T2' ? 'Miguel Vega' : 'Guardia EPA Nocturna';
        trn.responsable_email = trn.codigo_turno === 'T1' ? 'laura.torres@electrotech-ems.com' : 'epa.turnos@electrotech-ems.com';
        trn.responsable_telefono = '+52 33 1450 2200';
        trn.responsable_extension = trn.codigo_turno === 'T1' ? '4101' : '4102';
        dirty = true;
      }
    }

    if (!Array.isArray(tenant.biCustomDashboards) || tenant.biCustomDashboards.length === 0) {
      const nowStamp = new Date().toISOString();
      tenant.biCustomDashboards = [
        {
          dashboard_id: `BI-TNT-${tenant.tenant_id}-01`,
          plane_scope: 'TENANT',
          tenant_id: tenant.tenant_id,
          owner_email: 'elena.reportes@electrotech-ems.com',
          nombre: 'Resumen Ejecutivo de Cumplimiento',
          descripcion: 'Indicadores clave, tendencia de cumplimiento, distribución de estados y desempeño por ubicación y turno.',
          is_shared_org: true,
          published_to_control_center: true,
          published_at: nowStamp,
          published_by: 'elena.reportes@electrotech-ems.com',
          target_roles: ['ALL'],
          template_category: 'EJECUTIVO',
          standard_pack_code: 'ANSI_ESD_S2020',
          widgets: [
            {
              widget_id: 'w-exec-kpi-comp',
              title: 'Cumplimiento Global',
              subtitle: 'Estaciones en norma vs meta',
              widget_type: 'KPI_SPARKLINE',
              dataset: 'AUDITS',
              metric: 'COMPLIANCE_PCT',
              row_dimension: 'ORG_NODE',
              col_dimension: null,
              group_by: 'DATE',
              kpi_metric_kind: 'COMPLIANCE_PCT',
              goal_pct: 95,
              accent_color: '#059669',
              standard_pack_filter: 'ALL',
              layout: { x: 0, y: 0, w: 3, h: 3, minW: 3, minH: 3 },
            },
            {
              widget_id: 'w-exec-kpi-capa',
              title: 'Acciones Correctivas Abiertas',
              subtitle: 'Casos activos por cerrar',
              widget_type: 'KPI_SPARKLINE',
              dataset: 'CAPA',
              metric: 'COUNT',
              row_dimension: 'SEVERITY',
              col_dimension: null,
              group_by: 'CAUSE',
              kpi_metric_kind: 'OPEN_CAPAS',
              accent_color: '#e11d48',
              standard_pack_filter: 'ALL',
              layout: { x: 3, y: 0, w: 3, h: 3, minW: 3, minH: 3 },
            },
            {
              widget_id: 'w-exec-kpi-audits',
              title: 'Verificaciones Realizadas',
              subtitle: 'Inspecciones en el período',
              widget_type: 'KPI_SPARKLINE',
              dataset: 'AUDITS',
              metric: 'COUNT',
              row_dimension: 'ORG_NODE',
              col_dimension: null,
              group_by: 'DATE',
              kpi_metric_kind: 'TOTAL_AUDITS',
              accent_color: '#0F4C81',
              standard_pack_filter: 'ALL',
              layout: { x: 6, y: 0, w: 3, h: 3, minW: 3, minH: 3 },
            },
            {
              widget_id: 'w-exec-kpi-cycle',
              title: 'Tiempo Promedio de Revisión',
              subtitle: 'Minutos por estación verificada',
              widget_type: 'KPI_SPARKLINE',
              dataset: 'AUDITS',
              metric: 'AVG_CYCLE_MIN',
              row_dimension: 'SHIFT',
              col_dimension: null,
              group_by: 'SHIFT',
              kpi_metric_kind: 'AVG_CYCLE_MIN',
              accent_color: '#4f46e5',
              standard_pack_filter: 'ALL',
              layout: { x: 9, y: 0, w: 3, h: 3, minW: 3, minH: 3 },
            },
            {
              widget_id: 'w-exec-trend',
              title: 'Evolución de Cumplimiento en el Tiempo',
              subtitle: 'Tendencia diaria frente a la meta normativa (95%)',
              widget_type: 'AREA_TREND',
              dataset: 'AUDITS',
              metric: 'COMPLIANCE_PCT',
              row_dimension: 'ORG_NODE',
              col_dimension: null,
              group_by: 'DATE',
              goal_pct: 95,
              accent_color: '#0F4C81',
              allow_live_chart_switch: true,
              standard_pack_filter: 'ALL',
              layout: { x: 0, y: 3, w: 7, h: 6, minW: 4, minH: 5 },
            },
            {
              widget_id: 'w-exec-status',
              title: 'Distribución por Estado Operativo',
              subtitle: 'Proporción de estaciones en norma, por vencer o con hallazgo',
              widget_type: 'DONUT_CHART',
              dataset: 'AUDITS',
              metric: 'COUNT',
              row_dimension: 'SEVERITY',
              col_dimension: null,
              group_by: 'STATUS',
              accent_color: '#059669',
              allow_live_chart_switch: true,
              standard_pack_filter: 'ALL',
              layout: { x: 7, y: 3, w: 5, h: 6, minW: 4, minH: 5 },
            },
            {
              widget_id: 'w-exec-area-bars',
              title: 'Desempeño por Ubicación / Cuadrante',
              subtitle: 'Comparativa de estaciones conformes, en vigilancia y con falla',
              widget_type: 'BAR_VERTICAL',
              dataset: 'AUDITS',
              metric: 'COUNT',
              row_dimension: 'ORG_NODE',
              col_dimension: null,
              group_by: 'AREA',
              accent_color: '#0F4C81',
              allow_live_chart_switch: true,
              standard_pack_filter: 'ALL',
              layout: { x: 0, y: 9, w: 6, h: 6, minW: 4, minH: 5 },
            },
            {
              widget_id: 'w-exec-heatmap',
              title: 'Mapa de Calor: Ubicación por Turno',
              subtitle: 'Porcentaje de cumplimiento cruzando cada área contra turnos activos',
              widget_type: 'HEATMAP_MATRIX',
              dataset: 'AUDITS',
              metric: 'COMPLIANCE_PCT',
              row_dimension: 'ORG_NODE',
              col_dimension: 'SHIFT',
              group_by: 'AREA',
              accent_color: '#059669',
              allow_live_chart_switch: true,
              standard_pack_filter: 'ALL',
              layout: { x: 6, y: 9, w: 6, h: 6, minW: 4, minH: 5 },
            },
          ],
          updated_at: nowStamp,
        },
        {
          dashboard_id: `BI-TNT-${tenant.tenant_id}-02`,
          plane_scope: 'TENANT',
          tenant_id: tenant.tenant_id,
          owner_email: 'javier.calidad@electrotech-ems.com',
          nombre: 'Control Normativo y Acciones Correctivas',
          descripcion: 'Seguimiento de límites científicos de resistencia S20.20 y causas principales de hallazgos.',
          is_shared_org: true,
          published_to_control_center: true,
          published_at: nowStamp,
          published_by: 'javier.calidad@electrotech-ems.com',
          target_roles: ['ALL'],
          template_category: 'NORMATIVO',
          standard_pack_code: 'ANSI_ESD_S2020',
          widgets: [
            {
              widget_id: 'w-norm-scientific',
              title: 'Tendencia de Mediciones frente a Límites Normativos',
              subtitle: 'Lecturas log10(Ω) comparadas contra banda oficial 10⁶ – 10⁹ Ω',
              widget_type: 'SCIENTIFIC_LIMITS',
              dataset: 'AUDITS',
              metric: 'COMPLIANCE_PCT',
              row_dimension: 'ORG_NODE',
              col_dimension: null,
              group_by: 'DATE',
              accent_color: '#0F4C81',
              allow_live_chart_switch: true,
              standard_pack_filter: 'ANSI_ESD_S2020',
              layout: { x: 0, y: 0, w: 7, h: 6, minW: 5, minH: 5 },
            },
            {
              widget_id: 'w-norm-causes',
              title: 'Causas Principales de Hallazgos',
              subtitle: 'Distribución de acciones correctivas registradas',
              widget_type: 'DONUT_CHART',
              dataset: 'CAPA',
              metric: 'COUNT',
              row_dimension: 'ASSET_CATEGORY',
              col_dimension: null,
              group_by: 'CAUSE',
              accent_color: '#d97706',
              allow_live_chart_switch: true,
              standard_pack_filter: 'ANSI_ESD_S2020',
              layout: { x: 7, y: 0, w: 5, h: 6, minW: 4, minH: 5 },
            },
            {
              widget_id: 'w-norm-protocols',
              title: 'Cobertura por Norma / Protocolo',
              subtitle: 'Estaciones activas agrupadas por protocolo de inspección',
              widget_type: 'BAR_HORIZONTAL',
              dataset: 'AUDITS',
              metric: 'COUNT',
              row_dimension: 'STANDARD_PACK',
              col_dimension: null,
              group_by: 'PROTOCOL',
              accent_color: '#4f46e5',
              allow_live_chart_switch: true,
              standard_pack_filter: 'ALL',
              layout: { x: 0, y: 6, w: 12, h: 5, minW: 6, minH: 5 },
            },
          ],
          updated_at: nowStamp,
        },
      ];
      dirty = true;
    }

    if (!Array.isArray(tenant.biReadOnlyTokens)) {
      tenant.biReadOnlyTokens = [];
      dirty = true;
    }
  }

  return dirty;
}

export function saveOrgLevelLabelsRecord(tenant, labels) {
  const cur = tenant.orgLevelLabels || createDefaultOrgLevelLabels();
  const next = {
    level_1: String(labels?.level_1 || cur.level_1).trim() || cur.level_1,
    level_2: String(labels?.level_2 || cur.level_2).trim() || cur.level_2,
    level_3: String(labels?.level_3 || cur.level_3).trim() || cur.level_3,
    level_4: String(labels?.level_4 || cur.level_4).trim() || cur.level_4,
    level_5: String(labels?.level_5 || cur.level_5).trim() || cur.level_5
  };
  tenant.orgLevelLabels = next;
  const labelMap = { 1: next.level_1, 2: next.level_2, 3: next.level_3, 4: next.level_4, 5: next.level_5 };
  for (const node of tenant.orgHierarchyNodes || []) {
    node.level_type_label = labelMap[node.level_depth] || node.level_type_label;
  }
  return { success: true, level_labels: next };
}

export function saveOrgHierarchyNodeRecord(tenant, payload) {
  const nodes = tenant.orgHierarchyNodes || [];
  const nombre = String(payload?.nombre || '').trim();
  const codigoUnico = String(payload?.codigo_unico || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!nombre) return { success: false, error: 'El nombre del nodo organizacional es obligatorio.' };
  if (!codigoUnico || codigoUnico.length < 2) {
    return { success: false, error: 'El código único del nodo es obligatorio (mínimo 2 caracteres).' };
  }

  const parentId = payload?.parent_node_id ? String(payload.parent_node_id).trim() : null;
  const parentNode = parentId ? nodes.find((n) => n.node_id === parentId) : null;
  if (parentId && !parentNode) {
    return { success: false, error: `Nodo padre '${parentId}' no encontrado.` };
  }

  const maxDepth = Math.max(2, Math.min(10, Number(tenant.topologySchema?.levels?.length || 10)));
  const depth = parentNode
    ? Math.min(maxDepth, Number(parentNode.level_depth) + 1)
    : Math.max(1, Math.min(maxDepth, Number(payload?.level_depth || 1)));

  const nodeId =
    String(payload?.node_id || '').trim() ||
    `NOD-${codigoUnico}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  if (parentId === nodeId) {
    return { success: false, error: 'Un nodo no puede ser padre de sí mismo.' };
  }

  const idPlantaRef = payload?.id_planta_ref || parentNode?.id_planta_ref || tenant.plantas?.[0]?.id_planta || null;
  const duplicateCode = nodes.find(
    (n) =>
      n.node_id !== nodeId &&
      n.id_planta_ref === idPlantaRef &&
      String(n.codigo_unico).toUpperCase() === codigoUnico
  );
  if (duplicateCode) {
    return {
      success: false,
      error: `El código único '${codigoUnico}' ya existe en esta sede (${duplicateCode.nombre}).`
    };
  }

  const labels = tenant.orgLevelLabels || createDefaultOrgLevelLabels();
  const labelMap = { 1: labels.level_1, 2: labels.level_2, 3: labels.level_3, 4: labels.level_4, 5: labels.level_5 };
  for (const spec of tenant.topologySchema?.levels || []) {
    labelMap[spec.depth] = spec.label;
  }
  const nowIso = new Date().toISOString();

  const record = {
    node_id: nodeId,
    tenant_id: tenant.tenant_id,
    parent_node_id: parentId,
    id_planta_ref: idPlantaRef,
    level_depth: depth,
    level_type_label: String(payload?.level_type_label || labelMap[depth] || `Nivel ${depth}`).trim(),
    nombre,
    codigo_unico: codigoUnico,
    color_etiqueta: String(payload?.color_etiqueta || '#1e40af').trim(),
    path_materialized: `/${codigoUnico}`,
    standard_pack_code: normalizeStandardPack(payload?.standard_pack_code),
    custom_attributes:
      payload?.custom_attributes && typeof payload.custom_attributes === 'object'
        ? payload.custom_attributes
        : undefined,
    responsible_teams:
      payload?.responsible_teams && typeof payload.responsible_teams === 'object'
        ? payload.responsible_teams
        : undefined,
    activo: payload?.activo !== false,
    updated_at: nowIso
  };

  const idx = nodes.findIndex((n) => n.node_id === nodeId);
  if (idx >= 0) {
    nodes[idx] = {
      ...nodes[idx],
      ...record,
      custom_attributes: record.custom_attributes ?? nodes[idx].custom_attributes ?? {},
      responsible_teams: record.responsible_teams ?? nodes[idx].responsible_teams ?? {}
    };
  } else {
    nodes.push({
      ...record,
      custom_attributes: record.custom_attributes || {},
      responsible_teams: record.responsible_teams || {},
      created_at: nowIso
    });
  }
  recomputeAllMaterializedPaths(nodes);
  tenant.orgHierarchyNodes = nodes;
  syncUnifiedTopologyForTenant(tenant);

  const saved = nodes.find((n) => n.node_id === nodeId);
  return { success: true, node: saved };
}

export function deleteOrgHierarchyNodeRecord(tenant, nodeId) {
  const id = String(nodeId || '').trim();
  const nodes = tenant.orgHierarchyNodes || [];
  const hasChildren = nodes.some((n) => n.parent_node_id === id);
  if (hasChildren) {
    return {
      success: false,
      error: 'No puedes eliminar este nodo mientras tenga nodos hijos dependientes. Elimina o reubica los hijos primero.'
    };
  }
  const before = nodes.length;
  tenant.orgHierarchyNodes = nodes.filter((n) => n.node_id !== id);
  if (tenant.orgHierarchyNodes.length === before) {
    return { success: false, error: `Nodo '${id}' no encontrado.` };
  }
  return { success: true, id, message: `Nodo ${id} eliminado.` };
}

export function saveAssetSequenceScopeRecord(tenant, payload) {
  const scopeKey = String(payload?.scope_key || '').trim();
  const prefixRaw = String(payload?.prefix || '').trim().toUpperCase();
  if (!scopeKey) return { success: false, error: 'scope_key (Planta o Nodo) es obligatorio.' };
  if (!prefixRaw || prefixRaw.length < 2) {
    return { success: false, error: 'El prefijo de folio es obligatorio (ej. GDL-ESD- o MTY-).' };
  }
  const idMode = String(payload?.id_mode || 'SEQUENTIAL').toUpperCase() === 'ALPHANUM_RANDOM'
    ? 'ALPHANUM_RANDOM'
    : 'SEQUENTIAL';
  const normalizedPrefix = prefixRaw.endsWith('-') ? prefixRaw : `${prefixRaw}-`;

  const scopes = tenant.assetSequenceScopes || [];
  const idx = scopes.findIndex((s) => s.scope_key === scopeKey);
  const existing = idx >= 0 ? scopes[idx] : null;

  const plantMatch = (tenant.plantas || []).find((p) => p.id_planta === (payload?.id_planta || scopeKey));
  const nodeMatch = (tenant.orgHierarchyNodes || []).find((n) => n.node_id === (payload?.org_node_id || scopeKey));

  const record = {
    scope_key: scopeKey,
    scope_label:
      String(payload?.scope_label || '').trim() ||
      nodeMatch?.nombre ||
      plantMatch?.nombre_planta ||
      existing?.scope_label ||
      scopeKey,
    id_planta: payload?.id_planta ?? plantMatch?.id_planta ?? nodeMatch?.id_planta_ref ?? existing?.id_planta ?? null,
    org_node_id: payload?.org_node_id ?? nodeMatch?.node_id ?? existing?.org_node_id ?? null,
    id_mode: idMode,
    prefix: normalizedPrefix,
    padding_digits: Math.max(3, Math.min(8, Number(payload?.padding_digits || existing?.padding_digits || 4))),
    ultimo_consecutivo: existing ? Number(existing.ultimo_consecutivo || 0) : 0,
    random_length: Math.max(4, Math.min(8, Number(payload?.random_length || existing?.random_length || 4))),
    standard_pack_code: normalizeStandardPack(payload?.standard_pack_code || existing?.standard_pack_code),
    updated_at: new Date().toISOString()
  };

  if (idx >= 0) scopes[idx] = record;
  else scopes.push(record);
  tenant.assetSequenceScopes = scopes;
  return { success: true, sequence: record };
}

export function generateNextScopedAssetIdForTenant(tenant, scopeKey, commitCounter = false) {
  const scopes = tenant.assetSequenceScopes || [];
  const ancestorPlantId = resolvePlantIdForOrgNode(tenant.orgHierarchyNodes || [], scopeKey);
  const scope =
    scopes.find((s) => s.scope_key === scopeKey) ||
    scopes.find((s) => s.org_node_id === scopeKey) ||
    scopes.find((s) => s.id_planta === scopeKey) ||
    (ancestorPlantId ? scopes.find((s) => s.scope_key === ancestorPlantId || s.id_planta === ancestorPlantId) : null) ||
    scopes[0] || {
      scope_key: scopeKey || 'DEFAULT',
      id_mode: 'SEQUENTIAL',
      prefix: 'ESD-',
      padding_digits: 4,
      ultimo_consecutivo: tenant.assetSequenceLast || 0,
      random_length: 4
    };

  const existingIds = new Set((tenant.activos || []).map((a) => String(a.id_activo || '').trim().toUpperCase()));
  const prefix = scope.prefix.endsWith('-') ? scope.prefix : `${scope.prefix}-`;

  if (scope.id_mode === 'ALPHANUM_RANDOM') {
    const len = Math.max(4, Math.min(8, Number(scope.random_length || 4)));
    let candidate = '';
    for (let i = 0; i < 200; i++) {
      const bytes = crypto.randomBytes(len);
      let suffix = '';
      for (let b = 0; b < len; b++) {
        suffix += SAFE_ALPHANUM[bytes[b] % SAFE_ALPHANUM.length];
      }
      const nextCand = `${prefix}${suffix}`;
      if (!existingIds.has(nextCand)) {
        candidate = nextCand;
        break;
      }
    }
    if (!candidate) return { success: false, error: 'No se pudo generar folio alfanumérico único.' };
    if (commitCounter && scope) {
      scope.ultimo_consecutivo = Number(scope.ultimo_consecutivo || 0) + 1;
      scope.updated_at = new Date().toISOString();
    }
    return { success: true, next_id: candidate, scope_key: scope.scope_key, id_mode: 'ALPHANUM_RANDOM' };
  }

  const pad = Math.max(3, Math.min(8, Number(scope.padding_digits || 4)));
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rx = new RegExp(`^${escaped}(\\d+)$`);
  let maxNum = Math.max(0, Number(scope.ultimo_consecutivo || 0));
  for (const id of existingIds) {
    const m = id.match(rx);
    if (m) {
      const parsed = parseInt(m[1], 10);
      if (parsed > maxNum) maxNum = parsed;
    }
  }
  let nextNum = maxNum + 1;
  let candidate = `${prefix}${String(nextNum).padStart(pad, '0')}`;
  while (existingIds.has(candidate)) {
    nextNum += 1;
    candidate = `${prefix}${String(nextNum).padStart(pad, '0')}`;
  }
  if (commitCounter && scope) {
    scope.ultimo_consecutivo = nextNum;
    scope.updated_at = new Date().toISOString();
  }
  return { success: true, next_id: candidate, scope_key: scope.scope_key, id_mode: 'SEQUENTIAL', next_counter: nextNum };
}

function resolveDynamicBiDatasetsForContext(db, tenant, session, planeScope = 'TENANT') {
  const keys = [];
  const labels = {};
  const modules = db?.controlPlane?.dynamicWorkflowModules || [];
  if (!Array.isArray(modules) || modules.length === 0) return { keys, labels };

  const scope = String(planeScope || 'TENANT').toUpperCase() === 'CONTROL' ? 'CONTROL' : 'TENANT';
  const planCode = String(tenant?.entitlements?.plan_codigo || 'PRO_MULTI_SITE').toUpperCase();
  const canonicalCp = normalizeControlPlaneRole(session?.rol);

  for (const mod of modules) {
    if (!mod.activo || !mod.expose_in_bi_canvas) continue;
    if (scope === 'TENANT') {
      if (mod.target_plane !== 'TENANT') continue;
      const plans = Array.isArray(mod.enabled_plans_json) ? mod.enabled_plans_json.map((p) => String(p).toUpperCase()) : [];
      if (plans.length > 0 && !plans.includes(planCode) && canonicalCp !== 'SAAS_OWNER') continue;
    } else if (!canonicalCp) {
      continue;
    }
    const key = `DYN_${String(mod.slug || '').toUpperCase().replace(/[^A-Z0-9_]/g, '_')}`;
    keys.push(key);
    labels[key] = `Flujo No-Code: ${mod.nombre_ejecutivo}`;
  }
  return { keys, labels };
}

export function resolveAllowedBiDatasetsForSession(session, planeScope = 'TENANT', db = null, tenant = null) {
  const scope = String(planeScope || 'TENANT').toUpperCase() === 'CONTROL' ? 'CONTROL' : 'TENANT';
  const dyn = db ? resolveDynamicBiDatasetsForContext(db, tenant, session, scope) : { keys: [] };
  if (scope === 'TENANT') {
    return ['AUDITS', 'CAPA', 'RUL_MTBF', 'RTLS', ...dyn.keys];
  }
  const canonical = normalizeControlPlaneRole(session?.rol);
  if (!canonical) return [];
  if (canonical === 'SAAS_OWNER') {
    return ['COMMERCIAL_RADAR', 'UX_FRICTION', 'AUDITS', 'CAPA', 'RUL_MTBF', 'RTLS', ...dyn.keys];
  }
  if (canonical === 'SAAS_CORPORATE_DIRECTOR') {
    return ['COMMERCIAL_RADAR', 'UX_FRICTION', ...dyn.keys];
  }
  if (canonical === 'SAAS_SALES_B2B') {
    return ['COMMERCIAL_RADAR', ...dyn.keys];
  }
  if (canonical === 'SAAS_PRODUCT_ANALYST') {
    return ['UX_FRICTION', ...dyn.keys];
  }
  return [];
}

function buildFlatRecordsForDataset(db, tenant, dataset, planeScope = 'TENANT') {
  const assetById = new Map((tenant?.activos || []).map((a) => [a.id_activo, a]));
  const plantNameById = new Map((tenant?.plantas || []).map((p) => [p.id_planta, p.nombre_planta]));
  const nodeById = new Map((tenant?.orgHierarchyNodes || []).map((n) => [n.node_id, n]));

  if (String(dataset || '').startsWith('DYN_')) {
    const targetSlug = String(dataset).slice(4).toLowerCase();
    const mod = (db?.controlPlane?.dynamicWorkflowModules || []).find(
      (m) => String(m.slug || '').toLowerCase() === targetSlug
    );
    if (!mod) return [];
    const finalStates = new Set(
      (mod.workflow_states_json || []).filter((s) => s.is_final).map((s) => String(s.state_key).toUpperCase())
    );
    const stateLabelByKey = new Map(
      (mod.workflow_states_json || []).map((s) => [String(s.state_key).toUpperCase(), s.label])
    );
    const allRecs = db?.dynamicWorkflowRecords || [];
    const scopedRecs = allRecs.filter((r) => {
      if (r.workflow_module_id !== mod.workflow_module_id) return false;
      if (planeScope === 'TENANT') return r.tenant_id === tenant?.tenant_id;
      return true;
    });
    return scopedRecs.map((r) => {
      const stateKey = String(r.current_state || '').toUpperCase();
      const isFinal = finalStates.has(stateKey);
      const hasCapaAuto = (r.automation_logs_json || []).some((l) => l.action === 'CREATE_CAPA_TICKET');
      const nodeObj = r.org_node_id ? nodeById.get(r.org_node_id) : null;
      return {
        org_node: nodeObj?.nombre || r.org_node_id || 'General Planta',
        shift: String(r.created_at || '').slice(0, 10) || 'Hoy',
        asset_category: r.id_activo_ref || mod.nombre_ejecutivo,
        severity: stateLabelByKey.get(stateKey) || stateKey,
        component: stateLabelByKey.get(stateKey) || stateKey,
        plant: plantNameById.get(r.id_planta) || r.id_planta || 'Planta Principal',
        standard_pack: 'CUSTOM_INDUSTRIAL',
        passed: isFinal && !hasCapaAuto,
        failed: hasCapaAuto || stateKey === 'RECHAZADO',
        cycle_minutes: Math.max(1, (r.state_history_json || []).length * 15),
        mtbf_days: 30,
        weight: 1
      };
    });
  }

  const resolveAssetNodeName = (asset) => {
    if (!asset) return 'Sin Nodo';
    if (asset.org_node_id && nodeById.has(asset.org_node_id)) {
      return nodeById.get(asset.org_node_id).nombre;
    }
    return asset.nombre_area || asset.id_area || 'Sin Nodo';
  };

  if (dataset === 'AUDITS') {
    return (tenant.auditorias || []).map((au) => {
      const a = assetById.get(au.id_activo);
      const passed = String(au.dictamen || '').toUpperCase() === 'CUMPLE';
      return {
        org_node: resolveAssetNodeName(a),
        shift: au.turno || 'T1 (Matutino)',
        asset_category: a?.tipo_activo || 'GENERAL',
        severity: passed ? 'NOMINAL' : 'ALTA',
        component: a?.tipo_activo || 'ESTACION_EPA',
        plant: plantNameById.get(a?.id_planta) || a?.id_planta || 'Planta Principal',
        standard_pack: normalizeStandardPack(au.standard_pack_code || a?.standard_pack_code),
        passed,
        failed: !passed,
        cycle_minutes: Number(au.minutos_ciclo || 2.5),
        mtbf_days: passed ? 90 : 14,
        weight: 1
      };
    });
  }

  if (dataset === 'CAPA') {
    const lifecycleCache = new Map();
    const getLifecycle = (assetId) => {
      if (!assetId) return null;
      if (!lifecycleCache.has(assetId)) {
        const res = computeAssetLifecycleProfile(tenant, assetId);
        lifecycleCache.set(assetId, res?.profile || null);
      }
      return lifecycleCache.get(assetId);
    };
    const nowMs = Date.now();
    return (tenant.tickets || []).map((t) => {
      const a = assetById.get(t.id_activo);
      const closed = String(t.estado || '').toUpperCase() === 'CERRADO';
      const createdMs = Date.parse(t.fecha_creacion || '') || nowMs;
      const endMs = closed && t.fecha_cierre ? Date.parse(t.fecha_cierre) || nowMs : nowMs;
      const elapsedMinutes = Math.max(1, Math.round((endMs - createdMs) / 60000));
      const lc = getLifecycle(t.id_activo);
      return {
        org_node: resolveAssetNodeName(a),
        shift: t.turno || 'Sin turno',
        asset_category: a?.tipo_activo || 'GENERAL',
        severity: t.prioridad || (closed ? 'MEDIA' : 'CRITICA'),
        component: t.componente_afectado || a?.tipo_activo || 'ACTIVO_EPA',
        plant: plantNameById.get(t.id_planta || a?.id_planta) || t.id_planta || 'Planta Principal',
        standard_pack: normalizeStandardPack(t.standard_pack_code || a?.standard_pack_code),
        passed: closed,
        failed: !closed,
        cycle_minutes: elapsedMinutes,
        mtbf_days: Number(lc?.mtbf_dias ?? (closed ? 90 : 30)),
        weight: 1
      };
    });
  }

  if (dataset === 'RUL_MTBF') {
    return (tenant.activos || []).map((a) => {
      const lc = computeAssetLifecycleProfile(tenant, a.id_activo)?.profile || null;
      const mtbfDays = Number(lc?.mtbf_dias ?? 180);
      const rulDays = lc?.rul_dias_estimados ?? null;
      const riskLevel = lc?.riesgo_vida_util || 'OPTIMO';
      const isRisk =
        a.estado_kpi === 'FALLA' ||
        a.estado_kpi === 'VENCIDO' ||
        riskLevel === 'REEMPLAZO_INMINENTE' ||
        riskLevel === 'PREVENTIVO_PROXIMO' ||
        riskLevel === 'VIGILANCIA' ||
        (rulDays !== null && rulDays <= 45);
      return {
        org_node: resolveAssetNodeName(a),
        shift: 'Ciclo Continuo',
        asset_category: a.tipo_activo || 'GENERAL',
        severity: riskLevel === 'REEMPLAZO_INMINENTE' ? 'CRITICA' : isRisk ? 'ALTA' : 'NOMINAL',
        component: a.tipo_activo === 'IONIZADOR' ? 'EMISOR_IONIZADOR' : a.tipo_activo || 'SUPERFICIE_TAPETE',
        plant: plantNameById.get(a.id_planta) || a.id_planta || 'Planta Principal',
        standard_pack: normalizeStandardPack(a.standard_pack_code),
        passed: !isRisk,
        failed: isRisk,
        cycle_minutes: Number(rulDays ?? a.frecuencia_dias ?? 30),
        mtbf_days: mtbfDays,
        weight: 1
      };
    });
  }

  if (dataset === 'RTLS') {
    return (tenant.rtlsEvents || []).map((ev) => {
      const a = assetById.get(ev.id_activo);
      const isAlert = ev.event_type === 'GEOFENCE_BREACH' || ev.event_type === 'PORTAL_EXIT';
      return {
        org_node: resolveAssetNodeName(a),
        shift: 'Tiempo Real IoT',
        asset_category: ev.tecnologia || 'BLE',
        severity: isAlert ? 'CRITICA' : 'NOMINAL',
        component: ev.gateway_nombre || ev.id_gateway || 'Gateway RTLS',
        plant: plantNameById.get(ev.id_planta) || ev.id_planta || 'Planta Principal',
        standard_pack: normalizeStandardPack(a?.standard_pack_code),
        passed: !isAlert,
        failed: isAlert,
        cycle_minutes: Number(ev.precision_metros || 1.5),
        mtbf_days: 90,
        weight: 1
      };
    });
  }

  if (dataset === 'COMMERCIAL_RADAR') {
    return (db.controlPlane?.painClusters || []).map((c) => ({
      org_node: c.region_macro || 'LATAM_NORTH',
      shift: c.periodo_semana || '2026-W48',
      asset_category: c.tipo_activo || 'GENERAL',
      severity: c.motor_comercial === 'HARDWARE_PRODUCTS' ? 'HARDWARE_B2B' : 'CONSULTORIA_B2B',
      component: c.tipo_senal || 'PREDICTIVE_DRIFT',
      plant: c.industria_vertical || 'EMS',
      standard_pack: 'ANSI_ESD_S2020',
      passed: false,
      failed: true,
      cycle_minutes: Number(c.metricas_json?.mttr_horas_avg || 4),
      mtbf_days: 45,
      weight: Number(c.frecuencia_eventos || 1)
    }));
  }

  if (dataset === 'UX_FRICTION') {
    const liveEvents = db.controlPlane?.uxFrictionEvents || [];
    if (liveEvents.length > 0) {
      const grouped = new Map();
      for (const ev of liveEvents) {
        const mod = ev.module_name || 'kiosco';
        const comp = ev.event_type || ev.element_selector || 'UI';
        const key = `${mod}::${comp}`;
        const prev = grouped.get(key) || {
          org_node: mod,
          shift: 'Telemetría Real',
          asset_category: mod,
          severity: ev.event_type === 'VALIDATION_ERROR' || ev.event_type === 'RAGE_CLICK' ? 'ALTA' : 'MEDIA',
          component: comp,
          plant: ev.tenant_id || 'Pod Global',
          standard_pack: 'ANSI_ESD_S2020',
          passed: false,
          failed: true,
          cycle_minutes: 0,
          mtbf_days: 60,
          weight: 0,
          _durSum: 0,
        };
        prev.weight += 1;
        prev._durSum += Number(ev.duration_ms || 1500) / 1000;
        prev.cycle_minutes = Number((prev._durSum / prev.weight).toFixed(2));
        grouped.set(key, prev);
      }
      return Array.from(grouped.values()).map(({ _durSum, ...row }) => row);
    }
    return (db.controlPlane?.uxFrictionTelemetry || []).map((u) => ({
      org_node: u.module_name || 'kiosco',
      shift: 'Sesión Web',
      asset_category: u.module_name || 'kiosco',
      severity: u.severity || 'MEDIA',
      component: u.component || 'UI',
      plant: u.plant || 'Pod Global',
      standard_pack: normalizeStandardPack(u.standard_pack),
      passed: !u.failed,
      failed: Boolean(u.failed),
      cycle_minutes: Number(u.cycle_minutes || 2),
      mtbf_days: 60,
      weight: Number(u.count || 1)
    }));
  }

  return [];
}

const DIM_MAP = {
  ORG_NODE: 'org_node',
  SHIFT: 'shift',
  ASSET_CATEGORY: 'asset_category',
  SEVERITY: 'severity',
  COMPONENT: 'component',
  PLANT: 'plant',
  STANDARD_PACK: 'standard_pack'
};

const METRIC_META = {
  COUNT: { label: 'Conteo de Eventos', unit: '' },
  AVG_CYCLE_MIN: { label: 'Ciclo Promedio', unit: 'min' },
  COMPLIANCE_PCT: { label: '% Cumplimiento', unit: '%' },
  MTBF_DAYS: { label: 'MTBF Promedio', unit: 'días' },
  FAILURE_RATE_PCT: { label: 'Tasa de Falla', unit: '%' }
};

function computeMetricValue(bucket, metric) {
  if (!bucket.length) return 0;
  if (metric === 'COUNT') return bucket.reduce((acc, r) => acc + Number(r.weight ?? 1), 0);
  if (metric === 'AVG_CYCLE_MIN') {
    return Number((bucket.reduce((acc, r) => acc + Number(r.cycle_minutes || 0), 0) / bucket.length).toFixed(1));
  }
  if (metric === 'COMPLIANCE_PCT') {
    const ok = bucket.filter((r) => r.passed === true).length;
    return Number(((ok / bucket.length) * 100).toFixed(1));
  }
  if (metric === 'MTBF_DAYS') {
    const vals = bucket.map((r) => Number(r.mtbf_days || 0)).filter((v) => v > 0);
    return vals.length ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)) : 0;
  }
  if (metric === 'FAILURE_RATE_PCT') {
    const fail = bucket.filter((r) => r.failed === true).length;
    return Number(((fail / bucket.length) * 100).toFixed(1));
  }
  return bucket.length;
}

export function executeBiCanvasQueryForContext(db, tenant, session, request) {
  const planeScope = String(request?.plane_scope || 'TENANT').toUpperCase() === 'CONTROL' ? 'CONTROL' : 'TENANT';
  const dataset = String(request?.dataset || 'AUDITS').toUpperCase();
  const allowed = resolveAllowedBiDatasetsForSession(session, planeScope, db, tenant);

  if (!allowed.includes(dataset)) {
    return {
      success: false,
      dataset,
      metric: request?.metric || 'COUNT',
      metric_label: 'Acceso Restringido',
      unit: '',
      total_records: 0,
      summary_value: 0,
      row_keys: [],
      col_keys: [],
      cells: [],
      series: [],
      error: `RBAC_BI_DENIED: El rol '${session?.rol}' no tiene permiso para consultar el dataset '${dataset}' en plano ${planeScope}.`
    };
  }

  const packFilter = String(request?.standard_pack_filter || 'ALL').toUpperCase();
  let rows = buildFlatRecordsForDataset(db, tenant, dataset, planeScope);
  if (packFilter !== 'ALL') {
    rows = rows.filter((r) => normalizeStandardPack(r.standard_pack) === packFilter);
  }

  const metric = METRIC_META[request?.metric] ? request.metric : 'COUNT';
  const meta = METRIC_META[metric];
  const rowField = DIM_MAP[request?.row_dimension] || 'org_node';
  const colField = request?.col_dimension ? DIM_MAP[request.col_dimension] || null : null;

  const rowSet = new Set();
  const colSet = new Set();
  const cellMap = new Map();
  const rowMap = new Map();

  for (const r of rows) {
    const rk = String(r[rowField] || 'N/A');
    const ck = colField ? String(r[colField] || 'N/A') : 'TOTAL';
    rowSet.add(rk);
    colSet.add(ck);
    const key = `${rk}\u0000${ck}`;
    if (!cellMap.has(key)) cellMap.set(key, []);
    cellMap.get(key).push(r);
    if (!rowMap.has(rk)) rowMap.set(rk, []);
    rowMap.get(rk).push(r);
  }

  const rowKeys = Array.from(rowSet).sort((a, b) => a.localeCompare(b));
  const colKeys = Array.from(colSet).sort((a, b) => a.localeCompare(b));
  let maxVal = 0;
  const rawCells = [];

  for (const rk of rowKeys) {
    for (const ck of colKeys) {
      const bucket = cellMap.get(`${rk}\u0000${ck}`) || [];
      const val = computeMetricValue(bucket, metric);
      if (val > maxVal) maxVal = val;
      rawCells.push({ row_key: rk, col_key: ck, value: val, count: bucket.length });
    }
  }

  const cells = rawCells.map((c) => ({
    ...c,
    intensity: maxVal > 0 ? Number((c.value / maxVal).toFixed(2)) : 0
  }));

  const series = rowKeys
    .map((rk) => {
      const bucket = rowMap.get(rk) || [];
      return { label: rk, value: computeMetricValue(bucket, metric), count: bucket.length };
    })
    .sort((a, b) => b.value - a.value);

  return {
    success: true,
    dataset,
    metric,
    metric_label: meta.label,
    unit: meta.unit,
    total_records: rows.length,
    summary_value: computeMetricValue(rows, metric),
    row_keys: rowKeys,
    col_keys: colKeys,
    cells,
    series
  };
}

export function getBiCanvasWorkspaceForContext(db, tenant, session, planeScope = 'TENANT') {
  const scope = String(planeScope || 'TENANT').toUpperCase() === 'CONTROL' ? 'CONTROL' : 'TENANT';
  const allowedDatasets = resolveAllowedBiDatasetsForSession(session, scope, db, tenant);
  const { labels: dynamicDatasetLabels } = resolveDynamicBiDatasetsForContext(db, tenant, session, scope);
  if (scope === 'CONTROL') {
    if (!isControlPlaneRole(session?.rol)) {
      return { success: false, allowed_datasets: [], dynamic_dataset_labels: {}, dashboards: [], error: 'Acceso restringido al Control Plane.' };
    }
    const dashboards = (db.controlPlane.internalBiDashboards || []).map((d) => ({
      ...d,
      widgets: (d.widgets || []).filter((w) => allowedDatasets.includes(w.dataset))
    }));
    return {
      success: true,
      allowed_datasets: allowedDatasets,
      dynamic_dataset_labels: dynamicDatasetLabels,
      dashboards
    };
  }
  return {
    success: true,
    allowed_datasets: allowedDatasets,
    dynamic_dataset_labels: dynamicDatasetLabels,
    dashboards: tenant.biCustomDashboards || []
  };
}

export function saveBiCustomDashboardRecord(db, tenant, session, payload) {
  const scope = String(payload?.plane_scope || 'TENANT').toUpperCase() === 'CONTROL' ? 'CONTROL' : 'TENANT';
  const allowedDatasets = resolveAllowedBiDatasetsForSession(session, scope, db, tenant);
  if (allowedDatasets.length === 0) {
    return { success: false, error: 'Tu rol no tiene datasets autorizados en este plano BI.' };
  }
  const nombre = String(payload?.nombre || '').trim();
  if (!nombre) return { success: false, error: 'El nombre del tablero BI es obligatorio.' };
  const widgets = (Array.isArray(payload?.widgets) ? payload.widgets : []).filter((w) =>
    allowedDatasets.includes(String(w.dataset || '').toUpperCase())
  );
  if (widgets.length === 0) {
    return { success: false, error: 'Agrega al menos un widget válido autorizado para tu rol.' };
  }

  const list = scope === 'CONTROL' ? db.controlPlane.internalBiDashboards : tenant.biCustomDashboards;
  const dashId =
    String(payload?.dashboard_id || '').trim() ||
    `BI-${scope === 'CONTROL' ? 'CP' : 'TNT'}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const nowIso = new Date().toISOString();
  const isPublished = payload?.published_to_control_center === true;
  const targetRoles = Array.isArray(payload?.target_roles) && payload.target_roles.length > 0
    ? payload.target_roles.map((r) => String(r || '').trim().toUpperCase()).filter(Boolean)
    : ['ALL'];

  const record = {
    dashboard_id: dashId,
    plane_scope: scope,
    tenant_id: scope === 'CONTROL' ? null : tenant.tenant_id,
    owner_email: session?.email || 'user@local',
    nombre,
    descripcion: String(payload?.descripcion || '').trim(),
    is_shared_org: payload?.is_shared_org !== false,
    published_to_control_center: isPublished,
    published_at: isPublished ? nowIso : null,
    published_by: isPublished ? (session?.email || 'user@local') : null,
    target_roles: targetRoles,
    template_category: String(payload?.template_category || 'PERSONALIZADO').toUpperCase(),
    standard_pack_code: payload?.standard_pack_code === 'ALL' ? 'ALL' : normalizeStandardPack(payload?.standard_pack_code),
    widgets,
    updated_at: nowIso
  };

  const idx = list.findIndex((d) => d.dashboard_id === dashId);
  if (idx >= 0) list[idx] = record;
  else list.unshift(record);

  return { success: true, dashboard: record };
}

export function deleteBiCustomDashboardRecord(db, tenant, session, dashboardId, planeScope = 'TENANT') {
  const scope = String(planeScope || 'TENANT').toUpperCase() === 'CONTROL' ? 'CONTROL' : 'TENANT';
  if (scope === 'CONTROL' && !isControlPlaneRole(session?.rol)) {
    return { success: false, error: 'Acceso restringido al Control Plane.' };
  }
  const id = String(dashboardId || '').trim();
  if (scope === 'CONTROL') {
    db.controlPlane.internalBiDashboards = (db.controlPlane.internalBiDashboards || []).filter(
      (d) => d.dashboard_id !== id
    );
  } else {
    tenant.biCustomDashboards = (tenant.biCustomDashboards || []).filter((d) => d.dashboard_id !== id);
  }
  return { success: true, id, message: `Tablero ${id} eliminado.` };
}

export function listBiReadOnlyTokensRecord(tenant) {
  const tokens = (tenant.biReadOnlyTokens || []).map(({ token_hash_sha256: _hidden, ...safe }) => safe);
  return { success: true, tokens };
}

export function createBiReadOnlyTokenRecord(tenant, session, payload) {
  const label = String(payload?.label || '').trim();
  if (!label) return { success: false, error: 'Indica una etiqueta para el token BI (ej. Power BI Planta GDL).' };

  const allowedSet = new Set(['AUDITS', 'CAPA', 'RUL_MTBF', 'RTLS']);
  const datasets = (Array.isArray(payload?.allowed_datasets) ? payload.allowed_datasets : ['AUDITS', 'CAPA', 'RUL_MTBF', 'RTLS'])
    .map((d) => String(d).toUpperCase())
    .filter((d) => allowedSet.has(d));

  const rawSecret = `esd_bi_${crypto.randomBytes(20).toString('hex')}`;
  const hash = crypto.createHash('sha256').update(rawSecret).digest('hex');
  const prefix = `${rawSecret.slice(0, 12)}…${rawSecret.slice(-4)}`;
  const days = Math.max(1, Math.min(365, Number(payload?.expires_in_days || 90)));
  const nowIso = new Date().toISOString();
  const expiresIso = new Date(Date.now() + days * 86400000).toISOString();

  const internalRecord = {
    token_id: `BITOK-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    tenant_id: tenant.tenant_id,
    label,
    token_prefix: prefix,
    token_hash_sha256: hash,
    allowed_datasets: datasets.length > 0 ? datasets : ['AUDITS', 'CAPA'],
    expires_at_utc: expiresIso,
    revoked_at_utc: null,
    created_by: session?.email || 'client-admin@local',
    created_at: nowIso
  };

  tenant.biReadOnlyTokens = [internalRecord, ...(tenant.biReadOnlyTokens || [])];
  const { token_hash_sha256: _hidden, ...safeToken } = internalRecord;
  return {
    success: true,
    token: safeToken,
    raw_bearer_token: rawSecret,
    endpoint_url_template: '/v1/bi/export?dataset=AUDITS&standard_pack=ANSI_ESD_S2020'
  };
}

export function revokeBiReadOnlyTokenRecord(tenant, tokenId) {
  const id = String(tokenId || '').trim();
  const found = (tenant.biReadOnlyTokens || []).find((t) => t.token_id === id);
  if (!found) return { success: false, error: `Token BI '${id}' no encontrado.` };
  found.revoked_at_utc = new Date().toISOString();
  return { success: true, id, message: `Token BI '${found.label}' revocado.` };
}

export function authenticateBiReadOnlyToken(db, rawBearerToken, requestedDataset = 'AUDITS') {
  const clean = String(rawBearerToken || '').trim();
  if (!clean) return { ok: false, code: 'MISSING_BI_TOKEN', error: 'Authorization Bearer token requerido.' };
  const hash = crypto.createHash('sha256').update(clean).digest('hex');
  const dataset = String(requestedDataset || 'AUDITS').toUpperCase();

  for (const tenant of Object.values(db.tenants || {})) {
    const match = (tenant.biReadOnlyTokens || []).find((t) => t.token_hash_sha256 === hash);
    if (!match) continue;
    if (match.revoked_at_utc) {
      return { ok: false, code: 'BI_TOKEN_REVOKED', error: 'Este BI Read-Only Token fue revocado.' };
    }
    if (match.expires_at_utc && new Date(match.expires_at_utc).getTime() < Date.now()) {
      return { ok: false, code: 'BI_TOKEN_EXPIRED', error: 'Este BI Read-Only Token ha expirado.' };
    }
    if (!match.allowed_datasets.includes(dataset)) {
      return {
        ok: false,
        code: 'BI_DATASET_FORBIDDEN',
        error: `El token '${match.label}' no tiene permiso sobre el dataset '${dataset}'.`
      };
    }
    return { ok: true, tenant, token: match, dataset };
  }
  return { ok: false, code: 'INVALID_BI_TOKEN', error: 'BI Read-Only Token inválido.' };
}

export function exportBiDatasetWithToken(db, tenant, dataset, standardPackFilter = 'ALL') {
  let rows = buildFlatRecordsForDataset(db, tenant, dataset);
  const pack = String(standardPackFilter || 'ALL').toUpperCase();
  if (pack !== 'ALL') {
    rows = rows.filter((r) => normalizeStandardPack(r.standard_pack) === pack);
  }
  return {
    success: true,
    tenant_id: tenant.tenant_id,
    dataset,
    standard_pack_filter: pack,
    read_only_mode: true,
    total_rows: rows.length,
    exported_at_utc: new Date().toISOString(),
    rows
  };
}
