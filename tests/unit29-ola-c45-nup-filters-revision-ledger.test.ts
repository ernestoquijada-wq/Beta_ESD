import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildLabelsPrintDocumentHtml,
  computeLabelImpositionPlan,
  DEFAULT_LABEL_TEMPLATES,
  getPaperPresetDimensions,
  paginateLabelsForImposition,
} from '../frontend-react/src/features/estructura/labelTemplateHelpers.ts';
import {
  applyUnifiedOperationalFilters,
  countActiveUnifiedFilters,
  INITIAL_UNIFIED_OPERATIONAL_FILTERS,
} from '../frontend-react/src/shared/utils/hierarchicalFilterHelpers.ts';
import {
  ALL_TENANT_ASSIGNABLE_ROLES,
  TENANT_MODULE_CONFIG_ROLES,
  isTenantPlaneRole,
  resolveAllowedAdminTabsForRole,
} from '../src/domain/services/SaasOrchestrationService.ts';
import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';
import { ensureOla5ControlPlaneState } from '../cloud-simulator-api/ola5Sprint1Engine.mjs';
import { ensureOla5Sprint3State } from '../cloud-simulator-api/ola5Sprint3Engine.mjs';
import { ensureOla5Sprint4State } from '../cloud-simulator-api/ola5Sprint4Engine.mjs';
import { ensureControlPlaneExecutiveState } from '../cloud-simulator-api/controlPlaneExecutiveEngine.mjs';
import {
  appendEntityRevision,
  compareEntityRevisionsByCode,
  computeGitTokenDiff,
  computeRevisionDiff,
  ensureOlaC45SeedAndRolesState,
  formatRevisionCode,
  generateRevisionStorytelling,
  getEntityRevisionHistory,
  recordAutoRevisionForOperation,
  verifyRevisionChain,
} from '../cloud-simulator-api/revisionLedgerEngine.mjs';

describe('Unit 29 — Ola C4.5: Imposición N-Up, Filtros Jerárquicos Homologados y UniversalRevisionLedger', () => {
  describe('1. Motor de Impresión Multi-Etiqueta N-Up y Rollo Térmico (1-Up)', () => {
    it('soporta Rollo Térmico 1-Up exacto sin márgenes ni saltos extra', () => {
      const thermalTpl = DEFAULT_LABEL_TEMPLATES[0]; // 50x25mm
      const cards = ['<div class="esd-label">A</div>', '<div class="esd-label">B</div>', '<div class="esd-label">C</div>'];
      const { html, plan } = buildLabelsPrintDocumentHtml(cards, thermalTpl);

      assert.equal(plan.mode, 'ROLL');
      assert.equal(plan.labelsPerPage, 1);
      assert.equal(plan.totalPages, 3);
      assert.ok(html.includes('size: 50mm 25mm;'));
      assert.equal((html.match(/class="roll-page"/g) || []).length, 3);
    });

    it('pagina correctamente 23 etiquetas en Hoja Carta 2×5 (3 hojas .nup-sheet) sin saltos forzados entre etiquetas', () => {
      const letterTpl = DEFAULT_LABEL_TEMPLATES[2]; // CARTA_GRID 2x5
      const cards = Array.from({ length: 23 }, (_, i) => `<div class="esd-label">ESD-${i + 1}</div>`);
      const { html, plan } = buildLabelsPrintDocumentHtml(cards, letterTpl);
      const pages = paginateLabelsForImposition(cards, plan);

      assert.equal(plan.mode, 'SHEET');
      assert.equal(plan.cols, 2);
      assert.equal(plan.rows, 5);
      assert.equal(plan.labelsPerPage, 10);
      assert.equal(plan.totalPages, 3);
      assert.deepEqual(pages.map((p) => p.length), [10, 10, 3]);
      assert.equal((html.match(/class="nup-sheet"/g) || []).length, 3);
      assert.ok(html.includes('size: letter portrait;'));
      assert.ok(html.includes('.nup-cell > .esd-label'));
      assert.ok(html.includes('break-after: auto !important;'));
    });

    it('calcula A4 3×7 (21/hoja) y Auto-Ajuste N-Up dinámico por dimensiones de etiqueta', () => {
      const a4Dims = getPaperPresetDimensions('A4_GRID');
      assert.equal(a4Dims.columnas_hoja, 3);
      assert.equal(a4Dims.filas_hoja, 7);

      const thermalSmall = DEFAULT_LABEL_TEMPLATES[0]; // 50x25mm
      const autoPlan = computeLabelImpositionPlan(thermalSmall, 40, {
        sheetFormat: 'LETTER',
        autoFit: true,
      });
      assert.equal(autoPlan.mode, 'SHEET');
      assert.ok(autoPlan.cols >= 3, `Expected >=3 cols for 50mm on Letter, got ${autoPlan.cols}`);
      assert.ok(autoPlan.rows >= 9, `Expected >=9 rows for 25mm on Letter, got ${autoPlan.rows}`);
      assert.equal(autoPlan.labelsPerPage, autoPlan.cols * autoPlan.rows);
      assert.equal(autoPlan.totalPages, Math.ceil(40 / autoPlan.labelsPerPage));
    });
  });

  describe('2. Motor Homologado de Filtros Jerárquicos (Planta → Cuadrante Subárbol → Área → Estado → Turno → Disciplina)', () => {
    const orgNodes = [
      { node_id: 'N-PLT-1', tenant_id: 'T1', parent_node_id: null, level_depth: 1 as const, codigo_unico: 'PLT1', nombre: 'Planta Guadalajara', path_materialized: 'Planta Guadalajara', activo: true },
      { node_id: 'N-NAV-1', tenant_id: 'T1', parent_node_id: 'N-PLT-1', level_depth: 2 as const, codigo_unico: 'NAV1', nombre: 'Nave 1', path_materialized: 'Planta Guadalajara / Nave 1', activo: true },
      { node_id: 'N-CUA-A1', tenant_id: 'T1', parent_node_id: 'N-NAV-1', level_depth: 3 as const, codigo_unico: 'SMT-A1', nombre: 'Cuadrante SMT-A1', path_materialized: 'Planta Guadalajara / Nave 1 / Cuadrante SMT-A1', activo: true },
      { node_id: 'N-CUA-B2', tenant_id: 'T1', parent_node_id: 'N-NAV-1', level_depth: 3 as const, codigo_unico: 'ENS-B2', nombre: 'Cuadrante Ensamble B2', path_materialized: 'Planta Guadalajara / Nave 1 / Cuadrante Ensamble B2', activo: true },
    ];

    const records = [
      { id: 'TK-1', id_planta: 'PLT-1', org_node_id: 'N-CUA-A1', id_area: 'AR-SMT', estado: 'ABIERTO', turno: 'Matutino', disciplina: 'MANTENIMIENTO', title: 'Ionizador SIMCO-03' },
      { id: 'TK-2', id_planta: 'PLT-1', org_node_id: 'N-CUA-B2', id_area: 'AR-ENS', estado: 'CERRADO', turno: 'Nocturno', disciplina: 'CALIDAD', title: 'Tapete ENS-07' },
      { id: 'TK-3', id_planta: 'PLT-2', org_node_id: null, id_area: 'AR-LAB', estado: 'ABIERTO', turno: 'Matutino', disciplina: 'INGENIERIA', title: 'Banco Lab' },
    ];

    it('filtra recursivamente por subárbol organizacional, turno y disciplina y cuenta filtros activos', () => {
      const f1 = {
        ...INITIAL_UNIFIED_OPERATIONAL_FILTERS,
        plantaId: 'PLT-1',
        orgNodeId: 'N-NAV-1', // Padre de A1 y B2
      };
      const bySubtree = applyUnifiedOperationalFilters(records, f1, orgNodes, (r) => ({
        ...r,
        searchTokens: [r.id, r.title],
      }));
      assert.equal(bySubtree.length, 2);
      assert.equal(countActiveUnifiedFilters(f1), 2);

      const f2 = {
        ...f1,
        orgNodeId: 'N-CUA-A1',
        estado: 'ABIERTO',
        turno: 'Matutino',
        disciplina: 'MANTENIMIENTO',
        query: 'simco',
      };
      const exact = applyUnifiedOperationalFilters(records, f2, orgNodes, (r) => ({
        ...r,
        searchTokens: [r.id, r.title],
      }));
      assert.equal(exact.length, 1);
      assert.equal(exact[0].id, 'TK-1');
      assert.equal(countActiveUnifiedFilters(f2), 6);
    });
  });

  describe('3. UniversalRevisionLedger (Rev A → Rev B, Cadena SHA-256, Git Diff y Narrativa de Auditoría)', () => {
    it('genera códigos alfabéticos Rev A..Rev Z..Rev AA y verifica integridad SHA-256 (detecta tampering)', () => {
      assert.equal(formatRevisionCode(1), 'Rev A');
      assert.equal(formatRevisionCode(2), 'Rev B');
      assert.equal(formatRevisionCode(26), 'Rev Z');
      assert.equal(formatRevisionCode(27), 'Rev AA');

      const db: Record<string, unknown> = { revision_ledger: [] };
      const revA = appendEntityRevision(db, {
        tenant_id: 'TNT-ELECTRO-01',
        entity_type: 'QUALITY_METRIC',
        entity_id: 'PRG-99',
        entity_label: 'Resistencia Tapete RtG',
        actor_email: 'calidad@electrotech-ems.com',
        actor_role: 'INGENIERO_CALIDAD',
        change_reason: 'Creación criterio inicial ANSI/ESD S20.20-2014',
        snapshot_json: {
          texto_pregunta: 'Medir resistencia RtG en tapete EPA',
          valor_min: 1e5,
          valor_max: 1e9,
          norma_referencia: 'ANSI/ESD S20.20-2014',
        },
      });
      const revB = appendEntityRevision(db, {
        tenant_id: 'TNT-ELECTRO-01',
        entity_type: 'QUALITY_METRIC',
        entity_id: 'PRG-99',
        entity_label: 'Resistencia Tapete RtG',
        actor_email: 'director@electrotech-ems.com',
        actor_role: 'SAAS_OWNER',
        change_reason: 'Actualización a ANSI/ESD S20.20-2021 (límite inferior 1e6)',
        snapshot_json: {
          texto_pregunta: 'Medir resistencia superficial RtG en tapete EPA certificado',
          valor_min: 1e6,
          valor_max: 1e9,
          norma_referencia: 'ANSI/ESD S20.20-2021',
          obligatoria: true,
        },
      });

      assert.equal(revA.revision_code, 'Rev A');
      assert.equal(revB.revision_code, 'Rev B');
      assert.equal(revB.prev_hash, revA.sha256_hash);

      const intact = verifyRevisionChain([revA, revB]);
      assert.equal(intact.valid, true);
      assert.equal(intact.brokenAtRevision, null);

      // Tampering detection
      const tampered = [{ ...revA }, { ...revB, change_reason: 'MOTIVO ALTERADO SIN AUTORIZACIÓN' }];
      const broken = verifyRevisionChain(tampered);
      assert.equal(broken.valid, false);
      assert.equal(broken.brokenAtRevision, 'Rev B');
    });

    it('calcula Git Diff campo por campo y por tokens (rojo/verde) y genera narrativa con expediente integrado para Activos', () => {
      const tenant = {
        tenant_id: 'TNT-ELECTRO-01',
        activos: [
          {
            id_activo: 'ESD-0001',
            descripcion: 'Estación Soldadura Reflow SMT-01',
            tipo_activo: 'Tapete',
            id_planta: 'PLT-GDL',
            id_area: 'AR-SMT',
            org_node_path: 'Planta Guadalajara / Cuadrante SMT-A1',
            frecuencia_dias: 7,
            estado: 'ACTIVO',
          },
        ],
        auditorias: [
          {
            id_auditoria: 'AUD-1',
            id_activo: 'ESD-0001',
            fecha: '2026-12-03T10:00:00Z',
            dictamen: 'CUMPLE',
            lectura_resumen: '1.4 × 10^7 Ω',
            auditor: 'auditor@electrotech-ems.com',
          },
        ],
        tickets: [
          {
            id_ticket: 'CAPA-101',
            id_activo: 'ESD-0001',
            estado: 'CERRADO',
            causa_raiz: 'Cable de tierra flojo',
            medicion_cierre: '1.2 × 10^7 Ω',
            fecha_creacion: '2026-11-20T09:00:00Z',
            fecha_cierre: '2026-11-21T15:00:00Z',
          },
        ],
        calibrated_instruments: [
          {
            id_instrumento: 'NIST-01',
            modelo: 'Prostat PRS-801B',
            certificado_nist: 'CERT-NIST-2026-99',
            calibrado_hasta: '2027-06-30',
            estado: 'VIGENTE',
          },
        ],
      };
      const db: Record<string, unknown> = { tenants: { 'TNT-ELECTRO-01': tenant }, revision_ledger: [] };

      const history = getEntityRevisionHistory(db, tenant, 'ASSET', 'ESD-0001');
      assert.equal(history.success, true);
      assert.equal(history.chain_verified, true);
      assert.ok(history.revisions.length >= 2);
      assert.ok(history.storytelling);
      assert.ok(history.storytelling.executive_narrative.includes('Rev A'));
      assert.ok(history.storytelling.integrated_events.some((e: { kind: string }) => e.kind === 'AUDIT'));
      assert.ok(history.storytelling.integrated_events.some((e: { kind: string }) => e.kind === 'CAPA'));
      assert.ok(history.storytelling.integrated_events.some((e: { kind: string }) => e.kind === 'CALIBRATION'));

      const compared = compareEntityRevisionsByCode(db, tenant, 'ASSET', 'ESD-0001', 'Rev A', 'Rev B');
      assert.equal(compared.success, true);
      assert.ok(compared.diff.total_changes > 0);

      const tokenDiff = computeGitTokenDiff('Límite 10^5 Ohms', 'Límite 10^6 Ohms certificado');
      assert.ok(tokenDiff.some((c: { op: string }) => c.op === 'remove'));
      assert.ok(tokenDiff.some((c: { op: string }) => c.op === 'add'));

      // Hook automático multi-dominio (Ventas, Soporte, Catálogo, CMS)
      const recordedOrder = recordAutoRevisionForOperation(
        db,
        tenant,
        { email: 'ventas@esdcontrol.io', rol: 'SAAS_SALES_B2B' },
        'saveSaasCustomerOrder',
        [{ order_id: 'ORD-777', razon_social: 'Flextronics MX', subtotal: 2400 }],
        { success: true, order: { order_id: 'ORD-777', razon_social: 'Flextronics MX', subtotal: 2400, estado_pedido: 'COTIZADO' } }
      );
      assert.equal(recordedOrder, true);
      const orderHist = getEntityRevisionHistory(db, tenant, 'COMMERCIAL_ORDER', 'ORD-777');
      assert.equal(orderHist.revisions.length, 1);
      assert.equal(orderHist.revisions[0].revision_code, 'Rev A');
    });
  });

  describe('4. Migración SQL 013, Roles de Configuración por Módulo y Semilla Completa de BD', () => {
    it('valida Migración 013 (tabla universal_revision_ledger WORM + FORCE RLS + 5 roles por módulo)', () => {
      const sql = fs.readFileSync(
        path.join(process.cwd(), 'database/migrations/013_ola_c45_revision_ledger_and_module_config_roles.sql'),
        'utf8'
      );
      assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS public.universal_revision_ledger'));
      assert.ok(sql.includes('ALTER TABLE public.universal_revision_ledger ENABLE ROW LEVEL SECURITY'));
      assert.ok(sql.includes('ALTER TABLE public.universal_revision_ledger FORCE ROW LEVEL SECURITY'));
      assert.ok(sql.includes('trg_revision_ledger_no_update_delete'));
      for (const role of TENANT_MODULE_CONFIG_ROLES) {
        assert.ok(sql.includes(`'${role}'`), `Falta seed del rol ${role} en Migración 013`);
        assert.equal(isTenantPlaneRole(role), true);
      }
      assert.equal(ALL_TENANT_ASSIGNABLE_ROLES.length, 9);
    });

    it('aplica segregación estricta de pestañas de configuración por rol (SoD)', () => {
      // ADMIN_SSO_TI configura SSO/Usuarios/Flags, NO Plantillas
      const ssoTabs = resolveAllowedAdminTabsForRole('ADMIN_SSO_TI');
      assert.ok(ssoTabs.includes('sso'));
      assert.ok(ssoTabs.includes('usuarios'));
      assert.ok(!ssoTabs.includes('reportes'));

      // ADMIN_REPORTES configura Plantillas/Branding, NO SSO
      const repTabs = resolveAllowedAdminTabsForRole('ADMIN_REPORTES');
      assert.ok(repTabs.includes('reportes'));
      assert.ok(repTabs.includes('branding'));
      assert.ok(!repTabs.includes('sso'));

      // ADMIN_CALIDAD y ADMIN_PLANTA con sus ámbitos propios
      assert.ok(resolveAllowedAdminTabsForRole('ADMIN_CALIDAD').includes('equipos_instrumentos'));
      assert.ok(resolveAllowedAdminTabsForRole('ADMIN_PLANTA').includes('jerarquia'));
      assert.ok(resolveAllowedAdminTabsForRole('ADMIN_PLANTA').includes('turnos'));

      // AUDITOR_EXTERNO solo consulta bitácora ISO (cero SSO ni edición)
      assert.deepEqual(Array.from(resolveAllowedAdminTabsForRole('AUDITOR_EXTERNO')), ['audit']);
    });

    it('hidrata BD con las 5 personas de roles por módulo, plantillas N-Up y revisiones en todos los dominios', () => {
      const db = createInitialDatabase();
      ensureOla5ControlPlaneState(db);
      ensureOla5Sprint3State(db);
      ensureOla5Sprint4State(db);
      ensureControlPlaneExecutiveState(db);
      const t = db.tenants['TNT-ELECTRO-01'];
      t.labelTemplates = [];
      ensureOlaC45SeedAndRolesState(db);

      const rolesSeeded = new Set(db.personas.map((p: { rol: string }) => p.rol));
      for (const r of TENANT_MODULE_CONFIG_ROLES) {
        assert.ok(rolesSeeded.has(r), `Falta persona demo con rol ${r}`);
      }
      assert.ok(t.labelTemplates.some((tpl: { id_plantilla: string }) => tpl.id_plantilla === 'TPL-A4-3X7'));
      assert.ok(t.labelTemplates.some((tpl: { id_plantilla: string }) => tpl.id_plantilla === 'TPL-AVERY-3X7'));

      const entityTypesSeeded = new Set(
        (db.revision_ledger as Array<{ entity_type: string }>).map((r) => r.entity_type)
      );
      for (const expectedType of ['ASSET', 'QUALITY_METRIC', 'QUALITY_PROTOCOL', 'CAPA_TICKET', 'TENANT_ACCOUNT', 'COMMERCIAL_ORDER', 'SUPPORT_TICKET', 'CATALOG_ITEM', 'CMS_VERSION']) {
        assert.ok(entityTypesSeeded.has(expectedType), `Falta ejemplo de revision_ledger para ${expectedType}`);
      }
    });
  });
});
