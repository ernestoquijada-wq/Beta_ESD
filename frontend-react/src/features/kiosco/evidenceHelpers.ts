/**
 * Helpers puros para captura, validación y resumen de evidencias multimedia en Kiosco.
 * Sin dependencias DOM/React para pruebas unitarias directas en Node.
 */
import type { QualityEvidenceConfig } from '../../core/types/domain';

export type EvidenceKind = 'PHOTO' | 'VIDEO' | 'FILE' | 'CLOUD_LINK';
export type EvidenceSource = 'CAMERA_LIVE' | 'VIDEO_LIVE' | 'LOCAL_FILE' | 'CLOUD_URL';

export interface CapturedEvidenceItem {
  id: string;
  kind: EvidenceKind;
  source: EvidenceSource;
  name: string;
  mimeType: string;
  url: string;
  capturedAt: string;
  sizeBytes?: number;
  durationSec?: number;
}

export interface NormalizedEvidenceConfig {
  permitir_foto: boolean;
  permitir_video: boolean;
  permitir_archivo_local: boolean;
  permitir_enlace_nube: boolean;
  max_archivos: number;
  max_video_segundos: number;
}

export const DEFAULT_EVIDENCE_CONFIG: NormalizedEvidenceConfig = {
  permitir_foto: true,
  permitir_video: true,
  permitir_archivo_local: true,
  permitir_enlace_nube: true,
  max_archivos: 3,
  max_video_segundos: 30,
};

export function normalizeEvidenceConfig(cfg?: QualityEvidenceConfig): NormalizedEvidenceConfig {
  if (!cfg) return { ...DEFAULT_EVIDENCE_CONFIG };
  const rawMaxFiles = typeof cfg.max_archivos === 'number' && Number.isFinite(cfg.max_archivos)
    ? Math.round(cfg.max_archivos)
    : DEFAULT_EVIDENCE_CONFIG.max_archivos;
  const rawMaxVideo = typeof cfg.max_video_segundos === 'number' && Number.isFinite(cfg.max_video_segundos)
    ? Math.round(cfg.max_video_segundos)
    : DEFAULT_EVIDENCE_CONFIG.max_video_segundos;

  const normalized: NormalizedEvidenceConfig = {
    permitir_foto: cfg.permitir_foto !== false,
    permitir_video: cfg.permitir_video !== false,
    permitir_archivo_local: cfg.permitir_archivo_local !== false,
    permitir_enlace_nube: cfg.permitir_enlace_nube !== false,
    max_archivos: Math.min(10, Math.max(1, rawMaxFiles)),
    max_video_segundos: Math.min(120, Math.max(5, rawMaxVideo)),
  };

  // Garantiza al menos un canal de captura habilitado si todos fueron desmarcados
  if (
    !normalized.permitir_foto &&
    !normalized.permitir_video &&
    !normalized.permitir_archivo_local &&
    !normalized.permitir_enlace_nube
  ) {
    normalized.permitir_foto = true;
    normalized.permitir_archivo_local = true;
  }

  return normalized;
}

export interface CloudUrlValidationResult {
  valid: boolean;
  normalizedUrl: string;
  label: string;
  error?: string;
}

export function validateCloudEvidenceUrl(raw: string): CloudUrlValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, normalizedUrl: '', label: '', error: 'Ingresa un enlace HTTPS válido.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      normalizedUrl: '',
      label: '',
      error: 'URL inválida. Debe iniciar con https:// (ej. Google Drive, SharePoint o OneDrive).',
    };
  }
  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      normalizedUrl: '',
      label: '',
      error: 'Solo se permiten enlaces seguros HTTPS (https://...).',
    };
  }
  const host = parsed.hostname.toLowerCase();
  const provider = host.includes('drive.google.com') || host.includes('docs.google.com')
    ? 'Google Drive'
    : host.includes('sharepoint.com')
      ? 'SharePoint'
      : host.includes('onedrive.live.com') || host.includes('1drv.ms')
        ? 'OneDrive'
        : parsed.hostname;
  return {
    valid: true,
    normalizedUrl: parsed.toString(),
    label: `Enlace ${provider}`,
  };
}

export function classifyFileKind(mimeType: string, fileName: string): EvidenceKind {
  const mime = (mimeType || '').toLowerCase();
  const name = (fileName || '').toLowerCase();
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|heic)$/i.test(name)) {
    return 'PHOTO';
  }
  if (mime.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogg)$/i.test(name)) {
    return 'VIDEO';
  }
  return 'FILE';
}

export function formatDurationMmSs(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatFileSizeShort(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function summarizeCapturedEvidences(items: CapturedEvidenceItem[]): string {
  if (!items.length) return '';
  if (items.length === 1) {
    return items[0].name || items[0].url;
  }
  const names = items.slice(0, 2).map((item) => item.name).join(', ');
  const extra = items.length > 2 ? ` (+${items.length - 2})` : '';
  return `${items.length} evidencias: ${names}${extra}`;
}

export function getPrimaryEvidenceUrl(items: CapturedEvidenceItem[]): string | undefined {
  if (!items.length) return undefined;
  const preferred =
    items.find((i) => i.kind === 'PHOTO') ??
    items.find((i) => i.kind === 'CLOUD_LINK') ??
    items[0];
  return preferred?.url || undefined;
}
