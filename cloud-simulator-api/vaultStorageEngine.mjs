import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VAULT_DIR = path.join(__dirname, '.data', 'vault_storage');

function ensureVaultDir() {
  if (!fs.existsSync(VAULT_DIR)) {
    fs.mkdirSync(VAULT_DIR, { recursive: true });
  }
}

function extensionForMime(mimeType) {
  const m = String(mimeType || '').toLowerCase();
  if (m.includes('png')) return 'png';
  if (m.includes('jpeg') || m.includes('jpg')) return 'jpg';
  if (m.includes('webp')) return 'webp';
  if (m.includes('pdf')) return 'pdf';
  if (m.includes('csv')) return 'csv';
  if (m.includes('json')) return 'json';
  return 'bin';
}

/**
 * Decodifica una cadena Data URL (`data:image/png;base64,...`), base64 puro o texto
 * y la persiste en el directorio de bóveda local WORM con sello SHA-256 real.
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

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const vaultId = `VLT-${sha256.slice(0, 12).toUpperCase()}`;
  const ext = extensionForMime(mimeType);
  const diskName = `${vaultId}.${ext}`;
  const fullPath = path.join(VAULT_DIR, diskName);

  if (!fs.existsSync(fullPath)) {
    fs.writeFileSync(fullPath, buffer);
  }

  const nowIso = new Date().toISOString();
  const record = {
    vault_id: vaultId,
    tenant_id: tenant?.tenant_id || 'GLOBAL',
    file_name: fileName,
    disk_file: diskName,
    mime_type: mimeType,
    size_bytes: buffer.length,
    sha256,
    storage_url: `/v1/vault/${vaultId}`,
    uploaded_by: session?.email || 'usuario@local',
    created_at: nowIso
  };

  db.vaultRecords = Array.isArray(db.vaultRecords) ? db.vaultRecords : [];
  if (!db.vaultRecords.some((r) => r.vault_id === vaultId)) {
    db.vaultRecords.unshift(record);
  }

  return record;
}

export function resolveLocalVaultFile(db, vaultId) {
  const cleanId = String(vaultId || '').replace(/[^A-Za-z0-9_-]/g, '');
  if (!cleanId) return null;
  const meta = (db.vaultRecords || []).find((r) => r.vault_id === cleanId);
  if (!meta) return null;
  const fullPath = path.join(VAULT_DIR, meta.disk_file);
  if (!fs.existsSync(fullPath)) return null;
  return {
    meta,
    buffer: fs.readFileSync(fullPath)
  };
}
