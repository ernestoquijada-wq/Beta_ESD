import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeNextAtomicAssetId,
  createDefaultLabelTemplates,
} from '../cloud-simulator-api/scheduleHelpers.mjs';
import {
  buildKioskDeepLink,
  composeLabelCardHtml,
  DEFAULT_LABEL_TEMPLATES,
  getPaperPresetDimensions,
  interpolateLabelTemplate,
  type LabelAssetData,
} from '../frontend-react/src/features/estructura/labelTemplateHelpers.ts';

const SAMPLE_ASSET: LabelAssetData = {
  id_activo: 'ESD-0007',
  descripcion: 'Estación Cautín SMT-07',
  tipo_activo: 'CAUTIN',
  planta: 'Planta Guadalajara',
  area_epa: 'Línea SMT Alta Velocidad',
  protocolo: 'Verificación Inicio de Turno EPA (S20.20)',
  proxima_auditoria: '2026-12-08',
  nombre_empresa: 'ElectroTech EPA Operations',
  logo_empresa: 'https://cdn.example.com/logo.png',
};

describe('Unit 11 — Ola 2: Consecutivo Atómico, Multi-Simbología QR/Code128 y Plantillas', () => {
  describe('1. Autogeneración de Folio Consecutivo Atómico (ESD-XXXX)', () => {
    it('nunca colisiona aunque se hayan eliminado activos intermedios', () => {
      const activos = [
        { id_activo: 'ESD-0001' },
        { id_activo: 'ESD-0005' },
        { id_activo: 'ESD-0009' },
      ];
      // Aunque length=3, el consecutivo debe ser ESD-0010 (nunca ESD-0004)
      const seq1 = computeNextAtomicAssetId(activos, 0);
      assert.equal(seq1.nextId, 'ESD-0010');
      assert.equal(seq1.nextNum, 10);

      // Si el contador secuencial del servidor ya iba en 14, respeta 15
      const seq2 = computeNextAtomicAssetId(activos, 14);
      assert.equal(seq2.nextId, 'ESD-0015');
    });
  });

  describe('2. Deep-Link Kiosco y Variables Dinámicas de Plantilla', () => {
    it('construye Deep-Link exacto hacia Kiosco para escaneo QR', () => {
      const url = buildKioskDeepLink('esd-0007', 'https://esd.electrotech-ems.com/app?old=1');
      assert.equal(url, 'https://esd.electrotech-ems.com/app?module=kiosco&asset=ESD-0007');
    });

    it('interpola todas las variables dinámicas {{...}} sin dejar tokens crudos', () => {
      const text = interpolateLabelTemplate(
        '{{nombre_empresa}} | {{id_activo}} | {{descripcion}} | {{area_epa}} | {{tipo_activo}} | {{protocolo}}',
        SAMPLE_ASSET
      );
      assert.ok(text.includes('ElectroTech EPA Operations'));
      assert.ok(text.includes('ESD-0007'));
      assert.ok(text.includes('Estación Cautín SMT-07'));
      assert.ok(text.includes('Línea SMT Alta Velocidad'));
      assert.ok(text.includes('Cautín'));
      assert.ok(!text.includes('{{'));
    });
  });

  describe('3. Plantillas Base (3 formatos) y Renderizado Multi-Simbología (QR / Code 128 / Híbrido)', () => {
    it('provee las 3 plantillas por defecto sincronizadas entre Frontend y Backend', () => {
      const serverTpls = createDefaultLabelTemplates();
      assert.equal(DEFAULT_LABEL_TEMPLATES.length, 3);
      assert.equal(serverTpls.length, 3);
      assert.deepEqual(
        DEFAULT_LABEL_TEMPLATES.map((t) => t.tipo_papel),
        ['TERMICA_50x25', 'TERMICA_100x50', 'CARTA_GRID']
      );
      assert.deepEqual(getPaperPresetDimensions('CARTA_GRID'), {
        ancho_mm: 95,
        alto_mm: 48,
        columnas_hoja: 2,
        filas_hoja: 5,
      });
    });

    it('genera HTML vectorial diferenciado para modos QR, CODE128 e HYBRID', () => {
      const baseTpl = DEFAULT_LABEL_TEMPLATES[1]; // 100x50 mm
      const mockSvgs = {
        qrSvg: '<svg data-kind="qr" viewBox="0 0 21 21"><rect width="21" height="21"/></svg>',
        barcodeSvg: '<svg data-kind="code128" viewBox="0 0 180 40"><rect width="180" height="40"/></svg>',
      };

      const htmlQr = composeLabelCardHtml(SAMPLE_ASSET, { ...baseTpl, simbologia: 'QR' }, mockSvgs);
      const html128 = composeLabelCardHtml(SAMPLE_ASSET, { ...baseTpl, simbologia: 'CODE128' }, mockSvgs);
      const htmlHybrid = composeLabelCardHtml(SAMPLE_ASSET, { ...baseTpl, simbologia: 'HYBRID' }, mockSvgs);

      assert.ok(htmlQr.includes('data-kind="qr"'), 'QR debe incluir SVG QR');
      assert.ok(!htmlQr.includes('data-kind="code128"'), 'QR puro no debe incluir barras 128');
      assert.ok(html128.includes('data-kind="code128"'), 'CODE128 debe incluir SVG Code 128');
      assert.ok(!html128.includes('data-kind="qr"'), 'CODE128 puro no debe incluir QR');
      assert.ok(htmlHybrid.includes('data-kind="qr"') && htmlHybrid.includes('data-kind="code128"'), 'HYBRID debe incluir ambos SVGs');
    });
  });
});
