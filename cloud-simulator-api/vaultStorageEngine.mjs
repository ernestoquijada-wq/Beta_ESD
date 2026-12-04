import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VAULT_DIR = path.join(__dirname, '.data', 'vault_storage');
const VAULT_SIG_SECRET = process.env.ESD_VAULT_SIGNING_SECRET || 'esd-local-vault-tenant-hmac-secret-2026';

function getByomMasterKey() {
  const raw = process.env.ESD_BYOM_KMS_KEY || 'esd-cloud-byom-aes256gcm-master-key-2026';
  return crypto.createHash('sha256').update(raw).digest();
}

export function encryptByomSecret(plainText) {
  const clean = String(plainText || '').trim();
  if (!clean) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getByomMasterKey(), iv);
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc-v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function decryptByomSecret(storedValue) {
  const raw = String(storedValue || '').trim();
  if (!raw) return null;
  if (!raw.startsWith('enc-v1:')) {
    if (raw.startsWith('kms-v1:')) return null;
    return raw;
  }
  const parts = raw.split(':');
  if (parts.length !== 4) return null;
  try {
    const iv = Buffer.from(parts[1], 'base64url');
    const tag = Buffer.from(parts[2], 'base64url');
    const ciphertext = Buffer.from(parts[3], 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getByomMasterKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

function ensureVaultDir() {
  if (!fs.existsSync(VAULT_DIR)) {
    fs.mkdirSync(VAULT_DIR, { recursive: true });
  }
}

export function extensionForMime(mimeType) {
  const m = String(mimeType || '').toLowerCase();
  if (m.includes('png')) return 'png';
  if (m.includes('jpeg') || m.includes('jpg')) return 'jpg';
  if (m.includes('webp')) return 'webp';
  if (m.includes('webm')) return 'webm';
  if (m.includes('mp4')) return 'mp4';
  if (m.includes('pdf')) return 'pdf';
  if (m.includes('csv')) return 'csv';
  if (m.includes('json')) return 'json';
  if (m.includes('text/plain') || m.includes('markdown')) return 'txt';
  return 'bin';
}

export function computeVaultTenantSignature(vaultId, tenantId) {
  return crypto
    .createHmac('sha256', VAULT_SIG_SECRET)
    .update(`${String(vaultId || '')}|${String(tenantId || '')}`)
    .digest('hex')
    .slice(0, 32);
}

export function verifyVaultTenantSignature(vaultId, tenantId, providedSig) {
  if (!vaultId || !tenantId || !providedSig) return false;
  const expected = computeVaultTenantSignature(vaultId, tenantId);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(String(providedSig || ''), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Decodifica una cadena Data URL (`data:image/png;base64,...`), base64 puro o texto
 * y la persiste en el directorio de bóveda local WORM con sello SHA-256 real
 * y URL firmada HMAC ligada estrictamente al tenant_id (cierre IDOR multi-tenant).
 */
export function persistEvidenceToLocalVault(db, tenant, session, payload = {}) {
  ensureVaultDir();
  const rawInput = String(payload.base64Data || payload.data_url || payload.content || '').trim();
  const fileName = String(payload.fileName || payload.file_name || 'evidencia.png').trim();
  let mimeType = String(payload.mimeType || payload.mime_type || 'image/png').trim();
  let buffer;

  const dataUrlMatch = rawInput.match(/^data:([^;]+);base64,(.+)$/i);
  if (dataUrlMatch) {
    mimeType = dataUrlMatch[1] || mimeType;
    buffer = Buffer.from(dataUrlMatch[2], 'base64');
  } else if (/^[A-Za-z0-9+/=\s]+$/.test(rawInput) && rawInput.length >= 16) {
    buffer = Buffer.from(rawInput.replace(/\s+/g, ''), 'base64');
  } else {
    buffer = Buffer.from(rawInput || fileName, 'utf8');
  }

  const tenantId = tenant?.tenant_id || 'GLOBAL';
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const tenantHashPrefix = crypto
    .createHash('sha256')
    .update(`${tenantId}|${sha256}`)
    .digest('hex')
    .slice(0, 12)
    .toUpperCase();
  const vaultId = `VLT-${tenantHashPrefix}`;
  const ext = extensionForMime(mimeType);
  const diskName = `${vaultId}.${ext}`;
  const fullPath = path.join(VAULT_DIR, diskName);

  if (!fs.existsSync(fullPath)) {
    fs.writeFileSync(fullPath, buffer);
  }

  const sig = computeVaultTenantSignature(vaultId, tenantId);
  const nowIso = new Date().toISOString();
  const record = {
    vault_id: vaultId,
    tenant_id: tenantId,
    file_name: fileName,
    disk_file: diskName,
    mime_type: mimeType,
    size_bytes: buffer.length,
    sha256,
    storage_url: `/v1/vault/${vaultId}?tenant=${encodeURIComponent(tenantId)}&sig=${sig}`,
    uploaded_by: session?.email || 'usuario@local',
    created_at: nowIso,
  };

  db.vaultRecords = Array.isArray(db.vaultRecords) ? db.vaultRecords : [];
  if (!db.vaultRecords.some((r) => r.vault_id === vaultId && r.tenant_id === tenantId)) {
    db.vaultRecords.unshift(record);
  }

  return record;
}

/**
 * Resuelve un archivo del Vault validando pertenencia estricta al tenant cuando
 * se provee `expectedTenantId` (evita fuga IDOR entre empresas).
 */
export function resolveLocalVaultFile(db, vaultId, options = {}) {
  const cleanId = String(vaultId || '').replace(/[^A-Za-z0-9_-]/g, '');
  if (!cleanId) return null;
  const meta = (db.vaultRecords || []).find((r) => r.vault_id === cleanId);
  if (!meta) return null;

  const expectedTenantId = options?.expectedTenantId ? String(options.expectedTenantId).trim() : null;
  const allowGlobalOwner = options?.allowGlobalOwner === true;
  if (expectedTenantId && !allowGlobalOwner && meta.tenant_id !== expectedTenantId) {
    return {
      forbidden: true,
      code: 'VAULT_TENANT_ISOLATION_DENIED',
      error: `Acceso denegado a bóveda WORM: el archivo pertenece a otro tenant.`,
    };
  }

  const fullPath = path.join(VAULT_DIR, meta.disk_file);
  if (!fs.existsSync(fullPath)) return null;
  return {
    meta,
    buffer: fs.readFileSync(fullPath),
  };
}
