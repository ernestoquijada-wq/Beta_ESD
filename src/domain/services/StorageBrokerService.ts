import type {
  ComplianceVaultRecord,
  ComplianceVaultRecordInput,
  PresignedWormUploadGrant,
  PresignedWormUploadRequest,
  RegulatoryProfile,
  Sha256IntegrityCheckResult,
  TenantStorageConfig,
} from '../contracts/sharedDomain';

/**
 * ============================================================================
 * 🔐 STORAGE BROKER SERVICE — WORM / ALCOA+ & BYOS (AWS S3 / AZURE BLOB)
 * ============================================================================
 * Genera URLs prefirmadas temporales para carga directa al storage BYOS o
 * gestionado con cabeceras de retención inmutable (S3 Object Lock COMPLIANCE /
 * Azure Immutable Blob Locked), calcula retenciones regulatorias determinísticas
 * y verifica integridad bit a bit SHA-256 usando Web Crypto API (portable en
 * Node 22+, AWS Lambda, Edge Workers y Navegadores).
 */

export const REGULATORY_RETENTION_DAYS: Record<RegulatoryProfile, number> = {
  GENERAL_MANUFACTURING: 1095, // 3 años  (ANSI/ESD S20.20 / IEC 61340-5-1)
  AUTOMOTIVE_IATF16949: 2555,  // 7 años  (IATF 16949)
  MEDICAL_ISO13485_P11: 3650,  // 10 años (FDA 21 CFR Part 11 / ISO 13485)
  AEROSPACE_AS9100: 5475,      // 15 años (AS9100D)
};

const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/;
const MAX_RETENTION_DAYS = 7300; // 20 años máximo contractual
const DEFAULT_PRESIGN_TTL_SECONDS = 300; // 5 minutos

export function resolveRegulatoryProfile(config?: Partial<TenantStorageConfig> | null): RegulatoryProfile {
  const raw = config?.regulatory_profile;
  if (
    raw === 'AUTOMOTIVE_IATF16949' ||
    raw === 'MEDICAL_ISO13485_P11' ||
    raw === 'AEROSPACE_AS9100' ||
    raw === 'GENERAL_MANUFACTURING'
  ) {
    return raw;
  }
  return 'GENERAL_MANUFACTURING';
}

export function resolveWormRetentionDays(config?: Partial<TenantStorageConfig> | null): number {
  const profile = resolveRegulatoryProfile(config);
  const minimumDays = REGULATORY_RETENTION_DAYS[profile];
  const requested = typeof config?.worm_retention_days === 'number' && Number.isFinite(config.worm_retention_days)
    ? Math.floor(config.worm_retention_days)
    : minimumDays;
  return Math.min(MAX_RETENTION_DAYS, Math.max(minimumDays, requested));
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBase64(hex: string): string {
  let binary = '';
  for (let i = 0; i < hex.length; i += 2) {
    binary += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
  }
  return btoa(binary);
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function computeSha256Hex(content: Uint8Array | string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API (crypto.subtle) requerida para SHA-256.');
  }
  const encoded = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  const copy = new Uint8Array(encoded.byteLength);
  copy.set(encoded);
  const digest = await subtle.digest('SHA-256', copy.buffer);
  return bytesToHex(new Uint8Array(digest));
}

async function computeHmacSha256Hex(secret: string, value: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API (crypto.subtle) requerida para HMAC-SHA256.');
  }
  const enc = new TextEncoder();
  const key = await subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await subtle.sign('HMAC', key, enc.encode(value));
  return bytesToHex(new Uint8Array(sig));
}

export function isValidSha256Hex(value: string | null | undefined): value is string {
  return typeof value === 'string' && SHA256_HEX_REGEX.test(value.trim().toLowerCase());
}

/**
 * Verificación bit a bit SHA-256 en tiempo constante antes de persistir el
 * puntero y sello criptográfico en la bóveda ALCOA+.
 */
export async function verifyEvidenceSha256(
  clientDeclaredSha256: string,
  actualPayloadOrServerHash: Uint8Array | string,
  options?: { payloadIsAlreadySha256Hex?: boolean }
): Promise<Sha256IntegrityCheckResult> {
  const normalizedExpected = String(clientDeclaredSha256 || '').trim().toLowerCase();
  if (!isValidSha256Hex(normalizedExpected)) {
    return {
      verified: false,
      expected_sha256: normalizedExpected,
      computed_sha256: '',
      error: 'Hash SHA-256 del cliente inválido (debe ser 64 caracteres hexadecimales).',
    };
  }

  const computed =
    options?.payloadIsAlreadySha256Hex && typeof actualPayloadOrServerHash === 'string'
      ? actualPayloadOrServerHash.trim().toLowerCase()
      : await computeSha256Hex(actualPayloadOrServerHash);

  if (!isValidSha256Hex(computed)) {
    return {
      verified: false,
      expected_sha256: normalizedExpected,
      computed_sha256: computed,
      error: 'Hash SHA-256 calculado en servidor inválido.',
    };
  }

  const verified = constantTimeEqualHex(normalizedExpected, computed);
  return verified
    ? { verified: true, expected_sha256: normalizedExpected, computed_sha256: computed }
    : {
        verified: false,
        expected_sha256: normalizedExpected,
        computed_sha256: computed,
        error: 'SHA256_INTEGRITY_MISMATCH: La huella del binario recibido no coincide bit a bit con la declarada por el cliente.',
      };
}

function sanitizePathSegment(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/\\/g, '/')
    .split('/')
    .pop() || 'evidence.bin';
  const safe = cleaned.replace(/[^A-Za-z0-9._-]/g, '_').replace(/\.{2,}/g, '.');
  return safe.length > 0 ? safe.slice(0, 120) : 'evidence.bin';
}

function parseS3BucketUri(uri: string): { bucket: string; prefix: string } {
  const match = /^s3:\/\/([a-z0-9][a-z0-9.-]{1,61}[a-z0-9])(?:\/(.*))?$/i.exec(uri.trim());
  if (!match) {
    throw new Error('WORM_CONFIG_INVALID: storage_bucket_uri para AWS S3 debe usar el formato s3://<bucket>[/prefijo].');
  }
  const bucket = match[1].toLowerCase();
  const prefix = (match[2] || '').replace(/^\/+|\/+$/g, '');
  return { bucket, prefix };
}

function parseAzureBlobUri(uri: string): { origin: string; container: string; prefix: string } {
  let parsed: URL;
  try {
    parsed = new URL(uri.trim());
  } catch {
    throw new Error('WORM_CONFIG_INVALID: storage_bucket_uri para Azure Blob debe ser una URL HTTPS válida.');
  }
  if (parsed.protocol !== 'https:' || !parsed.hostname.toLowerCase().endsWith('.blob.core.windows.net')) {
    throw new Error('WORM_CONFIG_INVALID: Azure Blob BYOS requiere host https://<cuenta>.blob.core.windows.net/<contenedor>.');
  }
  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length === 0) {
    throw new Error('WORM_CONFIG_INVALID: Falta el nombre del contenedor en storage_bucket_uri de Azure Blob.');
  }
  return {
    origin: parsed.origin,
    container: segments[0],
    prefix: segments.slice(1).join('/'),
  };
}

function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(record[k])}`).join(',')}}`;
}

export interface StorageBrokerOptions {
  signingSecret: string;
  managedS3BucketUri?: string;
  awsRegion?: string;
  presignTtlSeconds?: number;
}

export class StorageBrokerService {
  private readonly signingSecret: string;
  private readonly managedS3BucketUri: string;
  private readonly awsRegion: string;
  private readonly presignTtlSeconds: number;

  constructor(options: StorageBrokerOptions) {
    const secret = String(options.signingSecret || '').trim();
    if (secret.length < 16) {
      throw new Error('WORM_CONFIG_INVALID: StorageBrokerService requiere un signingSecret de al menos 16 caracteres.');
    }
    this.signingSecret = secret;
    this.managedS3BucketUri = options.managedS3BucketUri || 's3://esd-control-managed-worm/evidences';
    this.awsRegion = options.awsRegion || 'us-east-1';
    this.presignTtlSeconds = Math.min(
      900,
      Math.max(60, Math.floor(options.presignTtlSeconds ?? DEFAULT_PRESIGN_TTL_SECONDS))
    );
  }

  /**
   * Emite una URL prefirmada temporal de carga directa con cabeceras WORM
   * (S3 Object Lock COMPLIANCE o Azure Immutable Blob Locked) y verificación SHA-256.
   */
  public async createPresignedWormUpload(
    config: TenantStorageConfig,
    req: PresignedWormUploadRequest,
    now: Date = new Date()
  ): Promise<PresignedWormUploadGrant> {
    if (!config.tenant_id || config.tenant_id !== req.tenant_id) {
      throw new Error('WORM_CONFIG_INVALID: Discrepancia de tenant_id entre configuración de custodia y solicitud de carga.');
    }
    if (!req.id_planta || !req.source_entity_id) {
      throw new Error('WORM_CONFIG_INVALID: id_planta y source_entity_id son obligatorios para trazabilidad ALCOA+.');
    }
    if (!Number.isFinite(req.content_length_bytes) || req.content_length_bytes <= 0) {
      throw new Error('WORM_CONFIG_INVALID: content_length_bytes debe ser mayor a 0.');
    }

    const expectedSha256 = String(req.content_sha256 || '').trim().toLowerCase();
    if (config.enforce_sha256_integrity !== false && !isValidSha256Hex(expectedSha256)) {
      throw new Error('SHA256_INTEGRITY_MISMATCH: Se requiere content_sha256 (64 hex) calculado en cliente antes de emitir URL prefirmada.');
    }

    const profile = resolveRegulatoryProfile(config);
    const retentionDays = resolveWormRetentionDays(config);
    const enforceLock = config.enforce_worm_object_lock !== false;

    const retainUntilDate = new Date(now.getTime() + retentionDays * 86_400_000);
    const retainUntilIso = retainUntilDate.toISOString();
    const expiresAtDate = new Date(now.getTime() + this.presignTtlSeconds * 1000);
    const expiresAtIso = expiresAtDate.toISOString();

    const safeFile = sanitizePathSegment(req.file_name);
    const datePrefix = now.toISOString().slice(0, 10);
    const objectKey = `${config.tenant_id}/${req.id_planta}/${req.record_type.toLowerCase()}/${datePrefix}/${req.source_entity_id}_${safeFile}`;
    const sha256Base64 = isValidSha256Hex(expectedSha256) ? hexToBase64(expectedSha256) : '';

    if (config.storage_provider === 'BYOS_AWS_S3' || config.storage_provider === 'MANAGED_S3_KMS') {
      return this.buildS3PresignedGrant({
        config,
        req,
        profile,
        retentionDays,
        enforceLock,
        retainUntilIso,
        expiresAtIso,
        objectKey,
        expectedSha256,
        sha256Base64,
      });
    }

    if (config.storage_provider === 'BYOS_AZURE_BLOB') {
      return this.buildAzureBlobPresignedGrant({
        config,
        req,
        profile,
        retentionDays,
        enforceLock,
        retainUntilDate,
        retainUntilIso,
        expiresAtIso,
        objectKey,
        expectedSha256,
      });
    }

    return this.buildDriveOrSharepointGrant({
      config,
      req,
      profile,
      retentionDays,
      retainUntilIso,
      expiresAtIso,
      objectKey,
      expectedSha256,
    });
  }

  /**
   * Verifica integridad SHA-256 bit a bit, valida motivo de enmienda (si aplica),
   * estampa UTC autoritativo del servidor y sella el hash encadenado de la bóveda ALCOA+.
   */
  public async verifyAndSealVaultRecord(
    input: ComplianceVaultRecordInput,
    options: {
      storageConfig: TenantStorageConfig;
      prevRecordHash: string | null;
      serverObservedEvidenceSha256?: string | null;
      serverNow?: Date;
      recordIdOverride?: string;
    }
  ): Promise<ComplianceVaultRecord> {
    const serverNow = options.serverNow ?? new Date();
    const recordedAtUtc = serverNow.toISOString();
    const profile = resolveRegulatoryProfile(options.storageConfig);
    const retentionDays = resolveWormRetentionDays(options.storageConfig);
    const wormRetainUntil = new Date(serverNow.getTime() + retentionDays * 86_400_000).toISOString();

    if (input.supersedes_record_id) {
      const reason = String(input.amendment_reason || '').trim();
      if (reason.length < 10) {
        throw new Error('AMENDMENT_REASON_REQUIRED: Toda enmienda en bóveda ALCOA+ exige amendment_reason de al menos 10 caracteres.');
      }
    }

    let verifiedSha256: string | null = null;
    if (input.evidence_storage_uri || input.evidence_sha256) {
      if (options.storageConfig.enforce_sha256_integrity !== false) {
        if (!input.evidence_sha256 || !options.serverObservedEvidenceSha256) {
          throw new Error('SHA256_INTEGRITY_MISMATCH: Se requiere hash SHA-256 del cliente y verificación en servidor antes de sellar en bóveda.');
        }
        const check = await verifyEvidenceSha256(
          input.evidence_sha256,
          options.serverObservedEvidenceSha256,
          { payloadIsAlreadySha256Hex: true }
        );
        if (!check.verified) {
          throw new Error(check.error || 'SHA256_INTEGRITY_MISMATCH');
        }
        verifiedSha256 = check.computed_sha256;
      } else {
        verifiedSha256 = input.evidence_sha256 ? input.evidence_sha256.trim().toLowerCase() : null;
      }
    }

    const recordId = options.recordIdOverride || globalThis.crypto.randomUUID();
    const prevHash = options.prevRecordHash ? options.prevRecordHash.trim().toLowerCase() : null;

    const canonicalEnvelope = {
      record_id: recordId,
      tenant_id: input.tenant_id,
      id_planta: input.id_planta,
      record_type: input.record_type,
      source_entity_id: input.source_entity_id,
      asset_id: input.asset_id ?? null,
      instrument_id: input.instrument_id ?? null,
      instrument_cal_valid_until: input.instrument_cal_valid_until ?? null,
      actor_email: input.actor_email.trim().toLowerCase(),
      actor_role: input.actor_role,
      mfa_verified_at_utc: input.mfa_verified_at_utc ?? null,
      mfa_method: input.mfa_method ?? null,
      recorded_at_utc: recordedAtUtc,
      payload_json: input.payload_json,
      evidence_storage_uri: input.evidence_storage_uri ?? null,
      evidence_sha256: verifiedSha256,
      supersedes_record_id: input.supersedes_record_id ?? null,
      amendment_reason: input.amendment_reason ? input.amendment_reason.trim() : null,
      regulatory_profile: profile,
      worm_retain_until: wormRetainUntil,
    };

    const recordHash = await computeSha256Hex(
      `${canonicalStringify(canonicalEnvelope)}|${prevHash || 'GENESIS'}`
    );

    return {
      ...canonicalEnvelope,
      prev_record_hash: prevHash,
      record_hash: recordHash,
      legal_hold: Boolean(input.legal_hold),
      legal_hold_reason: input.legal_hold ? String(input.legal_hold_reason || '').trim() || 'Legal hold activo' : null,
    };
  }

  private async buildS3PresignedGrant(params: {
    config: TenantStorageConfig;
    req: PresignedWormUploadRequest;
    profile: RegulatoryProfile;
    retentionDays: number;
    enforceLock: boolean;
    retainUntilIso: string;
    expiresAtIso: string;
    objectKey: string;
    expectedSha256: string;
    sha256Base64: string;
  }): Promise<PresignedWormUploadGrant> {
    const isByos = params.config.storage_provider === 'BYOS_AWS_S3';
    if (isByos) {
      const roleArn = String(params.config.external_role_arn || '').trim();
      if (!/^arn:aws[a-z-]*:iam::\d{12}:role\/.+/i.test(roleArn)) {
        throw new Error('WORM_CONFIG_INVALID: BYOS_AWS_S3 requiere external_role_arn válido (arn:aws:iam::<account>:role/<name>).');
      }
    }

    const bucketUri = isByos
      ? String(params.config.storage_bucket_uri || '')
      : String(params.config.storage_bucket_uri || this.managedS3BucketUri);
    const { bucket, prefix } = parseS3BucketUri(bucketUri);
    const fullKey = prefix ? `${prefix}/${params.objectKey}` : params.objectKey;

    const requiredHeaders: Record<string, string> = {
      'Content-Type': params.req.content_type,
      'x-amz-checksum-sha256': params.sha256Base64,
      'x-amz-meta-esd-sha256': params.expectedSha256,
      'x-amz-meta-esd-profile': params.profile,
      'x-amz-server-side-encryption': 'aws:kms',
    };
    if (params.config.kms_key_arn) {
      requiredHeaders['x-amz-server-side-encryption-aws-kms-key-id'] = params.config.kms_key_arn;
    }
    if (params.enforceLock) {
      requiredHeaders['x-amz-object-lock-mode'] = 'COMPLIANCE';
      requiredHeaders['x-amz-object-lock-retain-until-date'] = params.retainUntilIso;
    }

    const baseUrl = `https://${bucket}.s3.${this.awsRegion}.amazonaws.com/${fullKey}`;
    const signature = await computeHmacSha256Hex(
      this.signingSecret,
      `PUT|${baseUrl}|${params.expectedSha256}|${params.retainUntilIso}|${params.expiresAtIso}`
    );
    const query = new URLSearchParams({
      'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
      'X-Amz-Expires': String(this.presignTtlSeconds),
      'X-Amz-SignedHeaders': Object.keys(requiredHeaders).map((h) => h.toLowerCase()).sort().join(';'),
      'X-Amz-Signature': signature,
    });

    return {
      upload_url: `${baseUrl}?${query.toString()}`,
      http_method: 'PUT',
      storage_provider: params.config.storage_provider,
      storage_uri: `s3://${bucket}/${fullKey}`,
      object_key: fullKey,
      regulatory_profile: params.profile,
      worm_retention_days: params.retentionDays,
      worm_retain_until_utc: params.retainUntilIso,
      expires_at_utc: params.expiresAtIso,
      required_headers: requiredHeaders,
      expected_sha256: params.expectedSha256,
    };
  }

  private async buildAzureBlobPresignedGrant(params: {
    config: TenantStorageConfig;
    req: PresignedWormUploadRequest;
    profile: RegulatoryProfile;
    retentionDays: number;
    enforceLock: boolean;
    retainUntilDate: Date;
    retainUntilIso: string;
    expiresAtIso: string;
    objectKey: string;
    expectedSha256: string;
  }): Promise<PresignedWormUploadGrant> {
    const { origin, container, prefix } = parseAzureBlobUri(String(params.config.storage_bucket_uri || ''));
    const fullKey = prefix ? `${prefix}/${params.objectKey}` : params.objectKey;

    const requiredHeaders: Record<string, string> = {
      'Content-Type': params.req.content_type,
      'x-ms-blob-type': 'BlockBlob',
      'x-ms-meta-esd_sha256': params.expectedSha256,
      'x-ms-meta-esd_profile': params.profile,
    };
    if (params.enforceLock) {
      requiredHeaders['x-ms-immutability-policy-mode'] = 'Locked';
      requiredHeaders['x-ms-immutability-policy-until-date'] = params.retainUntilDate.toUTCString();
    }

    const baseUrl = `${origin}/${container}/${fullKey}`;
    const sig = await computeHmacSha256Hex(
      this.signingSecret,
      `PUT|${baseUrl}|${params.expectedSha256}|${params.retainUntilIso}|${params.expiresAtIso}`
    );
    const query = new URLSearchParams({
      sv: '2024-11-04',
      sp: 'cw',
      se: params.expiresAtIso,
      sr: 'b',
      sig,
    });

    return {
      upload_url: `${baseUrl}?${query.toString()}`,
      http_method: 'PUT',
      storage_provider: 'BYOS_AZURE_BLOB',
      storage_uri: baseUrl,
      object_key: fullKey,
      regulatory_profile: params.profile,
      worm_retention_days: params.retentionDays,
      worm_retain_until_utc: params.retainUntilIso,
      expires_at_utc: params.expiresAtIso,
      required_headers: requiredHeaders,
      expected_sha256: params.expectedSha256,
    };
  }

  private async buildDriveOrSharepointGrant(params: {
    config: TenantStorageConfig;
    req: PresignedWormUploadRequest;
    profile: RegulatoryProfile;
    retentionDays: number;
    retainUntilIso: string;
    expiresAtIso: string;
    objectKey: string;
    expectedSha256: string;
  }): Promise<PresignedWormUploadGrant> {
    const rootId = String(params.config.external_drive_root_id || '').trim();
    if (!rootId) {
      throw new Error(
        `WORM_CONFIG_INVALID: ${params.config.storage_provider} requiere external_drive_root_id configurado.`
      );
    }
    const baseUrl =
      params.config.storage_provider === 'BYOS_MS_SHAREPOINT'
        ? `https://graph.microsoft.com/v1.0/drives/${encodeURIComponent(rootId)}/root:/${params.objectKey}:/content`
        : `https://www.googleapis.com/upload/drive/v3/files?uploadType=media&parents=${encodeURIComponent(rootId)}`;

    const sig = await computeHmacSha256Hex(
      this.signingSecret,
      `PUT|${baseUrl}|${params.expectedSha256}|${params.expiresAtIso}`
    );
    const sep = baseUrl.includes('?') ? '&' : '?';

    return {
      upload_url: `${baseUrl}${sep}esd_sig=${sig}&esd_exp=${encodeURIComponent(params.expiresAtIso)}`,
      http_method: 'PUT',
      storage_provider: params.config.storage_provider,
      storage_uri: `${params.config.storage_provider.toLowerCase()}://${rootId}/${params.objectKey}`,
      object_key: fullKeyOrFallback(params.objectKey),
      regulatory_profile: params.profile,
      worm_retention_days: params.retentionDays,
      worm_retain_until_utc: params.retainUntilIso,
      expires_at_utc: params.expiresAtIso,
      required_headers: {
        'Content-Type': params.req.content_type,
        'X-ESD-SHA256': params.expectedSha256,
        'X-ESD-WORM-Retain-Until': params.retainUntilIso,
      },
      expected_sha256: params.expectedSha256,
    };
  }
}

function fullKeyOrFallback(key: string): string {
  return key;
}
