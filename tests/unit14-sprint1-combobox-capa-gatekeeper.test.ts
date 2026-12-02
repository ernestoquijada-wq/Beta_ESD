import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  filterSelectOptions,
  findFirstEnabledOptionIndex,
  moveActiveOptionIndex,
  normalizeSearchText,
} from '../frontend-react/src/shared/ui/enterpriseSelectHelpers';
import {
  CAPA_ACTION_TYPE_CATALOG,
  CAPA_ROOT_CAUSE_CATALOG,
  evaluateCapaClosureQuality,
  generateTechnicalCapaDraft,
  getComponentsForAssetCategory,
} from '../src/domain/services/CapaQualityGatekeeperService';

const ROOT = process.cwd();

describe('Unit 14 — Sprint 1 (Ola 4): EnterpriseSelect y Cierre Estructurado CAPA + AI Quality Gatekeeper', () => {
  describe('1. EnterpriseSelect / SearchableCombobox — Búsqueda y Navegación Teclado', () => {
    const sampleOptions = [
      { value: 'ESD-0001', label: 'Estación Soldadura Reflow SMT-01', meta: 'Línea SMT', badge: 'CUMPLE' },
      { value: 'ESD-0002', label: 'Ionizador de Banco SIMCO-03', meta: 'Inspección Óptica', badge: 'FALLA' },
      { value: 'ESD-0003', label: 'Tapete Disipativo Deshabilitado', disabled: true },
    ];

    it('filtra opciones insensible a acentos, mayúsculas y múltiples términos', () => {
      assert.equal(normalizeSearchText('Estación Óptica'), 'estacion optica');
      const res1 = filterSelectOptions(sampleOptions, 'estacion smt');
      assert.deepEqual(res1.map((o) => o.value), ['ESD-0001']);

      const res2 = filterSelectOptions(sampleOptions, 'optica falla');
      assert.deepEqual(res2.map((o) => o.value), ['ESD-0002']);
    });

    it('navega por teclado saltando opciones deshabilitadas y haciendo wrap circular', () => {
      assert.equal(findFirstEnabledOptionIndex(sampleOptions, 'ESD-0002'), 1);
      assert.equal(moveActiveOptionIndex(sampleOptions, 1, 1), 0); // salta índice 2 (disabled) y vuelve a 0
      assert.equal(moveActiveOptionIndex(sampleOptions, 0, -1), 1); // salta índice 2 (disabled) hacia atrás
    });

    it('confirma cero etiquetas <select> nativas en frontend-react/src/', () => {
      const scanDir = (dir: string, out: string[] = []): string[] => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) scanDir(full, out);
          else if (entry.name.endsWith('.tsx')) out.push(full);
        }
        return out;
      };
      const tsxFiles = scanDir(path.join(ROOT, 'frontend-react', 'src'));
      const offenders: string[] = [];
      for (const f of tsxFiles) {
        const raw = fs
          .readFileSync(f, 'utf8')
          .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/\/\/.*$/gm, '');
        if (/<select[\s>]/i.test(raw)) {
          offenders.push(path.relative(ROOT, f));
        }
      }
      assert.deepEqual(offenders, [], `Se encontraron <select> nativos pendientes: ${offenders.join(', ')}`);
    });
  });

  describe('2. Cierre Estructurado CAPA (4 Campos) + AI Quality Gatekeeper', () => {
    it('expone taxonomía oficial (6 causas raíz, 5 acciones y componentes contextuales por activo)', () => {
      assert.equal(CAPA_ROOT_CAUSE_CATALOG.length, 6);
      assert.equal(CAPA_ACTION_TYPE_CATALOG.length, 5);

      const ionComps = getComponentsForAssetCategory('IONIZADOR');
      assert.ok(ionComps.some((c) => c.codigo === 'EMISOR_TUNGSTENO'));

      const stencilComps = getComponentsForAssetCategory('', 'Marco Stencil SMT-02');
      assert.ok(stencilComps.some((c) => c.codigo === 'MARCO_ALUMINIO'));
    });

    it('bloquea cierres genéricos ("Equipo reparado", "Listo") y lecturas fuera de norma S20.20', () => {
      const vague = evaluateCapaClosureQuality({
        causa_raiz_categoria: 'CONEXION_TIERRA',
        componente_afectado: 'CABLE_TIERRA_TAPETE',
        accion_correctiva_tipo: 'REEMPLAZO_PIEZA',
        causa_raiz: 'Equipo reparado',
        acciones_correctivas: 'Listo',
        lectura_post_mantisa: 1.5,
        lectura_post_exponente: 7,
      });
      assert.equal(vague.passed, false);
      assert.ok(vague.issues.length >= 2);
      assert.ok(vague.score < 75);

      const outOfSpec = evaluateCapaClosureQuality({
        causa_raiz_categoria: 'DESGASTE_NATURAL',
        componente_afectado: 'SUPERFICIE_DISIPATIVA',
        accion_correctiva_tipo: 'LIMPIEZA',
        causa_raiz: 'Resistencia punto a tierra degradada por acumulación de residuos aislantes en tapete EPA.',
        acciones_correctivas: 'Se aplicó limpieza técnica con solución ESD certificada y se re-midió RtG.',
        lectura_post_mantisa: 5.0,
        lectura_post_exponente: 10, // > 1e9 Ω -> fuera de norma
      });
      assert.equal(outOfSpec.passed, false);
      assert.equal(outOfSpec.validacion_post_ok, false);
    });

    it('permite redacción técnica auditable en 1 clic que aprueba el AI Quality Gatekeeper', () => {
      const draft = generateTechnicalCapaDraft({
        id_ticket: 'TKT-209',
        id_activo: 'ESD-0003',
        descripcion_activo: 'Ionizador de Banco SIMCO-03',
        tipo_activo: 'IONIZADOR',
        sintoma_inicial: 'Balance de voltaje fuera de ±35V en verificación matutina.',
        causa_raiz_categoria: 'CONTAMINACION_LIMPIEZA',
        componente_afectado: 'EMISOR_TUNGSTENO',
        accion_correctiva_tipo: 'LIMPIEZA',
        medicion_cierre: '1.2 × 10^7 Ω',
        sop_referencia: 'WI-ESD-ION-004',
      });

      assert.equal(draft.ai_assisted_draft, true);
      assert.match(draft.causa_raiz, /EMISOR_TUNGSTENO|agujas \/ emisores de tungsteno/i);
      assert.match(draft.acciones_correctivas, /1\.2 × 10\^7 Ω/);

      const evaluation = evaluateCapaClosureQuality({
        causa_raiz_categoria: 'CONTAMINACION_LIMPIEZA',
        componente_afectado: 'EMISOR_TUNGSTENO',
        accion_correctiva_tipo: 'LIMPIEZA',
        causa_raiz: draft.causa_raiz,
        acciones_correctivas: draft.acciones_correctivas,
        lectura_post_mantisa: 1.2,
        lectura_post_exponente: 7,
      });

      assert.equal(evaluation.passed, true);
      assert.equal(evaluation.validacion_post_ok, true);
      assert.equal(evaluation.score, 100);
      assert.equal(evaluation.medicion_cierre_log10, 7.08);
    });
  });

  describe('3. Integridad de Migración SQL 009', () => {
    it('incluye tablas y políticas FORCE RLS de Triaje, SOPs, RAG 4 Niveles, CAPA estructurado y RUL/MTBF', () => {
      const sql = fs.readFileSync(
        path.join(ROOT, 'database/migrations/009_triaje_sops_rag4_capa_rul_b2b.sql'),
        'utf8'
      );
      assert.match(sql, /require_sso_for_qr_triaje/);
      assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.db_hallazgos_triaje/);
      assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.tenant_sop_documents/);
      assert.match(sql, /CURATED_INDUSTRY_BP/);
      assert.match(sql, /CREATE OR REPLACE FUNCTION public\.search_rag_rrf_v4/);
      assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.cat_componentes_esd/);
      assert.match(sql, /causa_raiz_categoria/);
      assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.db_asset_lifecycle_metrics/);
      assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.db_ordenes_preventivas/);
      assert.match(sql, /motor_comercial/);
    });
  });
});
