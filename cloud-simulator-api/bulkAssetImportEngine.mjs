import crypto from 'node:crypto';
import {
  generateNextScopedAssetIdForTenant,
  recomputeAllMaterializedPaths,
} from './ola5Sprint2Engine.mjs';
import { syncUnifiedTopologyForTenant } from './olaC4Engine.mjs';
import { appendEntityRevision } from './revisionLedgerEngine.mjs';
import { computeNextScheduledAudit } from './scheduleHelpers.mjs';
import { HttpAuthError } from './securityIsolationEngine.mjs';

const ADMIN_AUTO_CREATE_ROLES = new Set(['SAAS_OWNER', 'CLIENT_ADMIN', 'ADMIN', 'ADMIN_PLANTA']);

const DEFAULT_LEVELS = [
  { depth: 1, code: 'PLANTA', label: 'Planta / Sede', anchor_assets: false },
  { depth: 2, code: 'NAVE', label: 'Nave / Edificio', anchor_assets: false },
  { depth: 3, code: 'CUADRANTE', label: 'Línea / Proyecto', anchor_assets: true },
  { depth: 4, code: 'CELDA', label: 'Celda / Zona EPA', anchor_assets: true },
  { depth: 5, code: 'ESTACION', label: 'Estación / Equipo', anchor_assets: true },
];

const CATEGORY_ALIASES = {
  PULSERA: 'PULSERA',
  WRIST_STRAP: 'PULSERA',
  MUNUQUERA: 'PULSERA',
  TAPETE: 'TAPETE',
  TAPETE_DISIPATIVO: 'TAPETE',
  MAT: 'TAPETE',
  IONIZADOR: 'IONIZADOR',
  IONIZER: 'IONIZADOR',
  CARRITO: 'CARRITO',
  CART: 'CARRITO',
  CAUTIN: 'CAUTIN',
  SOLDERING: 'CAUTIN',
  MESA_EPA: 'MESA_EPA',
  ESTACION: 'MESA_EPA',
  ESTACION_TRABAJO: 'MESA_EPA',
  WORKSTATION: 'MESA_EPA',
  PISO_CONDUCTIVO: 'PISO_CONDUCTIVO',
  PISO: 'PISO_CONDUCTIVO',
  RACK: 'PISO_CONDUCTIVO',
  LUPA: 'LUPA',
  STENCIL: 'STENCIL',
  OTRO: 'OTRO',
};

function normText(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function toSafeCode(raw, fallbackPrefix) {
  const cleaned = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 14);
  return cleaned || `${fallbackPrefix}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

export function canRoleAutoCreateLocations(session) {
  const rol = String(session?.rol || '').trim().toUpperCase();
  return ADMIN_AUTO_CREATE_ROLES.has(rol);
}

function getActiveTopologyLevels(tenant) {
  const levels = tenant?.topologySchema?.levels;
  if (Array.isArray(levels) && levels.length >= 2) {
    return [...levels].sort((a, b) => a.depth - b.depth);
  }
  return DEFAULT_LEVELS;
}

function normalizeCategory(rawCategory, descripcion) {
  const key = normText(rawCategory).replace(/[^a-z0-9]+/g, '_').toUpperCase();
  if (key && CATEGORY_ALIASES[key]) return CATEGORY_ALIASES[key];
  const d = normText(descripcion);
  if (d.includes('ioniz')) return 'IONIZADOR';
  if (d.includes('tapete') || d.includes('mat')) return 'TAPETE';
  if (d.includes('pulsera') || d.includes('munequera')) return 'PULSERA';
  if (d.includes('cautin') || d.includes('soldad')) return 'CAUTIN';
  if (d.includes('rack') || d.includes('piso')) return 'PISO_CONDUCTIVO';
  if (d.includes('carro') || d.includes('carrito')) return 'CARRITO';
  if (d.includes('mesa') || d.includes('banco') || d.includes('estacion')) return 'MESA_EPA';
  return 'MESA_EPA';
}

function normalizeEstado(raw) {
  const v = normText(raw).toUpperCase();
  if (v === 'BAJA' || v === 'INACTIVO') return 'BAJA';
  if (v === 'MANTENIMIENTO' || v === 'MAINT') return 'MANTENIMIENTO';
  return 'ACTIVO';
}

function expandSubtreeIds(orgNodes, seedIds) {
  const set = new Set((seedIds || []).filter(Boolean));
  const queue = Array.from(set);
  const childrenMap = new Map();
  for (const n of orgNodes || []) {
    if (!n?.parent_node_id) continue;
    const list = childrenMap.get(n.parent_node_id) || [];
    list.push(n.node_id);
    childrenMap.set(n.parent_node_id, list);
  }
  while (queue.length > 0) {
    const id = queue.shift();
    for (const cid of childrenMap.get(id) || []) {
      if (!set.has(cid)) {
        set.add(cid);
        queue.push(cid);
      }
    }
  }
  return set;
}

function matchActivePlansForLocation(tenant, plantId, orgNodeId) {
  const schedules = (tenant?.groupAuditSchedules || []).filter((s) => s.activo !== false);
  const orgNodes = tenant?.orgHierarchyNodes || [];
  const formById = new Map((tenant?.formularios || []).map((f) => [f.id_formulario, f]));
  const matched = [];

  for (const sch of schedules) {
    if (sch.plant_id && plantId && sch.plant_id !== plantId) continue;
    if (sch.all_plant === true || !Array.isArray(sch.assigned_zone_ids) || sch.assigned_zone_ids.length === 0) {
      matched.push({
        schedule_id: sch.schedule_id,
        nombre: sch.nombre,
        plan_type: sch.plan_type === 'AUDITORIA' ? 'AUDITORIA' : 'VERIFICACION',
        checklist_id: sch.checklist_id || '',
        checklist_name: formById.get(sch.checklist_id)?.nombre_formulario || sch.checklist_id || '',
        match_reason: 'Cobertura de planta completa',
      });
      continue;
    }
    if (orgNodeId) {
      const expanded = expandSubtreeIds(orgNodes, sch.assigned_zone_ids);
      if (expanded.has(orgNodeId)) {
        matched.push({
          schedule_id: sch.schedule_id,
          nombre: sch.nombre,
          plan_type: sch.plan_type === 'AUDITORIA' ? 'AUDITORIA' : 'VERIFICACION',
          checklist_id: sch.checklist_id || '',
          checklist_name: formById.get(sch.checklist_id)?.nombre_formulario || sch.checklist_id || '',
          match_reason: 'Cobertura por zona / subárbol jerárquico',
        });
      }
    }
  }
  return matched;
}

function resolveProtocol(tenant, rawProto) {
  const val = String(rawProto || '').trim();
  if (!val) return null;
  const nVal = normText(val);
  return (
    (tenant?.formularios || []).find(
      (f) => normText(f.id_formulario) === nVal || normText(f.nombre_formulario) === nVal
    ) || null
  );
}

function findNodeMatch(nodes, depth, parentNodeId, value) {
  const nv = normText(value);
  return (
    nodes.find((n) => {
      if (n.activo === false) return false;
      if (Number(n.level_depth) !== depth) return false;
      if (depth > 1 && parentNodeId && n.parent_node_id !== parentNodeId) return false;
      return (
        normText(n.codigo_unico) === nv ||
        normText(n.node_id) === nv ||
        normText(n.nombre) === nv ||
        normText(n.path_materialized) === nv
      );
    }) || null
  );
}

function resolveLocationForRow(tenant, levels, row, allowAutoCreate) {
  const nodes = tenant?.orgHierarchyNodes || [];
  const plants = tenant?.plantas || [];
  const errors = [];
  const warnings = [];
  const missingNodes = [];

  // Opción A: Ruta materializada directa
  if (row.org_node_path && (!row.level_values || Object.keys(row.level_values).length === 0)) {
    const byPath = nodes.find((n) => normText(n.path_materialized) === normText(row.org_node_path));
    if (byPath) {
      const spec = levels.find((l) => l.depth === byPath.level_depth);
      if (spec && spec.anchor_assets === false) {
        errors.push(
          `El nivel ${byPath.level_depth} (${spec.label}) es solo organizativo y no permite alojar activos.`
        );
      }
      const plantObj =
        plants.find((p) => p.id_planta === byPath.id_planta_ref) || plants[0] || null;
      return {
        node: byPath,
        plantId: plantObj?.id_planta || byPath.id_planta_ref || '',
        plantName: plantObj?.nombre_planta || '',
        path: byPath.path_materialized,
        missingNodes,
        warnings,
        errors,
      };
    }
    errors.push(`Ruta de ubicación "${row.org_node_path}" no existe en el árbol organizacional.`);
    return { node: null, plantId: '', plantName: '', path: row.org_node_path, missingNodes, warnings, errors };
  }

  // Opción B: Resolución jerárquica top-down Nivel 1..Nivel N
  const lv = row.level_values || {};
  const entries = levels
    .map((spec) => ({ spec, value: String(lv[String(spec.depth)] || '').trim() }))
    .filter((e) => e.value.length > 0);

  if (entries.length === 0) {
    errors.push(`Debes indicar al menos el Nivel 1 (${levels[0]?.label || 'Planta'}) y una ubicación válida.`);
    return { node: null, plantId: '', plantName: '', path: '', missingNodes, warnings, errors };
  }

  let currentNode = null;
  let resolvedPlant = null;
  let lastParentLabel = 'Raíz';
  const pathSegments = [];

  for (const { spec, value } of entries) {
    // Nivel 1 también puede coincidir con Cat_Plantas
    let found = findNodeMatch(nodes, spec.depth, currentNode?.node_id || null, value);
    if (!found && spec.depth === 1) {
      const plantMatch = plants.find(
        (p) => normText(p.id_planta) === normText(value) || normText(p.nombre_planta) === normText(value)
      );
      if (plantMatch) {
        resolvedPlant = plantMatch;
        found =
          nodes.find((n) => n.level_depth === 1 && n.id_planta_ref === plantMatch.id_planta) || null;
      }
    }

    if (found) {
      currentNode = found;
      if (!resolvedPlant && found.id_planta_ref) {
        resolvedPlant = plants.find((p) => p.id_planta === found.id_planta_ref) || null;
      }
      lastParentLabel = found.nombre;
      pathSegments.push(found.codigo_unico || found.nombre);
    } else if (allowAutoCreate) {
      missingNodes.push({
        depth: spec.depth,
        label: spec.label,
        value,
        parent_label: lastParentLabel,
      });
      warnings.push(
        `Creará automáticamente Nivel ${spec.depth} "${value}" (${spec.label}) dentro de "${lastParentLabel}".`
      );
      lastParentLabel = value;
      pathSegments.push(toSafeCode(value, `N${spec.depth}`));
      currentNode = null; // Los descendientes siguientes también se crearán
    } else {
      errors.push(
        `Ubicación inválida: Nivel ${spec.depth} "${value}" (${spec.label}) no existe dentro de "${lastParentLabel}".`
      );
      return {
        node: null,
        plantId: resolvedPlant?.id_planta || '',
        plantName: resolvedPlant?.nombre_planta || '',
        path: `/${pathSegments.join('/')}`,
        missingNodes,
        warnings,
        errors,
      };
    }
  }

  const deepestSpec = entries[entries.length - 1].spec;
  const anyAnchorConfigured = levels.some((l) => l.anchor_assets);
  if (anyAnchorConfigured && !deepestSpec.anchor_assets) {
    const allowedAnchorLabels = levels
      .filter((l) => l.anchor_assets)
      .map((l) => `N${l.depth} (${l.label})`)
      .join(', ');
    errors.push(
      `El Nivel ${deepestSpec.depth} (${deepestSpec.label}) no permite alojar activos. Usa uno de: ${allowedAnchorLabels}.`
    );
  }

  const fallbackPlant = resolvedPlant || plants[0] || null;
  return {
    node: currentNode,
    plantId: fallbackPlant?.id_planta || '',
    plantName: fallbackPlant?.nombre_planta || '',
    path: currentNode?.path_materialized || `/${pathSegments.join('/')}`,
    missingNodes,
    warnings,
    errors,
  };
}

function simulateScopedFolio(tenant, scopeKey, simCounters, usedIds) {
  const scopes = tenant?.assetSequenceScopes || [];
  const scope =
    scopes.find((s) => s.scope_key === scopeKey) ||
    scopes.find((s) => s.org_node_id === scopeKey) ||
    scopes.find((s) => s.id_planta === scopeKey) ||
    scopes[0] || {
      scope_key: scopeKey || 'DEFAULT',
      id_mode: 'SEQUENTIAL',
      prefix: 'ESD-',
      padding_digits: 4,
      ultimo_consecutivo: tenant?.assetSequenceLast || 0,
    };

  const prefix = scope.prefix.endsWith('-') ? scope.prefix : `${scope.prefix}-`;
  const pad = Math.max(3, Math.min(8, Number(scope.padding_digits || 4)));
  const sKey = scope.scope_key || prefix;

  if (!simCounters.has(sKey)) {
    const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(`^${escaped}(\\d+)$`);
    let maxNum = Math.max(0, Number(scope.ultimo_consecutivo || 0));
    for (const id of usedIds) {
      const m = id.match(rx);
      if (m) {
        const parsed = parseInt(m[1], 10);
        if (parsed > maxNum) maxNum = parsed;
      }
    }
    simCounters.set(sKey, maxNum);
  }

  let nextNum = simCounters.get(sKey) + 1;
  let candidate = `${prefix}${String(nextNum).padStart(pad, '0')}`;
  while (usedIds.has(candidate)) {
    nextNum += 1;
    candidate = `${prefix}${String(nextNum).padStart(pad, '0')}`;
  }
  simCounters.set(sKey, nextNum);
  usedIds.add(candidate);
  return candidate;
}

function computeAssetDiffs(existing, nextData) {
  const diffs = [];
  const cmp = (field, label, beforeVal, afterVal) => {
    const b = String(beforeVal ?? '').trim();
    const a = String(afterVal ?? '').trim();
    if (b !== a) {
      diffs.push({ field, label, before: b || '—', after: a || '—' });
    }
  };
  cmp('descripcion', 'Descripción', existing.descripcion, nextData.descripcion);
  cmp('tipo_activo', 'Categoría ESD', existing.tipo_activo, nextData.tipo_activo);
  cmp('org_node_path', 'Ubicación', existing.org_node_path || existing.nombre_area, nextData.org_node_path);
  cmp('id_formulario_default', 'Protocolo', existing.id_formulario_default, nextData.id_formulario_default);
  cmp('frecuencia_dias', 'Frecuencia', `${existing.frecuencia_dias || 7} días`, `${nextData.frecuencia_dias} días`);
  cmp('estado', 'Estado', existing.estado || 'ACTIVO', nextData.estado);
  return diffs;
}

/**
 * Vista Previa (Dry-Run) de Carga Masiva de Activos:
 * - Valida campos obligatorios, duplicados intra-archivo, topología dinámica 2..10 niveles y anchor_assets.
 * - Simula folios automáticos por alcance sin mutar contadores reales.
 * - Vincula planes activos y hereda Checklist por defecto si aplica.
 * - Prevalida cuota de activos del plan.
 */
export function previewBulkAssetsImportRecord(db, tenant, session, rows = [], options = {}) {
  const canAutoCreate = canRoleAutoCreateLocations(session);
  const allowAutoCreate = Boolean(options?.auto_create_missing_locations) && canAutoCreate;
  const autoAssignPlanChecklist = options?.auto_assign_plan_checklist !== false;

  const levels = getActiveTopologyLevels(tenant);
  const existingAssets = tenant?.activos || [];
  const existingById = new Map(
    existingAssets.map((a) => [String(a.id_activo || '').trim().toUpperCase(), a])
  );
  const usedIds = new Set(existingById.keys());
  const simCounters = new Map();
  const seenFileIds = new Map();

  const previewRows = [];
  let createCount = 0;
  let updateCount = 0;
  let unchangedCount = 0;
  let errorCount = 0;
  let plansLinkedCount = 0;
  let netNewActiveCount = 0;
  const uniqueMissingKeys = new Set();

  for (let i = 0; i < (rows || []).length; i++) {
    const raw = rows[i] || {};
    const rowNumber = Number(raw.row_number || i + 2);
    const errors = [];
    const warnings = [];

    const inputId = String(raw.id_activo || '').trim().toUpperCase();
    const descripcion = String(raw.descripcion || '').trim();
    if (!descripcion) {
      errors.push('Falta la "Descripción" del activo.');
    }

    if (inputId) {
      if (seenFileIds.has(inputId)) {
        errors.push(
          `ID Activo duplicado dentro del archivo ("${inputId}" ya aparece en la fila ${seenFileIds.get(inputId)}).`
        );
      } else {
        seenFileIds.set(inputId, rowNumber);
      }
    }

    if (options?.auto_create_missing_locations && !canAutoCreate) {
      warnings.push('Solo el Administrador puede crear ubicaciones faltantes; se aplicó validación estricta.');
    }

    const loc = resolveLocationForRow(tenant, levels, raw, allowAutoCreate);
    errors.push(...loc.errors);
    warnings.push(...loc.warnings);
    for (const mn of loc.missingNodes) {
      uniqueMissingKeys.add(`${mn.depth}:${normText(mn.parent_label)}:${normText(mn.value)}`);
    }

    const matchedPlans =
      errors.length === 0 ? matchActivePlansForLocation(tenant, loc.plantId, loc.node?.node_id || null) : [];

    // Protocolo / Checklist (con herencia automática del plan activo si viene vacío)
    let resolvedForm = resolveProtocol(tenant, raw.protocolo || raw.id_formulario_default);
    let checklistAutoAssigned = false;
    if ((raw.protocolo || raw.id_formulario_default) && !resolvedForm) {
      errors.push(`Protocolo / Checklist "${raw.protocolo || raw.id_formulario_default}" no existe en el catálogo.`);
    } else if (!resolvedForm && autoAssignPlanChecklist && matchedPlans.length > 0 && matchedPlans[0].checklist_id) {
      resolvedForm = resolveProtocol(tenant, matchedPlans[0].checklist_id);
      if (resolvedForm) {
        checklistAutoAssigned = true;
        warnings.push(
          `Checklist "${resolvedForm.nombre_formulario}" asignado automáticamente por el plan activo "${matchedPlans[0].nombre}".`
        );
      }
    }

    const tipoActivo = normalizeCategory(raw.tipo_activo, descripcion);
    const estado = normalizeEstado(raw.estado);
    const freqNum = Number(raw.frecuencia_dias);
    const frecuenciaDias =
      Number.isFinite(freqNum) && freqNum > 0
        ? Math.round(freqNum)
        : Number(resolvedForm?.frecuencia_dias || 7) || 7;

    const existing = inputId ? existingById.get(inputId) || null : null;
    const areaId = loc.node ? `AREA-${loc.node.node_id}` : existing?.id_area || tenant?.areas?.[0]?.id_area || 'AREA-GENERAL';
    const areaName = loc.node?.nombre || loc.missingNodes[loc.missingNodes.length - 1]?.value || existing?.nombre_area || 'Área EPA';

    let action = 'CREATE';
    let resolvedId = inputId;
    let autoGenerated = false;
    let diffs = [];

    if (errors.length > 0) {
      action = 'ERROR';
      resolvedId = inputId || '—';
      errorCount++;
    } else if (existing) {
      const nextPayload = {
        descripcion,
        tipo_activo: tipoActivo,
        org_node_path: loc.path,
        id_formulario_default: resolvedForm?.id_formulario || existing.id_formulario_default || '',
        frecuencia_dias: frecuenciaDias,
        estado,
      };
      diffs = computeAssetDiffs(existing, nextPayload);
      if (diffs.length === 0) {
        action = 'UNCHANGED';
        unchangedCount++;
      } else {
        action = 'UPDATE';
        updateCount++;
        if (existing.estado === 'BAJA' && estado !== 'BAJA') {
          netNewActiveCount++;
        }
      }
    } else {
      action = 'CREATE';
      if (!resolvedId) {
        const scopeKey = loc.node?.node_id || loc.plantId || 'DEFAULT';
        resolvedId = simulateScopedFolio(tenant, scopeKey, simCounters, usedIds);
        autoGenerated = true;
      } else {
        usedIds.add(resolvedId);
      }
      createCount++;
      if (estado !== 'BAJA') netNewActiveCount++;
    }

    if (action !== 'ERROR' && matchedPlans.length > 0) {
      plansLinkedCount++;
    }

    previewRows.push({
      row_number: rowNumber,
      action,
      input_id_activo: inputId,
      resolved_id_activo: resolvedId,
      auto_generated_id: autoGenerated,
      descripcion,
      tipo_activo: tipoActivo,
      estado,
      frecuencia_dias: frecuenciaDias,
      id_planta: loc.plantId,
      planta_nombre: loc.plantName,
      id_area: areaId,
      area_nombre: areaName,
      org_node_id: loc.node?.node_id || null,
      org_node_path: loc.path,
      missing_location_nodes: loc.missingNodes,
      id_formulario_default:
        resolvedForm?.id_formulario || (existing ? existing.id_formulario_default || '' : ''),
      protocolo_nombre:
        resolvedForm?.nombre_formulario ||
        (existing?.id_formulario_default
          ? resolveProtocol(tenant, existing.id_formulario_default)?.nombre_formulario || existing.id_formulario_default
          : 'Sin protocolo'),
      checklist_auto_assigned: checklistAutoAssigned,
      matched_plans: matchedPlans,
      diffs,
      warnings,
      errors,
      raw_row: raw,
    });
  }

  const maxAssets = Number(tenant?.entitlements?.max_assets);
  const hasLimit = Number.isFinite(maxAssets) && maxAssets > 0;
  const currentActive = existingAssets.filter((a) => a.estado !== 'BAJA').length;
  const projectedActive = currentActive + netNewActiveCount;
  const quotaExceeded = hasLimit && projectedActive > maxAssets;

  return {
    success: true,
    can_auto_create_locations: canAutoCreate,
    quota: {
      current_active: currentActive,
      max_assets: hasLimit ? maxAssets : null,
      projected_active: projectedActive,
      exceeded: quotaExceeded,
    },
    summary: {
      total_rows: previewRows.length,
      create_count: createCount,
      update_count: updateCount,
      unchanged_count: unchangedCount,
      error_count: errorCount,
      plans_linked_count: plansLinkedCount,
      missing_locations_to_create: uniqueMissingKeys.size,
    },
    rows: previewRows,
    ...(quotaExceeded
      ? {
          error: `Cuota de plan excedida: el lote llevaría a ${projectedActive} activos activos (máximo permitido: ${maxAssets}).`,
        }
      : {}),
  };
}

function ensureMissingNodesForRow(tenant, levels, rawRow) {
  const nodes = tenant.orgHierarchyNodes || [];
  const plants = tenant.plantas || [];
  const lv = rawRow.level_values || {};
  const entries = levels
    .map((spec) => ({ spec, value: String(lv[String(spec.depth)] || '').trim() }))
    .filter((e) => e.value.length > 0);

  let currentNode = null;
  let plantIdRef = plants[0]?.id_planta || 'PLT-AZT-01';
  let createdCount = 0;

  for (const { spec, value } of entries) {
    let found = findNodeMatch(nodes, spec.depth, currentNode?.node_id || null, value);
    if (!found && spec.depth === 1) {
      const plantMatch = plants.find(
        (p) => normText(p.id_planta) === normText(value) || normText(p.nombre_planta) === normText(value)
      );
      if (plantMatch) {
        plantIdRef = plantMatch.id_planta;
        found = nodes.find((n) => n.level_depth === 1 && n.id_planta_ref === plantMatch.id_planta) || null;
      }
    }

    if (found) {
      currentNode = found;
      if (found.id_planta_ref) plantIdRef = found.id_planta_ref;
      continue;
    }

    const nodeId = `ORG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const codigo = toSafeCode(value, `N${spec.depth}`);
    const newNode = {
      node_id: nodeId,
      tenant_id: tenant.tenant_id,
      parent_node_id: currentNode?.node_id || null,
      id_planta_ref: plantIdRef,
      level_depth: spec.depth,
      level_type_label: spec.label,
      nombre: value,
      codigo_unico: codigo,
      path_materialized: '',
      standard_pack_code: 'ANSI_ESD_S2020',
      activo: true,
      created_at: new Date().toISOString(),
    };
    nodes.push(newNode);
    currentNode = newNode;
    createdCount++;
  }

  if (createdCount > 0) {
    tenant.orgHierarchyNodes = nodes;
    recomputeAllMaterializedPaths(nodes);
  }
  return { node: currentNode, plantIdRef, createdCount };
}

/**
 * Commit Atómico de Carga Masiva de Activos:
 * - Aplica únicamente filas válidas (omite errores y los retorna para descarga Excel).
 * - Enforce atómico de cuota de activos antes de escribir.
 * - Crea ubicaciones faltantes si el Administrador activó la opción.
 * - Registra cada alta/actualización en `UniversalRevisionLedger` (Rev A / Rev B) y `recordAuditEvent`.
 */
export function commitBulkAssetsImportRecord(db, tenant, session, rows = [], options = {}, recordAuditEventFn) {
  const preview = previewBulkAssetsImportRecord(db, tenant, session, rows, options);
  if (preview.quota.exceeded) {
    throw new HttpAuthError(
      403,
      'PLAN_QUOTA_EXCEEDED',
      preview.error || `Cuota de plan excedida: máximo ${preview.quota.max_assets} activos permitidos.`
    );
  }

  const batchId = `IMP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto
    .randomBytes(2)
    .toString('hex')
    .toUpperCase()}`;
  const levels = getActiveTopologyLevels(tenant);
  const allowAutoCreate = Boolean(options?.auto_create_missing_locations) && canRoleAutoCreateLocations(session);

  if (!Array.isArray(tenant.activos)) tenant.activos = [];
  const createdAssets = [];
  const updatedAssets = [];
  const errorRows = [];
  let unchangedCount = 0;
  let createdNodesCount = 0;
  let plansLinkedCount = 0;

  for (const pRow of preview.rows) {
    if (pRow.action === 'ERROR') {
      errorRows.push(pRow);
      continue;
    }
    if (pRow.action === 'UNCHANGED') {
      unchangedCount++;
      continue;
    }

    let orgNodeId = pRow.org_node_id;
    let orgNodePath = pRow.org_node_path;
    let plantId = pRow.id_planta;
    let areaId = pRow.id_area;
    let areaName = pRow.area_nombre;

    if (allowAutoCreate && Array.isArray(pRow.missing_location_nodes) && pRow.missing_location_nodes.length > 0) {
      const createdLoc = ensureMissingNodesForRow(tenant, levels, pRow.raw_row);
      createdNodesCount += createdLoc.createdCount;
      if (createdLoc.node) {
        orgNodeId = createdLoc.node.node_id;
        orgNodePath = createdLoc.node.path_materialized;
        plantId = createdLoc.plantIdRef || plantId;
        areaId = `AREA-${createdLoc.node.node_id}`;
        areaName = createdLoc.node.nombre;
      }
    }

    const raw = pRow.raw_row || {};
    let finalId = pRow.input_id_activo;
    if (pRow.action === 'CREATE' && !finalId) {
      const scopeKey = orgNodeId || plantId || 'DEFAULT';
      const gen = generateNextScopedAssetIdForTenant(tenant, scopeKey, true);
      finalId = gen?.success && gen.next_id ? gen.next_id : pRow.resolved_id_activo;
    }

    const idx = tenant.activos.findIndex(
      (a) => String(a.id_activo || '').trim().toUpperCase() === String(finalId).toUpperCase()
    );
    const existing = idx >= 0 ? tenant.activos[idx] : null;
    const coordX = raw.coord_x !== undefined && raw.coord_x !== '' ? Number(raw.coord_x) : existing?.coord_x ?? null;
    const coordY = raw.coord_y !== undefined && raw.coord_y !== '' ? Number(raw.coord_y) : existing?.coord_y ?? null;

    const matchedPlans = matchActivePlansForLocation(tenant, plantId, orgNodeId);
    if (matchedPlans.length > 0) plansLinkedCount++;

    const nextDue =
      existing?.proxima_auditoria ||
      (matchedPlans.length > 0
        ? computeNextScheduledAudit(
            new Date(),
            {
              frecuencia_tipo: 'PERSONALIZADA',
              frecuencia_intervalo: Math.max(1, pRow.frecuencia_dias || 7),
              modo_horario: 'FLEXIBLE',
            },
            tenant.turnos || []
          ).nextScheduledAtIso
        : undefined);

    const nextAsset = {
      ...(existing || {}),
      id_activo: finalId,
      id_planta: plantId || existing?.id_planta || tenant.plantas?.[0]?.id_planta || 'PLT-AZT-01',
      id_area: areaId,
      nombre_area: areaName,
      org_node_id: orgNodeId,
      org_node_path: orgNodePath,
      descripcion: pRow.descripcion,
      tipo_activo: pRow.tipo_activo,
      id_formulario_default: pRow.id_formulario_default || existing?.id_formulario_default || '',
      frecuencia_dias: pRow.frecuencia_dias,
      estado: pRow.estado,
      estado_kpi: existing?.estado_kpi || 'SIN_AUDITORIA',
      standard_pack_code: raw.standard_pack_code || existing?.standard_pack_code || 'ANSI_ESD_S2020',
      coord_x: Number.isFinite(coordX) ? coordX : null,
      coord_y: Number.isFinite(coordY) ? coordY : null,
      custom_attributes: {
        ...(existing?.custom_attributes || {}),
        ...(raw.custom_attributes || {}),
      },
      ...(nextDue ? { proxima_auditoria: nextDue } : {}),
    };

    if (idx >= 0) {
      tenant.activos[idx] = nextAsset;
      updatedAssets.push(nextAsset);
    } else {
      tenant.activos.push(nextAsset);
      createdAssets.push(nextAsset);
    }

    appendEntityRevision(db, {
      tenant_id: tenant.tenant_id,
      entity_type: 'ASSET',
      entity_id: finalId,
      entity_label: nextAsset.descripcion,
      snapshot_json: nextAsset,
      actor_email: session?.email || 'sistema@esd-control.local',
      actor_role: session?.rol || 'ADMIN',
      change_kind: idx >= 0 ? 'UPDATE' : 'CREATE',
      change_reason:
        idx >= 0
          ? `Actualización masiva Excel/CSV (Lote ${batchId})`
          : `Alta masiva Excel/CSV (Lote ${batchId})`,
      forceRecord: idx < 0,
    });
  }

  syncUnifiedTopologyForTenant(tenant);

  if (typeof recordAuditEventFn === 'function') {
    recordAuditEventFn(
      tenant,
      session,
      'ESTRUCTURA',
      'CARGA_MASIVA_ACTIVOS',
      `Lote ${batchId}: ${createdAssets.length} creados, ${updatedAssets.length} actualizados, ${errorRows.length} errores omitidos, ${createdNodesCount} ubicaciones creadas.`
    );
  }

  return {
    success: true,
    batch_id: batchId,
    created_count: createdAssets.length,
    updated_count: updatedAssets.length,
    unchanged_count: unchangedCount,
    skipped_error_count: errorRows.length,
    created_nodes_count: createdNodesCount,
    plans_linked_count: plansLinkedCount,
    created_assets: createdAssets,
    updated_assets: updatedAssets,
    committed_assets: [...createdAssets, ...updatedAssets],
    error_rows: errorRows,
  };
}
