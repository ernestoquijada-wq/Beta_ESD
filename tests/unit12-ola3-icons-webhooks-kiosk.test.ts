import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ESD_ASSET_CATEGORIES,
  normalizeEsdAssetCategory,
} from '../frontend-react/src/shared/ui/esdAssetCategories.ts';
import {
  dispatchTenantWebhookEvent,
  maskWebhookSecret,
  sanitizeWebhookForResponse,
  signWebhookPayloadHmac,
  validateWebhookTargetUrl,
} from '../cloud-simulator-api/webhookEngine.mjs';
import {
  classifyFileKind,
  formatDurationMmSs,
  getPrimaryEvidenceUrl,
  normalizeEvidenceConfig,
  summarizeCapturedEvidences,
  validateCloudEvidenceUrl,
} from '../frontend-react/src/features/kiosco/evidenceHelpers.ts';

describe('Unit 12 — Ola 3: Iconografía Lupa/Stencil y Motor Webhooks Salientes (HMAC + SSRF)', () => {
  describe('1. Ampliación del Catálogo Visual (LUPA y STENCIL)', () => {
    it('incluye LUPA y STENCIL dentro de las 10 categorías oficiales de activos ESD', () => {
      assert.equal(ESD_ASSET_CATEGORIES.length, 10);
      assert.ok(ESD_ASSET_CATEGORIES.some((c) => c.id === 'LUPA'));
      assert.ok(ESD_ASSET_CATEGORIES.some((c) => c.id === 'STENCIL'));
    });

    it('normaliza categorías explícitas e infiere LUPA y STENCIL por descripción', () => {
      assert.equal(normalizeEsdAssetCategory('LUPA'), 'LUPA');
      assert.equal(normalizeEsdAssetCategory('MICROSCOPIO'), 'LUPA');
      assert.equal(normalizeEsdAssetCategory('STENCIL'), 'STENCIL');
      assert.equal(normalizeEsdAssetCategory('MARCO_SMT'), 'STENCIL');
      assert.equal(normalizeEsdAssetCategory('', 'Microscopio de Inspección Óptica QA-02'), 'LUPA');
      assert.equal(normalizeEsdAssetCategory('', 'Marco Stencil Impresora de Pasta SMT-03'), 'STENCIL');
    });
  });

  describe('2. Seguridad de Webhooks Salientes (HTTPS, SSRF Guard, HMAC-SHA256 y Enmascarado)', () => {
    it('acepta endpoints HTTPS públicos y bloquea HTTP y destinos privados SSRF', () => {
      assert.equal(validateWebhookTargetUrl('https://erp.electrotech-cliente.com/api/esd-events').valid, true);
      assert.equal(validateWebhookTargetUrl('http://erp.electrotech-cliente.com/api/esd-events').valid, false);
      assert.equal(validateWebhookTargetUrl('https://localhost:4000/hook').valid, false);
      assert.equal(validateWebhookTargetUrl('https://127.0.0.1/hook').valid, false);
      assert.equal(validateWebhookTargetUrl('https://169.254.169.254/latest/meta-data').valid, false);
      assert.equal(validateWebhookTargetUrl('https://10.0.0.15/internal').valid, false);
      assert.equal(validateWebhookTargetUrl('https://192.168.1.50/hook').valid, false);
    });

    it('firma payloads con HMAC-SHA256 determinístico y nunca expone secretos en respuestas', () => {
      const sig1 = signWebhookPayloadHmac('whsec_super_secret_9876', '{"event":"audit.failed"}');
      const sig2 = signWebhookPayloadHmac('whsec_super_secret_9876', '{"event":"audit.failed"}');
      assert.equal(sig1, sig2);
      assert.match(sig1, /^sha256=[0-9a-f]{64}$/);
      assert.equal(maskWebhookSecret('whsec_super_secret_9876'), '••••9876');

      const sanitized = sanitizeWebhookForResponse({
        id_webhook: 'WHK-01',
        nombre: 'ERP',
        target_url: 'https://erp.example.com/hook',
        auth_type: 'HMAC_SHA256',
        auth_secret_raw: 'whsec_super_secret_9876',
        subscribed_events: ['audit.failed'],
        activo: true,
      });
      assert.equal(sanitized.auth_secret_masked, '••••9876');
      assert.equal('auth_secret_raw' in sanitized, false);
    });

    it('despacha solo a webhooks activos suscritos al evento y registra el log de entrega', async () => {
      const tenant = {
        webhooks: [
          {
            id_webhook: 'WHK-FAIL',
            nombre: 'Alertas Falla',
            target_url: 'https://hooks.example.com/fail',
            auth_type: 'HMAC_SHA256',
            auth_secret_raw: 'sec_123456',
            subscribed_events: ['audit.failed', 'capa.created'],
            activo: true,
          },
          {
            id_webhook: 'WHK-PAUSED',
            nombre: 'Pausado',
            target_url: 'https://hooks.example.com/paused',
            auth_type: 'NONE',
            subscribed_events: ['audit.failed'],
            activo: false,
          },
        ],
        webhookDeliveries: [],
      };

      const logs = await dispatchTenantWebhookEvent(
        tenant,
        'audit.failed',
        { id_activo: 'ESD-0003', dictamen: 'FALLA' },
        { dryRun: true }
      );
      assert.equal(logs.length, 1);
      assert.equal(logs[0].id_webhook, 'WHK-FAIL');
      assert.equal(logs[0].delivery_status, 'SUCCESS');
      assert.equal(tenant.webhookDeliveries.length, 1);

      const noMatch = await dispatchTenantWebhookEvent(
        tenant,
        'capa.closed',
        { id_ticket: 'TKT-101' },
        { dryRun: true }
      );
      assert.equal(noMatch.length, 0);
    });
  });

  describe('3. Evidencia Multimedia en Kiosco (Foto/Video en Vivo, Local y Enlace Nube)', () => {
    it('normaliza configuración por defecto y garantiza al menos un canal activo', () => {
      const defaults = normalizeEvidenceConfig();
      assert.equal(defaults.permitir_foto, true);
      assert.equal(defaults.permitir_video, true);
      assert.equal(defaults.permitir_archivo_local, true);
      assert.equal(defaults.permitir_enlace_nube, true);
      assert.equal(defaults.max_archivos, 3);
      assert.equal(defaults.max_video_segundos, 30);

      const clamped = normalizeEvidenceConfig({
        permitir_foto: false,
        permitir_video: false,
        permitir_archivo_local: false,
        permitir_enlace_nube: false,
        max_archivos: 99,
        max_video_segundos: 2,
      });
      assert.equal(clamped.permitir_foto, true);
      assert.equal(clamped.permitir_archivo_local, true);
      assert.equal(clamped.max_archivos, 10);
      assert.equal(clamped.max_video_segundos, 5);
    });

    it('valida enlaces HTTPS de nube (Google Drive, SharePoint, OneDrive) y rechaza HTTP inseguro', () => {
      const okDrive = validateCloudEvidenceUrl('https://drive.google.com/file/d/abc123/view');
      assert.equal(okDrive.valid, true);
      assert.equal(okDrive.label, 'Enlace Google Drive');

      const okSp = validateCloudEvidenceUrl('https://empresa.sharepoint.com/sites/esd/evidencia.mp4');
      assert.equal(okSp.valid, true);
      assert.equal(okSp.label, 'Enlace SharePoint');

      const badHttp = validateCloudEvidenceUrl('http://drive.google.com/file/d/abc');
      assert.equal(badHttp.valid, false);
      assert.equal(validateCloudEvidenceUrl('no-es-url').valid, false);
    });

    it('clasifica tipos de archivo, formatea duración y resume evidencias capturadas', () => {
      assert.equal(classifyFileKind('image/jpeg', 'foto.jpg'), 'PHOTO');
      assert.equal(classifyFileKind('video/webm', 'clip.webm'), 'VIDEO');
      assert.equal(classifyFileKind('application/pdf', 'certificado.pdf'), 'FILE');
      assert.equal(formatDurationMmSs(0), '00:00');
      assert.equal(formatDurationMmSs(65), '01:05');

      const items = [
        {
          id: 'EV-1',
          kind: 'VIDEO' as const,
          source: 'VIDEO_LIVE' as const,
          name: 'video_esd.webm',
          mimeType: 'video/webm',
          url: 'data:video/webm;base64,AAA',
          capturedAt: '2026-12-01T14:00:00Z',
          durationSec: 12,
        },
        {
          id: 'EV-2',
          kind: 'PHOTO' as const,
          source: 'CAMERA_LIVE' as const,
          name: 'foto_esd.jpg',
          mimeType: 'image/jpeg',
          url: 'data:image/jpeg;base64,BBB',
          capturedAt: '2026-12-01T14:00:05Z',
        },
      ];
      assert.equal(summarizeCapturedEvidences(items), '2 evidencias: video_esd.webm, foto_esd.jpg');
      assert.equal(getPrimaryEvidenceUrl(items), 'data:image/jpeg;base64,BBB');
    });
  });
});
