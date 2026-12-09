import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  STANDARD_PACK_CATALOG,
  buildOrgHierarchyTree,
  computeBiPivotMatrix,
  generateScopedAssetId,
  normalizeStandardPackCode,
  resolveAllowedBiDatasetsForRole,
  validateShiftContactPayload,
} from '../src/domain/services/OrgBiOrchestrationService';

import {
  authenticateBiReadOnlyToken,
  createBiReadOnlyTokenRecord,
  deleteBiCustomDashboardRecord,
  deleteOrgHierarchyNodeRecord,
  ensureOla5Sprint2State,
  executeBiCanvasQueryForContext,
  exportBiDatasetWithToken,
  generateNextScopedAssetIdForTenant,
  listBiReadOnlyTokensRecord,
  revokeBiReadOnlyTokenRecord,
  saveAssetSequenceScopeRecord,
  saveBiCustomDashboardRecord,
  saveOrgHierarchyNodeRecord,
  saveOrgLevelLabelsRecord,
} from '../cloud-simulator-api/ola5Sprint2Engine.mjs';
import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';

describe('Unit 19 — Ola 5 Sprint 2: Jerarquía 5 Niveles, Secuencias por Sede, Turnos con Contacto, BI Canvas 360° y Pack Multi-Estándar', () => {
  describe('1. Jerarquía Organizacional Dinámica (hasta 5 niveles)', () => {
    it('permite personalizar nombres de los 5 niveles, crear nodos hasta nivel 5 y proteger integridad referencial', () => {
      const db = createInitialDatabase();
      ensureOla5Sprint2State(db);
      const tenant = db.tenants['TNT-ELECTRO-01'];

      const lblRes = saveOrgLevelLabelsRecord(tenant, {
        level_1: 'Factoría',
        level_2: 'Proyecto',
        level_3: 'Cuadrante',
        level_4: 'Celda',
        level_5: 'Equipo',
      });
      assert.equal(lblRes.success, true);
      assert.equal(tenant.orgLevelLabels.level_1, 'Factoría');
      assert.equal(tenant.orgLevelLabels.level_5, 'Equipo');

      const l4 = saveOrgHierarchyNodeRecord(tenant, {
        parent_node_id: 'NOD-AREA-SMT-01',
        nombre: 'Celda Reflow A',
        codigo_unico: 'CEL-RF-A',
        color_etiqueta: '#7c3aed',
        standard_pack_code: 'ANSI_ESD_S2020',
      });
      assert.equal(l4.success, true);
      assert.equal(l4.node.level_depth, 4);
      assert.ok(l4.node.path_materialized.endsWith('/CEL-RF-A'));

      const l5 = saveOrgHierarchyNodeRecord(tenant, {
        parent_node_id: l4.node.node_id,
        nombre: 'Estación Soldadura 09',
        codigo_unico: 'EQ-09',
        color_etiqueta: '#0f766e',
        standard_pack_code: 'LPA_LAYERED_AUDIT',
      });
      assert.equal(l5.success, true);
      assert.equal(l5.node.level_depth, 5);
      assert.equal(l5.node.standard_pack_code, 'LPA_LAYERED_AUDIT');

      // Bloquea código duplicado en la misma sede
      const dup = saveOrgHierarchyNodeRecord(tenant, {
        parent_node_id: l4.node.node_id,
        nombre: 'Duplicado',
        codigo_unico: 'EQ-09',
      });
      assert.equal(dup.success, false);

      // Bloquea eliminar padre con hijos
      const blockedDel = deleteOrgHierarchyNodeRecord(tenant, l4.node.node_id);
      assert.equal(blockedDel.success, false);

      // Construye árbol recursivo limpio
      const tree = buildOrgHierarchyTree(tenant.orgHierarchyNodes);
      assert.ok(tree.length >= 2);
      assert.ok(tree[0].children.length >= 1);

      // Eliminar hoja sí funciona
      const delLeaf = deleteOrgHierarchyNodeRecord(tenant, l5.node.node_id);
      assert.equal(delLeaf.success, true);
    });
  });

  describe('2. Secuencias Independientes por Sede (SEQUENTIAL vs ALPHANUM_RANDOM) y Turnos con Contacto', () => {
    it('genera contadores independientes por sede (GDL-ESD- vs MTY-ESD-) y folios alfanuméricos no secuenciales sin colisión', () => {
      const gdlSeq = generateScopedAssetId(
        { id_mode: 'SEQUENTIAL', prefix: 'GDL-ESD-', padding_digits: 4, ultimo_consecutivo: 2, random_length: 4 },
        ['GDL-ESD-0001', 'GDL-ESD-0002', 'GDL-ESD-0003']
      );
      assert.equal(gdlSeq.nextId, 'GDL-ESD-0004');
      assert.equal(gdlSeq.nextCounter, 4);

      const mtySeq = generateScopedAssetId(
        { id_mode: 'SEQUENTIAL', prefix: 'MTY-ESD-', padding_digits: 4, ultimo_consecutivo: 0, random_length: 4 },
        ['GDL-ESD-0001', 'GDL-ESD-0002']
      );
      assert.equal(mtySeq.nextId, 'MTY-ESD-0001');

      const rand1 = generateScopedAssetId(
        { id_mode: 'ALPHANUM_RANDOM', prefix: 'GDL-', padding_digits: 4, ultimo_consecutivo: 0, random_length: 4 },
        [],
        'seed-a'
      );
      assert.match(rand1.nextId, /^GDL-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);

      // Motor API: guardar regla ALPHANUM_RANDOM y generar IDs
      const db = createInitialDatabase();
      ensureOla5Sprint2State(db);
      const tenant = db.tenants['TNT-ELECTRO-01'];
      const saveRule = saveAssetSequenceScopeRecord(tenant, {
        scope_key: 'PLT-MYA-02',
        id_mode: 'ALPHANUM_RANDOM',
        prefix: 'MID-',
        random_length: 4,
        standard_pack_code: 'ANSI_ESD_S2020',
      });
      assert.equal(saveRule.success, true);
      const nextRandom = generateNextScopedAssetIdForTenant(tenant, 'PLT-MYA-02', true);
      assert.equal(nextRandom.success, true);
      assert.match(nextRandom.next_id, /^MID-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
    });

    it('valida contactos enriquecidos del responsable de turno (correo, WhatsApp/celular y extensión)', () => {
      const ok = validateShiftContactPayload({
        responsable_email: 'laura.torres@electrotech-ems.com',
        responsable_telefono: '+52 33 1450 2200',
        responsable_extension: '4101',
      });
      assert.equal(ok.valid, true);

      const bad = validateShiftContactPayload({
        responsable_email: 'correo-invalido',
        responsable_telefono: '123',
        responsable_extension: 'EXT-12345678901',
      });
      assert.equal(bad.valid, false);
      assert.equal(bad.errors.length, 3);
    });
  });

  describe('3. Self-Service BI Canvas 360° (Mapas de Calor + RBAC por Plano) y BI Read-Only Token', () => {
    it('aplica RBAC estricto de datasets por rol y calcula Mapas de Calor matriciales y tableros guardables', () => {
      assert.deepEqual(resolveAllowedBiDatasetsForRole('CLIENT_ADMIN', 'TENANT'), [
        'AUDITS',
        'CAPA',
        'RUL_MTBF',
        'RTLS',
      ]);
      assert.deepEqual(resolveAllowedBiDatasetsForRole('SAAS_SALES_B2B', 'CONTROL'), ['COMMERCIAL_RADAR']);
      assert.deepEqual(resolveAllowedBiDatasetsForRole('SAAS_PRODUCT_ANALYST', 'CONTROL'), ['UX_FRICTION']);
      assert.equal(resolveAllowedBiDatasetsForRole('SAAS_OWNER', 'CONTROL').length, 6);
      assert.deepEqual(resolveAllowedBiDatasetsForRole('CLIENT_ADMIN', 'CONTROL'), []);

      // Cálculo determinístico de matriz Heatmap en servicio isomórfico
      const pivot = computeBiPivotMatrix(
        [
          { org_node: 'SMT-01', shift: 'T1', asset_category: 'IONIZADOR', severity: 'ALTA', component: 'EMISOR', plant: 'GDL', standard_pack: 'ANSI_ESD_S2020', passed: true, failed: false },
          { org_node: 'SMT-01', shift: 'T1', asset_category: 'IONIZADOR', severity: 'ALTA', component: 'EMISOR', plant: 'GDL', standard_pack: 'ANSI_ESD_S2020', passed: false, failed: true },
          { org_node: 'SMT-01', shift: 'T2', asset_category: 'TAPETE', severity: 'MEDIA', component: 'TAPETE', plant: 'GDL', standard_pack: 'LPA_LAYERED_AUDIT', passed: true, failed: false },
        ],
        {
          plane_scope: 'TENANT',
          dataset: 'AUDITS',
          metric: 'COMPLIANCE_PCT',
          row_dimension: 'ORG_NODE',
          col_dimension: 'SHIFT',
          standard_pack_filter: 'ANSI_ESD_S2020',
        }
      );
      assert.equal(pivot.total_records, 2);
      assert.equal(pivot.summary_value, 50);
      assert.deepEqual(pivot.col_keys, ['T1']);

      // Ejecución en motor API con bloqueo RBAC
      const db = createInitialDatabase();
      ensureOla5Sprint2State(db);
      const tenant = db.tenants['TNT-ELECTRO-01'];

      const denied = executeBiCanvasQueryForContext(
        db,
        tenant,
        { rol: 'SAAS_SALES_B2B', email: 'sofia.ramirez@esdcloud.io' },
        { plane_scope: 'CONTROL', dataset: 'UX_FRICTION', metric: 'COUNT', row_dimension: 'COMPONENT' }
      );
      assert.equal(denied.success, false);
      assert.ok(denied.error?.includes('RBAC_BI_DENIED'));

      const allowed = executeBiCanvasQueryForContext(
        db,
        tenant,
        { rol: 'SAAS_PRODUCT_ANALYST', email: 'camila.morales@esdcloud.io' },
        { plane_scope: 'CONTROL', dataset: 'UX_FRICTION', metric: 'COUNT', row_dimension: 'COMPONENT' }
      );
      assert.equal(allowed.success, true);
      assert.ok(allowed.total_records >= 4);

      const savedDash = saveBiCustomDashboardRecord(
        db,
        tenant,
        { rol: 'CLIENT_ADMIN', email: 'carlos.mendoza@electrotech-ems.com' },
        {
          plane_scope: 'TENANT',
          nombre: 'Heatmap Turnos SMT',
          standard_pack_code: 'ANSI_ESD_S2020',
          widgets: [
            {
              widget_id: 'w-test-1',
              title: 'Cumplimiento Nodo × Turno',
              widget_type: 'HEATMAP_MATRIX',
              dataset: 'AUDITS',
              metric: 'COMPLIANCE_PCT',
              row_dimension: 'ORG_NODE',
              col_dimension: 'SHIFT',
            },
          ],
        }
      );
      assert.equal(savedDash.success, true);
      const delDash = deleteBiCustomDashboardRecord(
        db,
        tenant,
        { rol: 'CLIENT_ADMIN', email: 'carlos.mendoza@electrotech-ems.com' },
        savedDash.dashboard.dashboard_id,
        'TENANT'
      );
      assert.equal(delDash.success, true);
    });

    it('emite, autentica con aislamiento por tenant_id y revoca BI Read-Only Tokens (SHA-256)', () => {
      const db = createInitialDatabase();
      ensureOla5Sprint2State(db);
      const tenant = db.tenants['TNT-ELECTRO-01'];

      const created = createBiReadOnlyTokenRecord(
        tenant,
        { email: 'carlos.mendoza@electrotech-ems.com' },
        { label: 'Power BI GDL', allowed_datasets: ['AUDITS', 'CAPA'], expires_in_days: 60 }
      );
      assert.equal(created.success, true);
      assert.ok(created.raw_bearer_token?.startsWith('esd_bi_'));

      // El listado jamás expone el hash ni el token plano
      const listed = listBiReadOnlyTokensRecord(tenant);
      assert.equal(listed.tokens.length, 1);
      assert.equal('token_hash_sha256' in listed.tokens[0], false);

      // Autenticación válida para dataset permitido
      const okAuth = authenticateBiReadOnlyToken(db, created.raw_bearer_token, 'AUDITS');
      assert.equal(okAuth.ok, true);
      assert.equal(okAuth.tenant.tenant_id, 'TNT-ELECTRO-01');

      const exported = exportBiDatasetWithToken(db, okAuth.tenant, 'AUDITS', 'ANSI_ESD_S2020');
      assert.equal(exported.success, true);
      assert.equal(exported.read_only_mode, true);
      assert.equal(exported.tenant_id, 'TNT-ELECTRO-01');

      // Bloqueado para dataset fuera del alcance del token
      const forbiddenDs = authenticateBiReadOnlyToken(db, created.raw_bearer_token, 'RTLS');
      assert.equal(forbiddenDs.ok, false);
      assert.equal(forbiddenDs.code, 'BI_DATASET_FORBIDDEN');

      // Revocación inmediata
      const rev = revokeBiReadOnlyTokenRecord(tenant, created.token.token_id);
      assert.equal(rev.success, true);
      const afterRevoke = authenticateBiReadOnlyToken(db, created.raw_bearer_token, 'AUDITS');
      assert.equal(afterRevoke.ok, false);
      assert.equal(afterRevoke.code, 'BI_TOKEN_REVOKED');
    });
  });

  describe('4. Enchufe Estructural Multi-Estándar (standard_pack_code listo para LPA / ISO en Ola 6)', () => {
    it('normaliza a ANSI_ESD_S2020 por defecto y preserva paquetes LPA/ISO en catálogo y telemetría', () => {
      assert.equal(STANDARD_PACK_CATALOG.length, 4);
      assert.equal(normalizeStandardPackCode(undefined), 'ANSI_ESD_S2020');
      assert.equal(normalizeStandardPackCode('LPA_LAYERED_AUDIT'), 'LPA_LAYERED_AUDIT');
      assert.equal(normalizeStandardPackCode('ISO_9001_IATF'), 'ISO_9001_IATF');
      assert.equal(normalizeStandardPackCode('UNKNOWN_PACK'), 'ANSI_ESD_S2020');
    });
  });
});
