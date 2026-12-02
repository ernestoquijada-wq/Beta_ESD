import type {
  TriajeFindingReason,
  TriajePolicyConfig,
  TriajeReportSubmissionPayload,
} from '../contracts/sharedDomain';

/**
 * ============================================================================
 * 🏷️ TRIAJE QR SERVICE — HMAC SIGNING, HYBRID SSO POLICY & ANTI-SPAM LIMITER
 * ============================================================================
 * Isomórfico (Web Crypto API — sin `node:crypto` ni `Buffer`):
 * - Firma y valida enlaces QR `/report?asset=ESD-XXXX&t=<HMAC>` (sin login).
 * - Aplica la política híbrida por tenant (`require_sso_for_qr_report`).
 * - Controla rate-limiting deslizante anti-spam para el endpoint público.
 */

export interface TriajeReasonOption {
  value: TriajeFindingReason;
  label: string;
  description: string;
  badge: string;
}

export const TRIAJE_REASON_CATALOG: ReadonlyArray<TriajeReasonOption> = [
  {
    value: 'EXTRAVIADO_FUERA_DE_ZONA',
    label: 'Activo extraviado / fuera de zona EPA',
    description: 'El equipo fue hallado en otra área, línea o pasillo fuera de su ubicación asignada.',
    badge: 'EN TRÁNSITO',
  },
  {
    value: 'DANO_FISICO',
    label: 'Daño físico visible (cable, broche, carcasa)',
    description: 'Se observa rotura mecánica, cable pelado, broche suelto o deterioro evidente.',
    badge: 'DAÑO FÍSICO',
  },
  {
    value: 'FALLA_OPERATIVA',
    label: 'Falla operativa o alarma encendida',
    description: 'El equipo emite alarma audible/visual, no enciende o muestra lectura anómala.',
    badge: 'FALLA ACTIVA',
  },
];

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function constantTimeEqualHex(a: string, b: string): boolean {
  const cleanA = String(a || '').trim().toLowerCase();
  const cleanB = String(b || '').trim().toLowerCase();
  if (!cleanA || cleanA.length !== cleanB.length) return false;
  let diff = 0;
  for (let i = 0; i < cleanA.length; i++) {
    diff |= cleanA.charCodeAt(i) ^ cleanB.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Genera un token HMAC-SHA256 compacto (20 hex chars = 80 bits) para el QR de triaje.
 */
export async function computeQrTriajeHmac(
  tenantId: string,
  assetId: string,
  secret: string
): Promise<string> {
  const cleanTenant = String(tenantId || '').trim().toUpperCase();
  const cleanAsset = String(assetId || '').trim().toUpperCase();
  const cleanSecret = String(secret || '').trim();
  if (!cleanTenant || !cleanAsset || !cleanSecret) {
    throw new Error('tenantId, assetId y secret son obligatorios para firmar el QR.');
  }

  const enc = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(cleanSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await globalThis.crypto.subtle.sign(
    'HMAC',
    key,
    enc.encode(`TRIAJE_QR_V1|${cleanTenant}|${cleanAsset}`)
  );
  return bytesToHex(new Uint8Array(sig)).slice(0, 20);
}

export async function verifyQrTriajeHmac(
  tenantId: string,
  assetId: string,
  providedToken: string | null | undefined,
  secret: string
): Promise<boolean> {
  const token = String(providedToken || '').trim();
  if (!token || token.length < 16) return false;
  try {
    const expected = await computeQrTriajeHmac(tenantId, assetId, secret);
    return constantTimeEqualHex(expected, token);
  } catch {
    return false;
  }
}

export interface TriajeAccessDecision {
  allowed: boolean;
  origin?: 'QR_HMAC_PUBLIC' | 'SSO_CORPORATIVO';
  errorCode?: 'SSO_REQUIRED_BY_TENANT_POLICY' | 'INVALID_OR_MISSING_QR_HMAC';
  message?: string;
}

/**
 * Política híbrida aprobada:
 * - Por defecto (`require_sso_for_qr_report = false`): permite QR firmado HMAC sin login o sesión SSO.
 * - Con InfoSec estricto (`require_sso_for_qr_report = true`): exige sesión SSO corporativa activa.
 */
export function evaluateTriajeAccessPolicy(params: {
  policy: Pick<TriajePolicyConfig, 'require_sso_for_qr_report'>;
  hasValidSsoSession: boolean;
  hmacValid: boolean;
}): TriajeAccessDecision {
  if (params.policy.require_sso_for_qr_report) {
    if (params.hasValidSsoSession) {
      return { allowed: true, origin: 'SSO_CORPORATIVO' };
    }
    return {
      allowed: false,
      errorCode: 'SSO_REQUIRED_BY_TENANT_POLICY',
      message:
        'Esta organización exige sesión SSO corporativa activa para reportar hallazgos por QR.',
    };
  }

  if (params.hasValidSsoSession) {
    return { allowed: true, origin: 'SSO_CORPORATIVO' };
  }
  if (params.hmacValid) {
    return { allowed: true, origin: 'QR_HMAC_PUBLIC' };
  }
  return {
    allowed: false,
    errorCode: 'INVALID_OR_MISSING_QR_HMAC',
    message: 'Firma criptográfica del QR ausente o inválida. Escanea nuevamente la etiqueta oficial.',
  };
}

export interface TriajeRateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  prunedTimestamps: number[];
}

/**
 * Ventana deslizante anti-spam para proteger `/report` (por defecto 10 minutos).
 */
export function evaluateTriajeRateLimit(
  priorTimestampsMs: readonly number[],
  nowMs: number,
  options?: { windowMs?: number; maxRequests?: number }
): TriajeRateLimitResult {
  const windowMs = Math.max(10_000, options?.windowMs ?? 10 * 60 * 1000);
  const maxRequests = Math.max(1, options?.maxRequests ?? 5);
  const cutoff = nowMs - windowMs;
  const active = priorTimestampsMs.filter((ts) => Number.isFinite(ts) && ts > cutoff);

  if (active.length >= maxRequests) {
    const oldest = Math.min(...active);
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
      prunedTimestamps: active,
    };
  }

  const next = [...active, nowMs];
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - next.length),
    retryAfterSeconds: 0,
    prunedTimestamps: next,
  };
}

export function validateTriajeSubmission(payload: TriajeReportSubmissionPayload): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (!String(payload.id_activo || '').trim()) {
    errors.push('El identificador del activo (id_activo) es obligatorio.');
  }
  const validReasons: TriajeFindingReason[] = [
    'EXTRAVIADO_FUERA_DE_ZONA',
    'DANO_FISICO',
    'FALLA_OPERATIVA',
  ];
  if (!validReasons.includes(payload.motivo)) {
    errors.push('Selecciona un motivo válido de hallazgo.');
  }
  if (String(payload.ubicacion_encontrada || '').trim().length < 3) {
    errors.push('Indica la ubicación física donde fue encontrado el activo (mín. 3 caracteres).');
  }
  if (String(payload.reportado_por_nombre || '').trim().length < 2) {
    errors.push('Indica tu nombre o número de empleado para trazabilidad del hallazgo.');
  }
  return { valid: errors.length === 0, errors };
}
