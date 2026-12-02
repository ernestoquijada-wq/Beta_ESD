import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  computeSha256Hex,
  REGULATORY_RETENTION_DAYS,
  resolveWormRetentionDays,
  StorageBrokerService,
  verifyEvidenceSha256,
} from '../src/domain/services/StorageBrokerService';
import {
  assertInstrumentCalibrationValid,
  assertStepUpMfaForCriticalAction,
  ComplianceInterlockViolation,
  evaluateAuditSubmissionInterlocks,
  evaluateCriticalClosureInterlocks,
  stampTrustedServerUtc,
} from '../src/domain/services/ComplianceInterlocksService';
import type { TenantStorageConfig } from '../src/domain/contracts/sharedDomain';

const ROOT = process.cwd();

describe('Unit 13 — Cumplimiento Normativo WORM/ALCOA+, BYOS (S3/Azure) e Interlocks', () => {
  const fixedNow = new Date('2026-12-01T18:00:00.000Z');
  const broker = new StorageBrokerService({
    signingSecret: 'unit13-super-secret-worm-broker-key-2026',
    awsRegion: 'us-east-1',
  });

  describe('1. Integridad estructural de Migración SQL 008', () => {
    const sqlPath = path.join(
      ROOT,
      'database/migrations/008_compliance_worm_byos_and_audit_immutability.sql'
    );
    const sql = fs.readFileSync(sqlPath, 'utf8');

    it('extiende saas_control.tenant_storage_configs con BYOS S3/Azure y perfiles regulatorios', () => {
      assert.match(sql, /BYOS_AWS_S3/);
      assert.match(sql, /BYOS_AZURE_BLOB/);
      assert.match(sql, /external_role_arn/);
      assert.match(sql, /storage_bucket_uri/);
      assert.match(sql, /GENERAL_MANUFACTURING/);
      assert.match(sql, /AUTOMOTIVE_IATF16949/);
      assert.match(sql, /MEDICAL_ISO13485_P11/);
      assert.match(sql, /AEROSPACE_AS9100/);
      assert.match(sql, /worm_retention_days/);
      assert.match(sql, /enforce_worm_object_lock/);
      assert.match(sql, /require_step_up_mfa_on_capa/);
    });

    it('define bóveda inmutable ALCOA+ con FORCE RLS, encadenamiento, enmiendas y trigger BEFORE UPDATE OR DELETE', () => {
      assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.esd_compliance_records_vault/);
      assert.match(sql, /ALTER TABLE public\.esd_compliance_records_vault FORCE ROW LEVEL SECURITY/);
      assert.match(sql, /prev_record_hash/);
      assert.match(sql, /record_hash/);
      assert.match(sql, /supersedes_record_id/);
      assert.match(sql, /amendment_reason/);
      assert.match(sql, /legal_hold/);
      assert.match(sql, /worm_retain_until/);
      assert.match(sql, /BEFORE UPDATE OR DELETE ON public\.esd_compliance_records_vault/);
      assert.match(sql, /NEW\.recorded_at_utc := NOW\(\)/);
    });
  });

  describe('2. StorageBrokerService — Retención WORM, BYOS S3/Azure y SHA-256 bit a bit', () => {
    it('calcula retención regulatoria automática (3, 7, 10 y 15 años) y nunca permite reducir por debajo del mínimo', () => {
      assert.equal(REGULATORY_RETENTION_DAYS.GENERAL_MANUFACTURING, 1095);
      assert.equal(REGULATORY_RETENTION_DAYS.AUTOMOTIVE_IATF16949, 2555);
      assert.equal(REGULATORY_RETENTION_DAYS.MEDICAL_ISO13485_P11, 3650);
      assert.equal(REGULATORY_RETENTION_DAYS.AEROSPACE_AS9100, 5475);

      assert.equal(
        resolveWormRetentionDays({ regulatory_profile: 'AEROSPACE_AS9100', worm_retention_days: 365 }),
        5475
      );
      assert.equal(
        resolveWormRetentionDays({ regulatory_profile: 'MEDICAL_ISO13485_P11', worm_retention_days: 4000 }),
        4000
      );
    });

    it('genera URL prefirmada para BYOS_AWS_S3 con S3 Object Lock COMPLIANCE y KMS', async () => {
      const s3Config: TenantStorageConfig = {
        tenant_id: 'TNT-MED-01',
        storage_provider: 'BYOS_AWS_S3',
        storage_bucket_uri: 's3://medtech-esd-worm-prod/fda-records',
        external_role_arn: 'arn:aws:iam::123456789012:role/EsdControlByosWriterRole',
        kms_key_arn: 'arn:aws:kms:us-east-1:123456789012:key/med-cmk-01',
        regulatory_profile: 'MEDICAL_ISO13485_P11',
        enforce_worm_object_lock: true,
        enforce_sha256_integrity: true,
      };
      const fileHash = await computeSha256Hex('evidencia-auditoria-esd-s2020-binario');
      const grant = await broker.createPresignedWormUpload(
        s3Config,
        {
          tenant_id: 'TNT-MED-01',
          id_planta: 'PLT-GDL-01',
          source_entity_id: 'AUD-9001',
          record_type: 'ESD_AUDIT',
          file_name: '../../foto_estacion_01.jpg',
          content_type: 'image/jpeg',
          content_length_bytes: 245000,
          content_sha256: fileHash,
        },
        fixedNow
      );

      assert.equal(grant.http_method, 'PUT');
      assert.equal(grant.worm_retention_days, 3650);
      assert.equal(grant.required_headers['x-amz-object-lock-mode'], 'COMPLIANCE');
      assert.equal(grant.required_headers['x-amz-object-lock-retain-until-date'], grant.worm_retain_until_utc);
      assert.equal(grant.required_headers['x-amz-server-side-encryption'], 'aws:kms');
      assert.equal(
        grant.required_headers['x-amz-server-side-encryption-aws-kms-key-id'],
        'arn:aws:kms:us-east-1:123456789012:key/med-cmk-01'
      );
      assert.doesNotMatch(grant.object_key, /\.\./);
      assert.match(grant.upload_url, /X-Amz-Signature=[0-9a-f]{64}/);
    });

    it('genera URL prefirmada para BYOS_AZURE_BLOB con cabeceras de Inmutabilidad Locked (AS9100D 15 años)', async () => {
      const azureConfig: TenantStorageConfig = {
        tenant_id: 'TNT-AERO-01',
        storage_provider: 'BYOS_AZURE_BLOB',
        storage_bucket_uri: 'https://aerocorpstorage.blob.core.windows.net/esd-worm/as9100',
        regulatory_profile: 'AEROSPACE_AS9100',
        enforce_worm_object_lock: true,
        enforce_sha256_integrity: true,
      };
      const fileHash = await computeSha256Hex('certificado-calibracion-ionizador');
      const grant = await broker.createPresignedWormUpload(
        azureConfig,
        {
          tenant_id: 'TNT-AERO-01',
          id_planta: 'PLT-QRO-01',
          source_entity_id: 'CAPA-77',
          record_type: 'CAPA_CLOSURE',
          file_name: 'evidencia_capa.pdf',
          content_type: 'application/pdf',
          content_length_bytes: 512000,
          content_sha256: fileHash,
        },
        fixedNow
      );

      assert.equal(grant.worm_retention_days, 5475);
      assert.equal(grant.required_headers['x-ms-blob-type'], 'BlockBlob');
      assert.equal(grant.required_headers['x-ms-immutability-policy-mode'], 'Locked');
      assert.ok(grant.required_headers['x-ms-immutability-policy-until-date']);
      assert.equal(grant.required_headers['x-ms-meta-esd_sha256'], fileHash);
    });

    it('verifica integridad SHA-256 bit a bit y sella cadena criptográfica ALCOA+ con enmienda obligatoria', async () => {
      const raw = 'lectura=2.4e7|activo=ESD-0001';
      const validHash = await computeSha256Hex(raw);
      assert.equal((await verifyEvidenceSha256(validHash, raw)).verified, true);
      assert.equal((await verifyEvidenceSha256(validHash, `${raw}!`)).verified, false);

      const autoConfig: TenantStorageConfig = {
        tenant_id: 'TNT-AUTO-01',
        storage_provider: 'MANAGED_S3_KMS',
        regulatory_profile: 'AUTOMOTIVE_IATF16949',
        enforce_sha256_integrity: true,
      };

      const rec1 = await broker.verifyAndSealVaultRecord(
        {
          tenant_id: 'TNT-AUTO-01',
          id_planta: 'PLT-MTY-01',
          record_type: 'ESD_AUDIT',
          source_entity_id: 'AUD-100',
          actor_email: 'auditor@auto.com',
          actor_role: 'AUDITOR',
          payload_json: { valor_log10: 7.38, dictamen: 'CUMPLE' },
          evidence_storage_uri: 's3://esd-control-managed-worm/evidences/a.jpg',
          evidence_sha256: validHash,
        },
        {
          storageConfig: autoConfig,
          prevRecordHash: null,
          serverObservedEvidenceSha256: validHash,
          serverNow: fixedNow,
        }
      );

      assert.match(rec1.record_hash, /^[0-9a-f]{64}$/);
      assert.equal(rec1.prev_record_hash, null);
      assert.equal(rec1.recorded_at_utc, fixedNow.toISOString());

      // Rechaza si el servidor observa un SHA-256 alterado
      const tamperedHash = await computeSha256Hex('tampered');
      await assert.rejects(async () => {
        await broker.verifyAndSealVaultRecord(
          {
            tenant_id: 'TNT-AUTO-01',
            id_planta: 'PLT-MTY-01',
            record_type: 'ESD_AUDIT',
            source_entity_id: 'AUD-101',
            actor_email: 'auditor@auto.com',
            actor_role: 'AUDITOR',
            payload_json: {},
            evidence_storage_uri: 's3://bucket/b.jpg',
            evidence_sha256: validHash,
          },
          {
            storageConfig: autoConfig,
            prevRecordHash: rec1.record_hash,
            serverObservedEvidenceSha256: tamperedHash,
            serverNow: fixedNow,
          }
        );
      }, /SHA256_INTEGRITY_MISMATCH/);

      // Rechaza enmienda sin amendment_reason válido
      await assert.rejects(async () => {
        await broker.verifyAndSealVaultRecord(
          {
            tenant_id: 'TNT-AUTO-01',
            id_planta: 'PLT-MTY-01',
            record_type: 'AMENDMENT',
            source_entity_id: 'AUD-100',
            actor_email: 'sup@auto.com',
            actor_role: 'SUPERVISOR',
            payload_json: { correccion: true },
            supersedes_record_id: rec1.record_id,
            amendment_reason: 'corto',
          },
          {
            storageConfig: autoConfig,
            prevRecordHash: rec1.record_hash,
            serverNow: fixedNow,
          }
        );
      }, /AMENDMENT_REASON_REQUIRED/);
    });
  });

  describe('3. ComplianceInterlocksService — Calibración, UTC Servidor y Step-Up MFA', () => {
    it('bloquea auditoría/verificación cuando instrument_cal_valid_until <= NOW()', () => {
      assert.throws(
        () =>
          assertInstrumentCalibrationValid(
            {
              instrument_id: 'MEG-FLUKE-04',
              instrument_cal_valid_until: '2026-12-01T18:00:00.000Z', // exactamente igual a serverNow -> vencido
            },
            fixedNow
          ),
        (err: unknown) =>
          err instanceof ComplianceInterlockViolation && err.code === 'CALIBRATION_EXPIRED'
      );

      const ok = assertInstrumentCalibrationValid(
        {
          instrument_id: 'MEG-FLUKE-04',
          instrument_cal_valid_until: '2027-06-01T00:00:00.000Z',
        },
        fixedNow
      );
      assert.equal(ok.instrument_id, 'MEG-FLUKE-04');
    });

    it('ignora la hora enviada por el cliente y estampa siempre UTC del servidor con alerta de desfase', () => {
      const stamped = stampTrustedServerUtc('2025-01-01T00:00:00.000Z', fixedNow);
      assert.equal(stamped.recorded_at_utc, '2026-12-01T18:00:00.000Z');
      assert.equal(stamped.clock_skew_warning, true);
      assert.ok((stamped.clock_skew_seconds ?? 0) < -300);

      const auditEval = evaluateAuditSubmissionInterlocks({
        storageConfig: { regulatory_profile: 'MEDICAL_ISO13485_P11' },
        calibration: {
          instrument_id: 'ACL-800-09',
          instrument_cal_valid_until: '2027-03-01T00:00:00.000Z',
        },
        clientClaimedTimestamp: '2099-01-01T00:00:00.000Z',
        serverNow: fixedNow,
      });
      assert.equal(auditEval.timestamp.recorded_at_utc, fixedNow.toISOString());
    });

    it('exige Step-Up MFA fuerte y reciente en cierres CAPA / enmiendas bajo perfiles Médica y Aeroespacial', () => {
      const medConfig: TenantStorageConfig = {
        tenant_id: 'TNT-MED-01',
        storage_provider: 'BYOS_AWS_S3',
        regulatory_profile: 'MEDICAL_ISO13485_P11',
        require_step_up_mfa_on_capa: true,
        enforce_sha256_integrity: true,
      };

      // Sin MFA -> bloqueado
      assert.throws(
        () => assertStepUpMfaForCriticalAction(medConfig, null, 'CAPA_CLOSURE', fixedNow),
        (err: unknown) =>
          err instanceof ComplianceInterlockViolation && err.code === 'STEP_UP_MFA_REQUIRED'
      );

      // MFA vencido (> 300s) -> bloqueado
      assert.throws(
        () =>
          assertStepUpMfaForCriticalAction(
            medConfig,
            { verified: true, method: 'TOTP', verified_at_utc: '2026-12-01T17:50:00.000Z' },
            'CAPA_CLOSURE',
            fixedNow
          ),
        (err: unknown) =>
          err instanceof ComplianceInterlockViolation && err.code === 'STEP_UP_MFA_EXPIRED'
      );

      // Método débil -> bloqueado
      assert.throws(
        () =>
          assertStepUpMfaForCriticalAction(
            medConfig,
            { verified: true, method: 'EMAIL_LINK', verified_at_utc: '2026-12-01T17:59:00.000Z' },
            'CAPA_CLOSURE',
            fixedNow
          ),
        (err: unknown) =>
          err instanceof ComplianceInterlockViolation && err.code === 'STEP_UP_MFA_WEAK_METHOD'
      );

      // MFA reciente (90s) con WEBAUTHN -> aprobado
      const res = evaluateCriticalClosureInterlocks({
        storageConfig: medConfig,
        action: 'RECORD_AMENDMENT',
        amendmentReason: 'Corrección de número de serie de instrumento verificado por QA.',
        mfa: {
          verified: true,
          method: 'WEBAUTHN',
          verified_at_utc: '2026-12-01T17:58:30.000Z',
        },
        serverNow: fixedNow,
      });
      assert.equal(res.mfa_enforced, true);
      assert.equal(res.mfa_method, 'WEBAUTHN');
      assert.equal(res.timestamp.recorded_at_utc, fixedNow.toISOString());
    });
  });
});
