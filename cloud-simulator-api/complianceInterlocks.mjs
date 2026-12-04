import crypto from 'node:crypto';

const RETENTION_DAYS_BY_PROFILE = {
  GENERAL_MANUFACTURING: 1095,
  AUTOMOTIVE_IATF16949: 2555,
  MEDICAL_ISO13485_P11: 3650,
  AEROSPACE_AS9100: 5475,
};

const STRONG_MFA_METHODS = new Set(['TOTP', 'WEBAUTHN', 'FIDO2_WEBAUTHN', 'ENTRA_MFA', 'GOOGLE_2SV']);
const SHA256_RE = /^[0-9a-f]{64}$/;

function normalizeMfaMethod(raw) {
  const upper = String(raw || '').trim().toUpperCase();
  if (upper === 'FIDO2_WEBAUTHN') return 'WEBAUTHN';
  return upper;
}

export function resolveLocalRegulatoryProfile(storageConfig) {
  const raw = storageConfig?.regulatory_profile;
  return RETENTION_DAYS_BY_PROFILE[raw] ? raw : 'GENERAL_MANUFACTURING';
}

export function resolveLocalWormDays(storageConfig) {
  const profile = resolveLocalRegulatoryProfile(storageConfig);
  const minDays = RETENTION_DAYS_BY_PROFILE[profile];
  const reqDays = Number(storageConfig?.worm_retention_days || minDays);
  return Math.min(7300, Math.max(minDays, Math.floor(Number.isFinite(reqDays) ? reqDays : minDays)));
}

export function validateLocalCalibrationInterlock(payload, storageConfig, serverNow = new Date()) {
  const profile = resolveLocalRegulatoryProfile(storageConfig);
  const requireInstrument = profile === 'MEDICAL_ISO13485_P11' || profile === 'AEROSPACE_AS9100';
  const instrumentId = payload?.instrument_id ? String(payload.instrument_id).trim() : null;
  const rawValidUntil = payload?.instrument_cal_valid_until
    ? String(payload.instrument_cal_valid_until).trim()
    : null;

  if (requireInstrument && (!instrumentId || !rawValidUntil)) {
    return {
      ok: false,
      code: 'CALIBRATION_REQUIRED',
      error: 'CALIBRATION_REQUIRED: El perfil regulatorio exige instrument_id y certificado de calibración vigente.',
    };
  }
  if (!rawValidUntil) {
    return { ok: true, instrument_id: instrumentId, instrument_cal_valid_until: null };
  }
  const dt = new Date(rawValidUntil);
  if (Number.isNaN(dt.getTime()) || dt.getTime() <= serverNow.getTime()) {
    return {
      ok: false,
      code: 'CALIBRATION_EXPIRED',
      error: `CALIBRATION_EXPIRED: El instrumento ${instrumentId || 'SIN_ID'} tiene su certificado de calibración vencido (${rawValidUntil}).`,
    };
  }
  return { ok: true, instrument_id: instrumentId, instrument_cal_valid_until: dt.toISOString() };
}

export function validateLocalStepUpMfa(storageConfig, mfa, action = 'CAPA_CLOSURE', serverNow = new Date()) {
  const profile = resolveLocalRegulatoryProfile(storageConfig);
  const required =
    storageConfig?.require_step_up_mfa_on_capa === true ||
    profile === 'MEDICAL_ISO13485_P11' ||
    profile === 'AEROSPACE_AS9100';

  if (!required) {
    if (mfa && mfa.verified === true && mfa.verified_at_utc) {
      const optionalMethod = normalizeMfaMethod(mfa.method);
      const optionalDate = new Date(mfa.verified_at_utc);
      if (STRONG_MFA_METHODS.has(optionalMethod) && !Number.isNaN(optionalDate.getTime())) {
        return {
          ok: true,
          enforced: false,
          mfa_verified_at_utc: optionalDate.toISOString(),
          mfa_method: optionalMethod,
        };
      }
    }
    return { ok: true, enforced: false, mfa_verified_at_utc: null, mfa_method: null };
  }
  if (!mfa || mfa.verified !== true || !mfa.verified_at_utc) {
    return {
      ok: false,
      code: 'STEP_UP_MFA_REQUIRED',
      error: `STEP_UP_MFA_REQUIRED: Se requiere verificación Step-Up MFA reciente para ejecutar ${action}.`,
    };
  }
  const method = normalizeMfaMethod(mfa.method);
  if (!STRONG_MFA_METHODS.has(method)) {
    return {
      ok: false,
      code: 'STEP_UP_MFA_WEAK_METHOD',
      error: `STEP_UP_MFA_WEAK_METHOD: Método MFA inválido (${method || 'VACIO'}).`,
    };
  }
  const verifiedAt = new Date(mfa.verified_at_utc);
  const ageSec = (serverNow.getTime() - verifiedAt.getTime()) / 1000;
  if (Number.isNaN(verifiedAt.getTime()) || ageSec > 300 || ageSec < -60) {
    return {
      ok: false,
      code: 'STEP_UP_MFA_EXPIRED',
      error: 'STEP_UP_MFA_EXPIRED: La verificación Step-Up MFA expiró (ventana máxima 300s).',
    };
  }
  return { ok: true, enforced: true, mfa_verified_at_utc: verifiedAt.toISOString(), mfa_method: method };
}

const GENERIC_CAPA_RE =
  /^(ok|listo|reparado|arreglado|resuelto|fixed|done|ya\s+qued[oó]|sin\s+novedad|equipo\s+reparado|todo\s+bien)[\s.!]*$/i;

export function validateLocalCapaQualityGate(payload, asset = null) {
  const causa = String(payload?.causa_raiz || '').trim();
  const accion = String(payload?.acciones_correctivas || '').trim();
  if (causa.length < 15 || GENERIC_CAPA_RE.test(causa)) {
    return {
      ok: false,
      code: 'CAPA_QUALITY_GATE_FAILED',
      error: 'AI Quality Gatekeeper: La Causa Raíz es demasiado vaga o genérica. Describe el hallazgo técnico concreto.',
    };
  }
  if (accion.length < 15 || GENERIC_CAPA_RE.test(accion)) {
    return {
      ok: false,
      code: 'CAPA_QUALITY_GATE_FAILED',
      error: 'AI Quality Gatekeeper: La Acción Correctiva es demasiado vaga o genérica. Detalla la intervención y verificación.',
    };
  }
  if (causa.toLowerCase() === accion.toLowerCase()) {
    return {
      ok: false,
      code: 'CAPA_QUALITY_GATE_FAILED',
      error: 'AI Quality Gatekeeper: La Causa Raíz y la Acción Correctiva no pueden ser idénticas.',
    };
  }

  const isBaja = String(payload?.accion_correctiva_tipo || '').toUpperCase() === 'BAJA_ACTIVO';
  const assetTypeUpper = String(payload?.tipo_activo || asset?.tipo_activo || '').toUpperCase();
  const isIonizer = assetTypeUpper.includes('IONIZ');

  if (!isBaja && isIonizer && typeof payload?.lectura_post_voltios === 'number') {
    if (Math.abs(payload.lectura_post_voltios) > 35) {
      return {
        ok: false,
        code: 'CAPA_POST_MEASUREMENT_OUT_OF_SPEC',
        error: `AI Quality Gatekeeper: Voltaje post-reparación (${payload.lectura_post_voltios} V) excede límite ANSI/ESD STM3.1 (±35 V).`,
      };
    }
  } else if (!isBaja && typeof payload?.medicion_cierre_log10 === 'number') {
    if (payload.medicion_cierre_log10 < 5.0 || payload.medicion_cierre_log10 > 9.0) {
      return {
        ok: false,
        code: 'CAPA_POST_MEASUREMENT_OUT_OF_SPEC',
        error: `AI Quality Gatekeeper: Lectura post-reparación (10^${payload.medicion_cierre_log10} Ω) fuera de rango permitido ANSI/ESD S20.20.`,
      };
    }
  }

  let serverScore = 80;
  if (payload?.causa_raiz_categoria) serverScore += 5;
  if (payload?.componente_afectado) serverScore += 5;
  if (payload?.accion_correctiva_tipo) serverScore += 5;
  if (causa.length >= 35 && accion.length >= 35) serverScore += 5;
  const computedScore = Math.min(100, serverScore);
  return { ok: true, score: computedScore };
}

export function buildLocalPresignedWormGrant(storageConfig, tenantId, req, serverNow = new Date()) {
  const sha256 = String(req?.content_sha256 || '').trim().toLowerCase();
  if (storageConfig?.enforce_sha256_integrity !== false && !SHA256_RE.test(sha256)) {
    return { ok: false, error: 'SHA256_INTEGRITY_MISMATCH: Se requiere content_sha256 hexadecimal de 64 caracteres.' };
  }
  const provider = storageConfig?.storage_provider || 'MANAGED_S3_KMS';
  const profile = resolveLocalRegulatoryProfile(storageConfig);
  const retentionDays = resolveLocalWormDays(storageConfig);
  const retainUntil = new Date(serverNow.getTime() + retentionDays * 86_400_000);
  const expiresAt = new Date(serverNow.getTime() + 300_000);
  const safeName = String(req?.file_name || 'evidence.bin').replace(/[^A-Za-z0-9._-]/g, '_');
  const objectKey = `${tenantId}/${req?.id_planta || 'GLOBAL'}/${String(req?.record_type || 'ESD_AUDIT').toLowerCase()}/${serverNow.toISOString().slice(0, 10)}/${req?.source_entity_id || 'REC'}_${safeName}`;
  const sig = crypto
    .createHmac('sha256', process.env.ESD_WORM_SIGNING_SECRET || 'local-dev-worm-broker-secret-2026')
    .update(`${provider}|${objectKey}|${sha256}|${retainUntil.toISOString()}`)
    .digest('hex');

  const isAzure = provider === 'BYOS_AZURE_BLOB';
  const headers = isAzure
    ? {
        'Content-Type': req?.content_type || 'application/octet-stream',
        'x-ms-blob-type': 'BlockBlob',
        'x-ms-immutability-policy-mode': 'Locked',
        'x-ms-immutability-policy-until-date': retainUntil.toUTCString(),
        'x-ms-meta-esd_sha256': sha256,
      }
    : {
        'Content-Type': req?.content_type || 'application/octet-stream',
        'x-amz-object-lock-mode': 'COMPLIANCE',
        'x-amz-object-lock-retain-until-date': retainUntil.toISOString(),
        'x-amz-checksum-sha256': Buffer.from(sha256, 'hex').toString('base64'),
        'x-amz-server-side-encryption': 'aws:kms',
      };

  const baseUri = storageConfig?.storage_bucket_uri || 's3://esd-control-managed-worm/evidences';
  return {
    ok: true,
    grant: {
      upload_url: `${baseUri.replace(/\/+$/, '')}/${objectKey}?sig=${sig}&exp=${encodeURIComponent(expiresAt.toISOString())}`,
      http_method: 'PUT',
      storage_provider: provider,
      object_key: objectKey,
      regulatory_profile: profile,
      worm_retention_days: retentionDays,
      worm_retain_until_utc: retainUntil.toISOString(),
      expires_at_utc: expiresAt.toISOString(),
      required_headers: headers,
      expected_sha256: sha256,
    },
  };
}
