import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  TOPOLOGY_PRESET_LEVELS,
  parseXlsxArrayBuffer,
} from '../src/domain/services/EnterpriseIamOrgService.ts';
import {
  buildBulkAssetErrorWorkbookSheets,
  buildBulkAssetTemplateColumns,
  buildBulkAssetTemplateSheets,
  mapMatrixToBulkAssetRows,
} from '../src/domain/services/BulkAssetImportService.ts';
import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';
import { ensureTenantIamOrgState } from '../cloud-simulator-api/iamOrgCoreEngine.mjs';
import {
  ensureOla5Sprint2State,
  recomputeAllMaterializedPaths,
} from '../cloud-simulator-api/ola5Sprint2Engine.mjs';
import {
  commitBulkAssetsImportRecord,
  previewBulkAssetsImportRecord,
} from '../cloud-simulator-api/bulkAssetImportEngine.mjs';
import {
  recordAuditCompletionAgainstSchedules,
  saveGroupAuditScheduleRecord,
} from '../cloud-simulator-api/iamLifecycleAuthEngine.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

/**
 * Construye un ZIP mínimo estilo Excel/Google Sheets con Data Descriptor bit-3
 * (compSize = 0 en Local File Header y tamaño real solo en el Central Directory).
 */
function buildStreamingDescriptorXlsx(files: Array<{ name: string; content: string }>): ArrayBuffer {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const cdParts: Uint8Array[] = [];
  let offset = 0;

  for (const f of files) {
    const nameBytes = enc.encode(f.name);
    const dataBytes = enc.encode(f.content);
    const lfh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lfh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0008, true); // bit-3 data descriptor!
    lv.setUint16(8, 0, true); // STORE
    lv.setUint32(18, 0, true); // compSize = 0 in local header (Excel/Google Sheets streaming!)
    lv.setUint32(22, 0, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lfh.set(nameBytes, 30);

    const dd = new Uint8Array(16);
    const dv = new DataView(dd.buffer);
    dv.setUint32(0, 0x08074b50, true);
    dv.setUint32(8, dataBytes.length, true);
    dv.setUint32(12, dataBytes.length, true);

    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0008, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(20, dataBytes.length, true); // real compSize in Central Directory
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    cd.set(nameBytes, 46);

    localParts.push(lfh, dataBytes, dd);
    cdParts.push(cd);
    offset += lfh.length + dataBytes.length + dd.length;
  }

  const cdSize = cdParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);

  const totalLen = offset + cdSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const p of [...localParts, ...cdParts, eocd]) {
    out.set(p, pos);
    pos += p.length;
  }
  return out.buffer;
}

describe('Unit 40 — Alta y Actualización Masiva de Activos (Excel/CSV) + 5 Brechas Técnicas', () => {
  it('1. parseXlsxArrayBuffer lee archivos Excel/Google Sheets con streaming data descriptor (ZIP Central Directory)', async () => {
    const sheetXml =
      '<?xml version="1.0" encoding="UTF-8"?>' +
      '<worksheet><sheetData>' +
      '<row r="1"><c r="A1" t="inlineStr"><is><t>ID Activo</t></is></c><c r="B1" t="inlineStr"><is><t>Descripción *</t></is></c></row>' +
      '<row r="2"><c r="A2" t="inlineStr"><is><t>ESD-0099</t></is></c><c r="B2" t="inlineStr"><is><t>Banco SMT-09</t></is></c></row>' +
      '</sheetData></worksheet>';

    const buf = buildStreamingDescriptorXlsx([{ name: 'xl/worksheets/sheet1.xml', content: sheetXml }]);
    const matrix = await parseXlsxArrayBuffer(buf);
    assert.equal(matrix.length, 2);
    assert.deepEqual(matrix[0], ['ID Activo', 'Descripción *']);
    assert.deepEqual(matrix[1], ['ESD-0099', 'Banco SMT-09']);
  });

  it('2. recomputeAllMaterializedPaths soporta topologías de 7 a 10 niveles sin truncar en 6', () => {
    const nodes = Array.from({ length: 8 }, (_, idx) => ({
      node_id: `N${idx + 1}`,
      parent_node_id: idx === 0 ? null : `N${idx}`,
      codigo_unico: `L${idx + 1}`,
      path_materialized: '',
    }));
    recomputeAllMaterializedPaths(nodes);
    assert.equal(nodes[7].path_materialized, '/L1/L2/L3/L4/L5/L6/L7/L8');
  });

  it('3. Plantilla dinámica genera columnas de 3, 5 y 7 niveles, 3 hojas Excel y mapea filas + Excel de errores', () => {
    const cols3 = buildBulkAssetTemplateColumns(TOPOLOGY_PRESET_LEVELS.COMPACT_3);
    const cols7 = buildBulkAssetTemplateColumns(TOPOLOGY_PRESET_LEVELS.CORPORATE_7);
    assert.equal(cols3.filter((c) => c.kind === 'level').length, 3);
    assert.equal(cols7.filter((c) => c.kind === 'level').length, 7);

    const sheets = buildBulkAssetTemplateSheets({
      levels: TOPOLOGY_PRESET_LEVELS.INDUSTRIAL_5,
      orgNodes: [],
      protocols: [{ id_formulario: 'FRM-1', nombre_formulario: 'Checklist EPA', frecuencia_dias: 7, preguntas: [] }],
      schedules: [],
    });
    assert.equal(sheets.length, 3);
    assert.equal(sheets[0].name, '1. Activos');
    assert.equal(sheets[1].name, '2. Catalogo_Ubicaciones');
    assert.equal(sheets[2].name, '3. Protocolos_y_Planes');

    const rows = mapMatrixToBulkAssetRows(
      [
        ['ID Activo (Opcional = Auto)', 'N1: Planta / Sede', 'N2: Nave / Edificio', 'N3: Línea / Proyecto', 'Descripción *', 'Categoría ESD'],
        ['', 'AZT-01', 'AZT-01-N1', 'SMT-01', 'Ionizador Nuevo 01', 'IONIZADOR'],
      ],
      TOPOLOGY_PRESET_LEVELS.INDUSTRIAL_5
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].level_values?.['1'], 'AZT-01');
    assert.equal(rows[0].level_values?.['3'], 'SMT-01');
    assert.equal(rows[0].descripcion, 'Ionizador Nuevo 01');
  });

  it('4. Vista previa valida ubicaciones estrictas por defecto, habilita auto-creación solo para Admin, hereda Checklist por plan y detecta duplicados', () => {
    const db = createInitialDatabase();
    ensureOla5Sprint2State(db);
    ensureTenantIamOrgState(db);
    const tenant = db.tenants['TNT-ELECTRO-01'];

    const existingAsset = tenant.activos[0];
    const level3Node = (tenant.orgHierarchyNodes || []).find((n: any) => n.level_depth === 3);
    const level2Node = (tenant.orgHierarchyNodes || []).find((n: any) => n.node_id === level3Node?.parent_node_id);
    const level1Node = (tenant.orgHierarchyNodes || []).find((n: any) => n.node_id === level2Node?.parent_node_id);
    assert.ok(level1Node && level2Node && level3Node);

    const rows = [
      // Nuevo con auto-folio + sin protocolo (debe heredar Checklist de plan activo)
      {
        row_number: 2,
        id_activo: '',
        descripcion: 'Banco SMT Carga Masiva 01',
        tipo_activo: 'MESA_EPA',
        level_values: { '1': level1Node.codigo_unico, '2': level2Node.codigo_unico, '3': level3Node.codigo_unico },
      },
      // Actualización de existente con diff Antes -> Después
      {
        row_number: 3,
        id_activo: existingAsset.id_activo,
        descripcion: `${existingAsset.descripcion} (Actualizado)`,
        tipo_activo: existingAsset.tipo_activo || 'MESA_EPA',
        level_values: { '1': level1Node.codigo_unico, '2': level2Node.codigo_unico, '3': level3Node.codigo_unico },
        frecuencia_dias: 15,
      },
      // Ubicación Nivel 3 inexistente
      {
        row_number: 4,
        id_activo: '',
        descripcion: 'Tapete En Línea Nueva',
        tipo_activo: 'TAPETE',
        level_values: { '1': level1Node.codigo_unico, '2': level2Node.codigo_unico, '3': 'LINEA-NUEVA-99' },
      },
      // ID duplicado intra-archivo
      {
        row_number: 5,
        id_activo: existingAsset.id_activo,
        descripcion: 'Duplicado',
        level_values: { '1': level1Node.codigo_unico, '2': level2Node.codigo_unico, '3': level3Node.codigo_unico },
      },
    ];

    // Supervisor (no Admin) incluso pidiendo auto_create -> validación estricta rechaza fila 4
    const supPreview = previewBulkAssetsImportRecord(
      db,
      tenant,
      { email: 'sup@electrotech-ems.com', rol: 'SUPERVISOR' },
      rows,
      { auto_create_missing_locations: true, auto_assign_plan_checklist: true }
    );
    assert.equal(supPreview.can_auto_create_locations, false);
    assert.equal(supPreview.summary.create_count, 1);
    assert.equal(supPreview.summary.update_count, 1);
    assert.equal(supPreview.summary.error_count, 2);
    assert.equal(supPreview.rows[0].auto_generated_id, true);
    assert.equal(supPreview.rows[0].checklist_auto_assigned, true);
    assert.ok(supPreview.rows[0].matched_plans.length > 0);
    assert.ok(supPreview.rows[1].diffs.some((d: any) => d.field === 'descripcion'));
    assert.equal(supPreview.rows[2].action, 'ERROR');
    assert.equal(supPreview.rows[3].action, 'ERROR');

    // Excel de errores contiene exactamente las 2 filas con columna Motivo_Error
    const errSheets = buildBulkAssetErrorWorkbookSheets(
      supPreview.rows.filter((r: any) => r.action === 'ERROR'),
      TOPOLOGY_PRESET_LEVELS.INDUSTRIAL_5
    );
    assert.equal(errSheets[0].rows.length, 2);
    assert.equal(errSheets[0].headers[errSheets[0].headers.length - 1], 'Motivo_Error');

    // Administrador con auto_create_missing_locations -> fila 4 pasa a CREATE!
    const adminPreview = previewBulkAssetsImportRecord(
      db,
      tenant,
      { email: 'admin@electrotech-ems.com', rol: 'CLIENT_ADMIN' },
      rows,
      { auto_create_missing_locations: true, auto_assign_plan_checklist: true }
    );
    assert.equal(adminPreview.can_auto_create_locations, true);
    assert.equal(adminPreview.summary.create_count, 2);
    assert.equal(adminPreview.summary.error_count, 1);
    assert.equal(adminPreview.rows[2].action, 'CREATE');

    // Commit atómico registra historial inmutable Rev A/B, crea nodo faltante y retorna activos para QR
    const commitRes = commitBulkAssetsImportRecord(
      db,
      tenant,
      { email: 'admin@electrotech-ems.com', rol: 'CLIENT_ADMIN' },
      rows,
      { auto_create_missing_locations: true, auto_assign_plan_checklist: true }
    );
    assert.equal(commitRes.success, true);
    assert.equal(commitRes.created_count, 2);
    assert.equal(commitRes.updated_count, 1);
    assert.equal(commitRes.skipped_error_count, 1);
    assert.equal(commitRes.created_nodes_count, 1);
    assert.equal(commitRes.committed_assets.length, 3);
    assert.ok(
      (db.revision_ledger || []).some(
        (rev: any) =>
          rev.entity_type === 'ASSET' &&
          typeof rev.change_reason === 'string' &&
          rev.change_reason.includes(commitRes.batch_id)
      ),
      'Debe escribir trazabilidad inmutable en UniversalRevisionLedger'
    );
  });

  it('5. Prevalidación atómica de cuota de plan rechaza lotes que excedan max_assets y recordAuditCompletionAgainstSchedules expande subárboles', () => {
    const db = createInitialDatabase();
    ensureOla5Sprint2State(db);
    ensureTenantIamOrgState(db);
    const tenant = db.tenants['TNT-ELECTRO-01'];

    const level3Node = (tenant.orgHierarchyNodes || []).find((n: any) => n.level_depth === 3);
    const level2Node = (tenant.orgHierarchyNodes || []).find((n: any) => n.node_id === level3Node?.parent_node_id);
    const level1Node = (tenant.orgHierarchyNodes || []).find((n: any) => n.node_id === level2Node?.parent_node_id);

    // 5a. Cuota de activos excedida bloquea commit de forma atómica
    tenant.entitlements.max_assets = tenant.activos.length; // 0 cupo adicional
    assert.throws(
      () =>
        commitBulkAssetsImportRecord(
          db,
          tenant,
          { email: 'admin@electrotech-ems.com', rol: 'CLIENT_ADMIN' },
          [
            {
              row_number: 2,
              descripcion: 'Activo fuera de cuota',
              level_values: { '1': level1Node.codigo_unico, '2': level2Node.codigo_unico, '3': level3Node.codigo_unico },
            },
          ]
        ),
      /PLAN_QUOTA_EXCEEDED|Cuota de plan excedida/i
    );

    // 5b. Expansión de subárbol: plan asignado a Nivel 2 (Nave) coincide con activo anclado en Nivel 3 (Línea)
    const savedPlan = saveGroupAuditScheduleRecord(tenant, {
      schedule_id: 'SCH-SUBTREE-L2',
      nombre: 'Plan Nave Completa L2',
      plan_type: 'VERIFICACION',
      checklist_id: tenant.formularios[0].id_formulario,
      plant_id: level1Node.id_planta_ref || tenant.plantas[0].id_planta,
      all_plant: false,
      assigned_zone_ids: [level2Node.node_id],
      work_team_id: tenant.workTeams[0].team_id,
      shift_id: tenant.turnos[0].id_turno,
      recurrence_rule: 'DAILY',
      deadline_mode: 'END_OF_SHIFT',
    });
    assert.equal(savedPlan.success, true);

    const completion = recordAuditCompletionAgainstSchedules(tenant, {
      asset: { id_activo: 'ESD-CHILD-01', id_planta: level1Node.id_planta_ref, org_node_id: level3Node.node_id },
      mode: 'VERIFICACION',
      checklistId: tenant.formularios[0].id_formulario,
      nowDate: new Date(2030, 5, 10, 9, 0, 0),
    });
    assert.ok(completion.schedule_id, 'Debe coincidir con el plan del nodo padre (Nivel 2 -> Nivel 3)');
  });

  it('6. Verifica permisos RBAC corregidos en server.mjs e integración UI de BulkAssetsImportModal en AssetsInventoryView', () => {
    const serverSrc = fs.readFileSync(path.join(ROOT, 'cloud-simulator-api/server.mjs'), 'utf8');
    assert.ok(serverSrc.includes("assertRole(session, ['SUPERVISOR', 'ADMIN_PLANTA', 'ADMIN_CALIDAD'])"));
    assert.ok(serverSrc.includes("'previewBulkAssetsImport'"));
    assert.ok(serverSrc.includes("'commitBulkAssetsImport'"));

    const invSrc = fs.readFileSync(
      path.join(ROOT, 'frontend-react/src/features/estructura/AssetsInventoryView.tsx'),
      'utf8'
    );
    assert.ok(invSrc.includes('BulkAssetsImportModal'));
    assert.ok(invSrc.includes('Importar Excel / CSV'));
  });
});
