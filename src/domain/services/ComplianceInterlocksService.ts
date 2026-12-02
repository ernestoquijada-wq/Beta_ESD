import type {
  CalibrationInterlockInput,
  ComplianceInterlockError,
  StepUpMfaEvidence,
  StrongMfaMethod,
  TenantStorageConfig,
  TrustedServerTimestamp,
} from '../contracts/sharedDomain';
import { resolveRegulatoryProfile } from './StorageBrokerService';

/**
 * ============================================================================
 * 🛡️ COMPLIANCE INTERLOCKS SERVICE (ANSI/ESD S20.20 · FDA 21 CFR PART 11 · AS9100D)
 * ============================================================================
 * Middleware / Guardias Fail-Closed de cumplimiento normativo en servidor:
 *  1. Bloqueo por calibración vencida de instrumentos de medición.
 *  2. Sellado de tiempo confiable UTC en servidor (ignora reloj del cliente).
 *  3. Step-Up MFA obligatorio en cierres CAPA y enmiendas bajo perfiles regulados.
 */

const ALLOWED_STRONG_MFA_METHODS: ReadonlySet<StrongMfaMethod> = new Set([
  'TOTP',
  'WEBAUTHN',
  'ENTRA_MFA',
  'GOOGLE_2SV',
]);

const CLOCK_SKEW_WARNING_SECONDS = 300;
const DEFAULT_STEP_UP_MFA_MAX_AGE_SECONDS = 300; // 5 minutos
const MAX_FUTURE_MFA_DRIFT_SECONDS = 60;

export type CriticalComplianceAction = 'CAPA_CLOSURE' | 'RECORD_AMENDMENT';

export class ComplianceInterlockViolation extends Error {
  public readonly code: ComplianceInterlockError['code'];
  public readonly httpStatus: ComplianceInterlockError['http_status'];

  constructor(detail: ComplianceInterlockError) {
    super(detail.message);
    this.name = 'ComplianceInterlockViolation';
    this.code = detail.code;
    this.httpStatus = detail.http_status;
  }

  public toPayload(): ComplianceInterlockError {
    return {
      code: this.code,
      message: this.message,
      http_status: this.httpStatus,
    };
  }
}

function parseIsoTimestamp(raw: string | null | undefined): Date | null {
  if (!raw || typeof raw !== 'string') return null;
  const parsed = new Date(raw.trim());
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * 1. INTERLOCK DE CALIBRACIÓN VENCIDA (ANSI/ESD S20.20 §6.1.3 / IEC 61340-5-1)
 * Rechaza cualquier verificación periódica o auditoría ESD si el certificado de
 * calibración del instrumento expiró (instrument_cal_valid_until <= serverNow).
 */
export function assertInstrumentCalibrationValid(
  input: CalibrationInterlockInput,
  serverNow: Date = new Date()
): { instrument_id: string | null; instrument_cal_valid_until: string | null } {
  const instrumentId = input.instrument_id ? String(input.instrument_id).trim() : null;
  const rawValidUntil = input.instrument_cal_valid_until
    ? String(input.instrument_cal_valid_until).trim()
    : null;

  if (input.require_instrument && (!instrumentId || !rawValidUntil)) {
    throw new ComplianceInterlockViolation({
      code: 'CALIBRATION_REQUIRED',
      http_status: 422,
      message:
        'CALIBRATION_REQUIRED: Se requiere instrument_id y fecha vigente de calibración (instrument_cal_valid_until) para registrar esta inspección ESD.',
    });
  }

  if (!rawValidUntil) {
    return { instrument_id: instrumentId, instrument_cal_valid_until: null };
  }

  const validUntilDate = parseIsoTimestamp(rawValidUntil);
  if (!validUntilDate) {
    throw new ComplianceInterlockViolation({
      code: 'CALIBRATION_EXPIRED',
      http_status: 422,
      message: `CALIBRATION_EXPIRED: Fecha de vigencia de calibración inválida para el instrumento ${instrumentId || 'SIN_ID'}.`,
    });
  }

  if (validUntilDate.getTime() <= serverNow.getTime()) {
    throw new ComplianceInterlockViolation({
      code: 'CALIBRATION_EXPIRED',
      http_status: 422,
      message: `CALIBRATION_EXPIRED: Bloqueo normativo ANSI/ESD S20.20 — el instrumento ${instrumentId || 'SIN_ID'} tiene su certificado de calibración vencido (${validUntilDate.toISOString()}).`,
    });
  }

  return {
    instrument_id: instrumentId,
    instrument_cal_valid_until: validUntilDate.toISOString(),
  };
}

/**
 * 2. SELLADO DE TIEMPO CONFIABLE UTC EN SERVIDOR (ALCOA+ Contemporaneous)
 * Ignora completamente cualquier fecha/hora enviada por el cliente o kiosco y
 * estampa siempre el reloj autoritativo UTC del servidor.
 */
export function stampTrustedServerUtc(
  clientClaimedTimestamp?: string | null,
  serverNow: Date = new Date()
): TrustedServerTimestamp {
  const recordedAtUtc = serverNow.toISOString();
  const clientDate = parseIsoTimestamp(clientClaimedTimestamp);
  if (!clientDate) {
    return {
      recorded_at_utc: recordedAtUtc,
      client_claimed_utc: null,
      clock_skew_seconds: null,
      clock_skew_warning: false,
    };
  }
  const skewSeconds = Math.round((clientDate.getTime() - serverNow.getTime()) / 1000);
  return {
    recorded_at_utc: recordedAtUtc,
    client_claimed_utc: clientDate.toISOString(),
    clock_skew_seconds: skewSeconds,
    clock_skew_warning: Math.abs(skewSeconds) > CLOCK_SKEW_WARNING_SECONDS,
  };
}

/**
 * Determina si el perfil regulatorio o política del tenant exige Step-Up MFA
 * para cierres de CAPA o firma de enmiendas en bóveda ALCOA+.
 */
export function isStepUpMfaRequired(
  config: Partial<TenantStorageConfig> | null | undefined,
  action: CriticalComplianceAction
): boolean {
  if (config?.require_step_up_mfa_on_capa === true) return true;
  const profile = resolveRegulatoryProfile(config);
  if (profile === 'MEDICAL_ISO13485_P11' || profile === 'AEROSPACE_AS9100') {
    return true;
  }
  return action === 'RECORD_AMENDMENT' && profile === 'AUTOMOTIVE_IATF16949';
}

/**
 * 3. STEP-UP MFA EN CIERRES CRÍTICOS (FDA 21 CFR Part 11 §11.200 / AS9100D)
 * Exige evidencia reciente de autenticación multifactor fuerte al cerrar CAPA
 * o firmar enmiendas sobre registros inmutables.
 */
export function assertStepUpMfaForCriticalAction(
  config: Partial<TenantStorageConfig> | null | undefined,
  mfa: StepUpMfaEvidence | null | undefined,
  action: CriticalComplianceAction,
  serverNow: Date = new Date(),
  maxAgeSeconds: number = DEFAULT_STEP_UP_MFA_MAX_AGE_SECONDS
): { enforced: boolean; mfa_verified_at_utc: string | null; mfa_method: StrongMfaMethod | null } {
  const enforced = isStepUpMfaRequired(config, action);
  if (!enforced) {
    return { enforced: false, mfa_verified_at_utc: null, mfa_method: null };
  }

  if (!mfa || mfa.verified !== true || !mfa.verified_at_utc) {
    throw new ComplianceInterlockViolation({
      code: 'STEP_UP_MFA_REQUIRED',
      http_status: 403,
      message: `STEP_UP_MFA_REQUIRED: El perfil regulatorio exige re-autenticación MFA reciente (Step-Up MFA) para ejecutar ${action}.`,
    });
  }

  const normalizedMethod = String(mfa.method || '').trim().toUpperCase() as StrongMfaMethod;
  if (!ALLOWED_STRONG_MFA_METHODS.has(normalizedMethod)) {
    throw new ComplianceInterlockViolation({
      code: 'STEP_UP_MFA_WEAK_METHOD',
      http_status: 403,
      message: `STEP_UP_MFA_WEAK_METHOD: Método MFA no permitido (${String(mfa.method || 'VACIO')}). Usa TOTP, WEBAUTHN, ENTRA_MFA o GOOGLE_2SV.`,
    });
  }

  const verifiedAt = parseIsoTimestamp(mfa.verified_at_utc);
  if (!verifiedAt) {
    throw new ComplianceInterlockViolation({
      code: 'STEP_UP_MFA_EXPIRED',
      http_status: 403,
      message: 'STEP_UP_MFA_EXPIRED: Marca de tiempo mfa_verified_at_utc inválida.',
    });
  }

  const ageSeconds = (serverNow.getTime() - verifiedAt.getTime()) / 1000;
  if (ageSeconds > maxAgeSeconds || ageSeconds < -MAX_FUTURE_MFA_DRIFT_SECONDS) {
    throw new ComplianceInterlockViolation({
      code: 'STEP_UP_MFA_EXPIRED',
      http_status: 403,
      message: `STEP_UP_MFA_EXPIRED: La verificación Step-Up MFA excedió la ventana permitida de ${maxAgeSeconds}s. Re-autentícate para firmar ${action}.`,
    });
  }

  return {
    enforced: true,
    mfa_verified_at_utc: verifiedAt.toISOString(),
    mfa_method: normalizedMethod,
  };
}

/**
 * Middleware compuesto para recepción de auditorías / verificaciones periódicas ESD.
 */
export function evaluateAuditSubmissionInterlocks(params: {
  storageConfig?: Partial<TenantStorageConfig> | null;
  calibration: CalibrationInterlockInput;
  clientClaimedTimestamp?: string | null;
  serverNow?: Date;
}): {
  timestamp: TrustedServerTimestamp;
  instrument_id: string | null;
  instrument_cal_valid_until: string | null;
} {
  const serverNow = params.serverNow ?? new Date();
  const profile = resolveRegulatoryProfile(params.storageConfig);
  const requireInstrument =
    params.calibration.require_instrument ??
    (profile === 'MEDICAL_ISO13485_P11' || profile === 'AEROSPACE_AS9100');

  const cal = assertInstrumentCalibrationValid(
    { ...params.calibration, require_instrument: requireInstrument },
    serverNow
  );
  const timestamp = stampTrustedServerUtc(params.clientClaimedTimestamp, serverNow);

  return {
    timestamp,
    instrument_id: cal.instrument_id,
    instrument_cal_valid_until: cal.instrument_cal_valid_until,
  };
}

/**
 * Middleware compuesto para cierres críticos CAPA o enmiendas ALCOA+.
 */
export function evaluateCriticalClosureInterlocks(params: {
  storageConfig?: Partial<TenantStorageConfig> | null;
  action: CriticalComplianceAction;
  mfa?: StepUpMfaEvidence | null;
  clientClaimedTimestamp?: string | null;
  amendmentReason?: string | null;
  serverNow?: Date;
  maxMfaAgeSeconds?: number;
}): {
  timestamp: TrustedServerTimestamp;
  mfa_enforced: boolean;
  mfa_verified_at_utc: string | null;
  mfa_method: StrongMfaMethod | null;
} {
  const serverNow = params.serverNow ?? new Date();

  if (params.action === 'RECORD_AMENDMENT') {
    const cleanReason = String(params.amendmentReason || '').trim();
    if (cleanReason.length < 10) {
      throw new ComplianceInterlockViolation({
        code: 'AMENDMENT_REASON_REQUIRED',
        http_status: 422,
        message:
          'AMENDMENT_REASON_REQUIRED: Toda enmienda en bóveda inmutable exige justificación técnica (mínimo 10 caracteres).',
      });
    }
  }

  const mfaRes = assertStepUpMfaForCriticalAction(
    params.storageConfig,
    params.mfa,
    params.action,
    serverNow,
    params.maxMfaAgeSeconds
  );
  const timestamp = stampTrustedServerUtc(params.clientClaimedTimestamp, serverNow);

  return {
    timestamp,
    mfa_enforced: mfaRes.enforced,
    mfa_verified_at_utc: mfaRes.mfa_verified_at_utc,
    mfa_method: mfaRes.mfa_method,
  };
}
