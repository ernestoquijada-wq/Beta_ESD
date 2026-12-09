import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';
import {
  ensureOla5Sprint2State,
  generateNextScopedAssetIdForTenant,
  saveOrgHierarchyNodeRecord,
} from '../cloud-simulator-api/ola5Sprint2Engine.mjs';
import {
  buildConsolidatedAuditPackRecord,
  deleteCustomFieldDefinitionRecord,
  ensureOlaC4State,
  getOrgNodeSubtreeIds,
  resolveDisciplineRoutingForCapa,
  routeCapaTicketRecord,
  saveCalibratedInstrumentRecord,
  saveCustomFieldDefinitionRecord,
  saveMultidisciplinaryTeamRecord,
  syncUnifiedTopologyForTenant,
  validateCatalogInstrumentInterlock,
} from '../cloud-simulator-api/olaC4Engine.mjs';
import { collectOrgSubtreeNodeIds } from '../src/domain/services/OrgBiOrchestrationService';
import {
  buildConsolidatedAuditPackSheets,
  buildXlsxBinary,
} from '../frontend-react/src/shared/utils/xlsxExporter';

describe('Unit 27 — Ola C4: Topología Única, Cuadrantes, Campos Dinámicos, Equipos Multidisciplinarios, Instrumentos NIST y Expediente Consolidado', () => {
  it('1. Unifica DB_Areas dentro de orgHierarchyNodes, propaga subárbol de Cuadrante y resuelve secuencia por ancestro de planta', () => {
    const db = createInitialDatabase();
    ensureOla5Sprint2State(db);
    ensureOlaC4State(db);
    const tenant = db.tenants['TNT-ELECTRO-01'];

    // Crear un Cuadrante en Nivel 3 dentro de la Planta 2 (Mérida) y una Línea hija Nivel 4
    const plant2 = tenant.plantas[1];
    assert.ok(plant2, 'Debe existir segunda planta semilla');
    const plant2Nave = tenant.orgHierarchyNodes.find(
      (n: { id_planta_ref?: string; level_depth: number }) => n.id_planta_ref === plant2.id_planta && n.level_depth === 2
    );
    assert.ok(plant2Nave);

    const quadRes = saveOrgHierarchyNodeRecord(tenant, {
      parent_node_id: plant2Nave.node_id,
      id_planta_ref: plant2.id_planta,
      level_depth: 3,
      level_type_label: 'Cuadrante',
      nombre: 'Cuadrante Norte B-4',
      codigo_unico: 'Q-N4',
      custom_attributes: { centro_costos: 'CC-MID-901' },
    });
    assert.equal(quadRes.success, true);

    const lineRes = saveOrgHierarchyNodeRecord(tenant, {
      parent_node_id: quadRes.node.node_id,
      id_planta_ref: plant2.id_planta,
      level_depth: 4,
      level_type_label: 'Línea',
      nombre: 'Línea Ensamble Final 09',
      codigo_unico: 'L-09',
    });
    assert.equal(lineRes.success, true);

    // Verificar proyección automática en tenant.areas (Topología Única)
    const projectedArea = tenant.areas.find((a: { org_node_id?: string }) => a.org_node_id === quadRes.node.node_id);
    assert.ok(projectedArea, 'El nuevo Cuadrante debe proyectarse automáticamente a tenant.areas');
    assert.equal(projectedArea.nombre_area, 'Cuadrante Norte B-4');

    // Verificar subárbol backend + frontend (seleccionar Cuadrante incluye Línea hija)
    const beSubtree = getOrgNodeSubtreeIds(tenant.orgHierarchyNodes, quadRes.node.node_id);
    const feSubtree = collectOrgSubtreeNodeIds(tenant.orgHierarchyNodes, quadRes.node.node_id);
    assert.ok(beSubtree?.has(quadRes.node.node_id));
    assert.ok(beSubtree?.has(lineRes.node.node_id));
    assert.ok(feSubtree?.has(lineRes.node.node_id));

    // Secuencia por ancestro de planta: pedir folio desde el nodo hijo de Monterrey debe emitir prefijo MTY-ESD- (no GDL-ESD-)
    const nextIdRes = generateNextScopedAssetIdForTenant(tenant, lineRes.node.node_id, false);
    assert.equal(nextIdRes.success, true);
    assert.ok(
      nextIdRes.next_id.startsWith('MTY-ESD-'),
      `Esperaba prefijo MTY-ESD- para nodo de Monterrey, obtuvo ${nextIdRes.next_id}`
    );

    // Sincronizar área legacy nueva hacia orgHierarchyNodes
    tenant.areas.push({ id_area: 'AREA-LEGACY-99', id_planta: plant2.id_planta, nombre_area: 'Cuadrante Empaque 99' });
    syncUnifiedTopologyForTenant(tenant);
    const promoted = tenant.orgHierarchyNodes.find((n: { node_id: string }) => n.node_id === 'NOD-AREA-LEGACY-99');
    assert.ok(promoted, 'Área legacy debe promoverse transparentemente a orgHierarchyNodes');
  });

  it('2. Gestiona definiciones de campos personalizados dinámicos por tenant', () => {
    const db = createInitialDatabase();
    ensureOlaC4State(db);
    const tenant = db.tenants['TNT-ELECTRO-01'];

    const saved = saveCustomFieldDefinitionRecord(tenant, {
      label: 'Línea Cliente OEM',
      entity_scope: 'BOTH',
      field_type: 'SELECT',
      options: ['Automotriz-A', 'Aero-B', 'Médico-C'],
    });
    assert.equal(saved.success, true);
    assert.equal(saved.field.field_key, 'linea_cliente_oem');
    assert.equal(saved.field.options.length, 3);

    const del = deleteCustomFieldDefinitionRecord(tenant, saved.field.field_id);
    assert.equal(del.success, true);
    assert.equal(
      tenant.customFieldDefinitions.some((f: { field_id: string }) => f.field_id === saved.field.field_id),
      false
    );
  });

  it('3. Enrutamiento multidisciplinario automático y manual en Work Item CAPA (Calidad, Mantenimiento, Ingeniería, Producción)', () => {
    const db = createInitialDatabase();
    ensureOla5Sprint2State(db);
    ensureOlaC4State(db);
    const tenant = db.tenants['TNT-ELECTRO-01'];

    const teamSaved = saveMultidisciplinaryTeamRecord(tenant, {
      disciplina: 'INGENIERIA',
      nombre: 'Ingeniería Procesos SMT Cuadrante A',
      lider_nombre: 'Ing. Roberto Salas',
      lider_email: 'roberto.salas@electrotech-ems.com',
      sla_horas_objetivo: 6,
    });
    assert.equal(teamSaved.success, true);

    const rCal = resolveDisciplineRoutingForCapa(
      tenant,
      { tipo_activo: 'IONIZADOR', descripcion: 'Ionizador Barra SMT-03' },
      'Desbalance de voltaje +62V fuera de límite STM3.1'
    );
    assert.equal(rCal.disciplina, 'CALIDAD');

    const rMtto = resolveDisciplineRoutingForCapa(
      tenant,
      { tipo_activo: 'TAPETE_DISIPATIVO', descripcion: 'Mesa SMT-04' },
      'Cable de tierra roto y resistencia >10^10 Ohms'
    );
    assert.equal(rMtto.disciplina, 'MANTENIMIENTO');

    const rProd = resolveDisciplineRoutingForCapa(
      tenant,
      { tipo_activo: 'MUNEQUERA', descripcion: 'Estación Operador 12' },
      'Activo extraviado fuera de zona EPA',
      'TRIAJE_QR'
    );
    assert.equal(rProd.disciplina, 'PRODUCCION');

    // Enrutamiento manual inter-áreas con historial de trazabilidad
    const targetTicket = tenant.tickets[0];
    const routed = routeCapaTicketRecord(
      tenant,
      { email: 'sup@electrotech-ems.com', rol: 'SUPERVISOR' },
      {
        id_ticket: targetTicket.id_ticket,
        disciplina_responsable: 'INGENIERIA',
        team_id: teamSaved.team.team_id,
        nota_enrutamiento: 'Escalar para rediseño de punto de tierra en estación.',
      }
    );
    assert.equal(routed.success, true);
    assert.equal(routed.ticket.disciplina_responsable, 'INGENIERIA');
    assert.equal(routed.ticket.asignado_a_nombre, 'Ing. Roberto Salas');
    assert.equal(routed.ticket.estado, 'EN_PROCESO');
    assert.ok(Array.isArray(routed.ticket.routing_history) && routed.ticket.routing_history.length >= 1);
  });

  it('4. Catálogo de Instrumentos Calibrados NIST bloquea automáticamente instrumentos vencidos o fuera de servicio', () => {
    const db = createInitialDatabase();
    ensureOlaC4State(db);
    const tenant = db.tenants['TNT-ELECTRO-01'];

    const validInst = saveCalibratedInstrumentRecord(tenant, {
      id_instrumento: 'INST-MEGGER-OK',
      tipo_instrumento: 'MEGOHMETRO',
      marca_modelo: 'Prostat PRS-801B',
      numero_serie: 'SN-8801',
      certificado_nist: 'NIST-2026-OK',
      fecha_calibracion: '2026-06-01',
      fecha_vencimiento: '2028-06-01',
    });
    assert.equal(validInst.success, true);
    assert.equal(validInst.instrument.estado, 'VIGENTE');

    const expiredInst = saveCalibratedInstrumentRecord(tenant, {
      id_instrumento: 'INST-MEGGER-EXP',
      tipo_instrumento: 'MEGOHMETRO',
      marca_modelo: 'Prostat PRS-801 Old',
      numero_serie: 'SN-1102',
      certificado_nist: 'NIST-2023-EXP',
      fecha_calibracion: '2023-01-01',
      fecha_vencimiento: '2024-01-01',
    });
    assert.equal(expiredInst.success, true);
    assert.equal(expiredInst.instrument.estado, 'VENCIDO');

    const okCheck = validateCatalogInstrumentInterlock(tenant, 'INST-MEGGER-OK');
    assert.equal(okCheck.ok, true);
    assert.equal(okCheck.matched?.certificado_nist, 'NIST-2026-OK');

    const expCheck = validateCatalogInstrumentInterlock(tenant, 'INST-MEGGER-EXP');
    assert.equal(expCheck.ok, false);
    assert.equal(expCheck.code, 'CALIBRATION_EXPIRED');
  });

  it('5. Expediente Consolidado de Auditoría ANSI/ESD S20.20 genera manifiesto SHA-256 y binario Excel (.xlsx) real de 5 hojas', () => {
    const db = createInitialDatabase();
    ensureOla5Sprint2State(db);
    ensureOlaC4State(db);
    const tenant = db.tenants['TNT-ELECTRO-01'];

    const plant1 = tenant.plantas[0];
    const packRes = buildConsolidatedAuditPackRecord(
      tenant,
      { email: 'auditor.externo@electrotech-ems.com', rol: 'CLIENT_ADMIN' },
      { id_planta: plant1.id_planta }
    );
    assert.equal(packRes.success, true);
    assert.equal(packRes.pack.manifest_sha256.length, 64);
    assert.ok(packRes.pack.summary.total_assets >= 1);
    assert.ok(packRes.pack.instruments.length >= 1);

    const sheets = buildConsolidatedAuditPackSheets(packRes.pack);
    assert.equal(sheets.length, 5, 'El expediente Excel debe incluir exactamente 5 hojas estructuradas');
    assert.equal(sheets[0].name, '1_Resumen_Ejecutivo');
    assert.equal(sheets[4].name, '5_Instrumentos_NIST');

    const xlsxBytes = buildXlsxBinary(sheets);
    assert.ok(xlsxBytes instanceof Uint8Array && xlsxBytes.length > 1000);
    // Verificar firma mágica PKZIP (0x50, 0x4B, 0x03, 0x04) de archivo .xlsx OOXML válido
    assert.equal(xlsxBytes[0], 0x50);
    assert.equal(xlsxBytes[1], 0x4b);
    assert.equal(xlsxBytes[2], 0x03);
    assert.equal(xlsxBytes[3], 0x04);

    const asciiText = Buffer.from(xlsxBytes).toString('utf8');
    assert.match(asciiText, /\[Content_Types\]\.xml/);
    assert.match(asciiText, /xl\/workbook\.xml/);
    assert.match(asciiText, /xl\/worksheets\/sheet5\.xml/);
    assert.match(asciiText, new RegExp(packRes.pack.manifest_sha256));
  });
});
