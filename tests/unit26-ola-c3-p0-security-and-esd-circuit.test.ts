import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';
import {
  HttpAuthError,
  assertPlanQuotaAllowed,
  assertTenantPlaneAccess,
  chunkSopMarkdownText,
  createCleanIsolatedTenant,
  isTrialExpired,
  issueStepUpMfaChallenge,
  resolveAuthenticatedRequestContext,
  resolveAuthorizedVaultAccess,
  revalidateKioskAnswers,
  verifyStepUpMfaChallenge,
} from '../cloud-simulator-api/securityIsolationEngine.mjs';
import {
  decryptByomSecret,
  encryptByomSecret,
  persistEvidenceToLocalVault,
  resolveLocalVaultFile,
  verifyVaultTenantSignature,
} from '../cloud-simulator-api/vaultStorageEngine.mjs';
import {
  validateLocalCapaQualityGate,
  validateLocalStepUpMfa,
} from '../cloud-simulator-api/complianceInterlocks.mjs';
import {
  recomputeTenantPredictiveRisks,
  resolveTriajeFindingAction,
  submitTriajeFindingRecord,
} from '../cloud-simulator-api/sprint3Engine.mjs';
import { runAgenticCopilot } from '../cloud-simulator-api/copilotEngine.mjs';
import { createExecutiveTenantAccountRecord } from '../cloud-simulator-api/controlPlaneExecutiveEngine.mjs';
import { evaluateTenantScheduledNotifications } from '../cloud-simulator-api/scheduleHelpers.mjs';

function makeStubJwtVerifier(validMap: Record<string, Record<string, unknown>>) {
  return (token: string) => {
    const claims = validMap[token];
    if (!claims) return { valid: false, reason: 'Firma HMAC-SHA256 inválida' };
    return { valid: true, claims };
  };
}

function makeStubSessionIssuer() {
  return (persona: { email: string; rol: string; tenant_id: string }, tenant: { tenant_id: string }) => ({
    email: persona.email,
    rol: persona.rol,
    tenant_id: tenant.tenant_id,
    id_planta: 'GLOBAL',
  });
}

describe('Unit 26 — Ola C3: Blindaje P0 Multi-Tenant + Circuito Operativo & Documental ANSI/ESD S20.20', () => {
  it('1. Elimina fail-open JWT: rechaza 401 sin Bearer en RPCs operativas y rechaza JWT inválido sin caer a SAAS_OWNER', () => {
    const db = createInitialDatabase();
    const verify = makeStubJwtVerifier({
      'tok-client-a': {
        email: 'admin.azteca@empresa-demo.com',
        'custom:tenant_id': 'TNT-ELECTRO-01',
        'custom:rol_asignado': 'CLIENT_ADMIN',
      },
      'tok-owner': {
        email: 'ernesto.quijada@electrotech-ems.com',
        'custom:tenant_id': 'TNT-ELECTRO-01',
        'custom:rol_asignado': 'SAAS_OWNER',
      },
    });
    const issue = makeStubSessionIssuer();

    // Sin Bearer en RPC protegida -> 401 AUTH_REQUIRED
    assert.throws(
      () => resolveAuthenticatedRequestContext(db, { headers: {} }, {}, 'getDashboardData', verify, issue),
      (err: unknown) => err instanceof HttpAuthError && err.statusCode === 401 && err.code === 'AUTH_REQUIRED'
    );

    // Bearer inválido incluso en operación bootstrap -> 401 AUTH_INVALID_TOKEN (jamás hereda activePersonaEmail)
    assert.throws(
      () =>
        resolveAuthenticatedRequestContext(
          db,
          { headers: { authorization: 'Bearer tampered.jwt.sig' } },
          {},
          'getUserSession',
          verify,
          issue
        ),
      (err: unknown) => err instanceof HttpAuthError && err.statusCode === 401 && err.code === 'AUTH_INVALID_TOKEN'
    );

    // CLIENT_ADMIN no puede falsificar X-Tenant-ID de otro tenant
    const tenantB = createCleanIsolatedTenant(db.tenants['TNT-ELECTRO-01'], {
      tenantId: 'TNT-OTHER-02',
      orgId: 'ORG-OTHER-02',
      razonSocial: 'Otra Planta S.A.',
      entitlements: { plan_codigo: 'PRO_MULTI_SITE', estado_suscripcion: 'ACTIVO' },
    });
    db.tenants['TNT-OTHER-02'] = tenantB;
    db.personas.push({
      email: 'admin.azteca@empresa-demo.com',
      rol: 'CLIENT_ADMIN',
      tenant_id: 'TNT-ELECTRO-01',
      org_id: 'ORG-ELECTRO-GLOBAL',
      id_planta: 'GLOBAL',
    });

    const ctxClient = resolveAuthenticatedRequestContext(
      db,
      { headers: { authorization: 'Bearer tok-client-a', 'x-tenant-id': 'TNT-OTHER-02' } },
      { tenantId: 'TNT-OTHER-02' },
      'getDashboardData',
      verify,
      issue
    );
    assert.equal(ctxClient.tenant.tenant_id, 'TNT-ELECTRO-01', 'CLIENT_ADMIN no debe poder cruzar a TNT-OTHER-02');

    // Zero Standing Access: SAAS_SUPPORT_L1 bloqueado sin Token JIT activo
    assert.throws(
      () => assertTenantPlaneAccess({ rol: 'SAAS_SUPPORT_L1', tenant_id: 'TNT-ELECTRO-01' }, tenantB, db),
      (err: unknown) => err instanceof HttpAuthError && err.statusCode === 403 && err.code === 'TENANT_PLANE_ISOLATION_DENIED'
    );
  });

  it('2. Cierra IDOR en /v1/vault/:id exigiendo JWT o firma HMAC ligada al tenant_id', () => {
    const db = createInitialDatabase();
    const tenantA = db.tenants['TNT-ELECTRO-01'];
    const tenantB = createCleanIsolatedTenant(tenantA, {
      tenantId: 'TNT-ISOLATED-B',
      orgId: 'ORG-ISOLATED-B',
      razonSocial: 'Planta Aislada B',
      entitlements: { plan_codigo: 'STARTER_EPA', estado_suscripcion: 'ACTIVO' },
    });
    db.tenants[tenantB.tenant_id] = tenantB;

    const stored = persistEvidenceToLocalVault(db, tenantA, { email: 'auditor@electrotech-ems.com' }, {
      fileName: 'cierre-capa-a.png',
      mimeType: 'image/png',
      data_url: `data:image/png;base64,${Buffer.from('secret-tenant-a-photo-bytes').toString('base64')}`,
    });

    const verify = makeStubJwtVerifier({
      'jwt-a': { 'custom:tenant_id': tenantA.tenant_id, 'custom:rol_asignado': 'CLIENT_ADMIN' },
      'jwt-b': { 'custom:tenant_id': tenantB.tenant_id, 'custom:rol_asignado': 'CLIENT_ADMIN' },
    });

    // Sin credenciales -> 401
    const unauthUrl = new URL(`http://localhost:4000/v1/vault/${stored.vault_id}`);
    const unauthRes = resolveAuthorizedVaultAccess(
      db,
      { headers: {} },
      unauthUrl,
      verify,
      resolveLocalVaultFile,
      verifyVaultTenantSignature
    );
    assert.equal(unauthRes.statusCode, 401);

    // Tenant B con JWT válido intentando leer archivo de Tenant A -> 403
    const crossTenantRes = resolveAuthorizedVaultAccess(
      db,
      { headers: { authorization: 'Bearer jwt-b' } },
      unauthUrl,
      verify,
      resolveLocalVaultFile,
      verifyVaultTenantSignature
    );
    assert.equal(crossTenantRes.statusCode, 403);

    // URL firmada HMAC alterada -> 403
    const forgedUrl = new URL(`http://localhost:4000/v1/vault/${stored.vault_id}?tenant=${tenantA.tenant_id}&sig=00000000000000000000000000000000`);
    const forgedRes = resolveAuthorizedVaultAccess(
      db,
      { headers: {} },
      forgedUrl,
      verify,
      resolveLocalVaultFile,
      verifyVaultTenantSignature
    );
    assert.equal(forgedRes.statusCode, 403);

    // URL firmada legítima de Tenant A -> 200 OK
    const signedUrl = new URL(`http://localhost:4000${stored.storage_url}`);
    const okRes = resolveAuthorizedVaultAccess(
      db,
      { headers: {} },
      signedUrl,
      verify,
      resolveLocalVaultFile,
      verifyVaultTenantSignature
    );
    assert.equal(okRes.statusCode, 200);
    assert.equal(okRes.found?.meta.sha256, stored.sha256);

    const diskPath = path.join(process.cwd(), 'cloud-simulator-api', '.data', 'vault_storage', stored.disk_file);
    if (fs.existsSync(diskPath)) fs.unlinkSync(diskPath);
  });

  it('3. Alta de clientes 100% limpia (cero fuga de TNT-ELECTRO-01) y cuotas de plan + expiración Trial enforced', () => {
    const db = createInitialDatabase();
    const res = createExecutiveTenantAccountRecord(db, {
      razon_social: 'AeroMedical Monterrey S.A.',
      admin_email: 'qa@aeromedical.mx',
      admin_nombre: 'Ing. Sofía',
      plan_codigo: 'STARTER_EPA',
      pod_code: 'MX-NORTE',
    });
    assert.equal(res.success, true);
    const createdTenant = db.tenants[res.account.tenant_id];
    assert.ok(createdTenant);
    assert.equal(createdTenant.activos.length, 0);
    assert.equal(createdTenant.auditorias.length, 0);
    assert.equal(createdTenant.tickets.length, 0);
    assert.equal(createdTenant.sopDocuments.length, 0);
    assert.equal(createdTenant.sopChunks.length, 0);
    assert.equal(createdTenant.rtlsGateways.length, 0);
    assert.equal(createdTenant.ssoMappings.length, 0);
    assert.equal(createdTenant.invoices.length, 0);

    // Cuota de plantas excedida (max_sites = 1)
    createdTenant.entitlements.max_sites = 1;
    assert.throws(
      () => assertPlanQuotaAllowed(db, createdTenant, 'sites'),
      (err: unknown) => err instanceof HttpAuthError && err.code === 'PLAN_QUOTA_EXCEEDED'
    );

    // Expiración de Trial detectada correctamente
    createdTenant.entitlements.trial_ends_at = new Date(Date.now() - 3600_000).toISOString();
    assert.equal(isTrialExpired(createdTenant), true);
  });

  it('4. Circuito ANSI/ESD S20.20: Kiosco revalida límites, QR Triaje vincula turno/Vault, CAPA exige Step-Up MFA real y actualiza RUL/MTBF', () => {
    const db = createInitialDatabase();
    const tenant = db.tenants['TNT-ELECTRO-01'];
    const form = tenant.formularios[0];

    // 4a. Revalidación de servidor contra cliente manipulado (cumple: true falso)
    const sciQ = tenant.preguntas.find((q: { tipo_dato: string }) => q.tipo_dato === 'CIENTIFICA');
    const numQ = tenant.preguntas.find((q: { tipo_dato: string }) => q.tipo_dato === 'NUMERICA');
    const reval = revalidateKioskAnswers(tenant, form, [
      { id_pregunta: sciQ.id_pregunta, valor_medido: '5 × 10^10 Ω', valor_log10: 10.7, cumple: true },
      ...(numQ ? [{ id_pregunta: numQ.id_pregunta, valor_medido: '12 V', valor_log10: 1.08, cumple: true }] : []),
    ]);
    assert.equal(reval[0].cumple, false, 'Backend debe rechazar 5e10 Ω aunque el cliente mande cumple=true');
    if (numQ) {
      assert.equal(reval[1].valor_log10, null, 'Métricas NUMERICA no deben contaminar valor_log10 de resistencia');
    }

    // 4b. Triaje QR persiste foto en Vault y al convertir a CAPA vincula turno real
    const asset = tenant.activos[0];
    const triajeRes = submitTriajeFindingRecord(
      db,
      tenant,
      {
        id_activo: asset.id_activo,
        ubicacion_encontrada: 'Celda SMT-02',
        motivo: 'DANO_FISICO',
        reportado_por_nombre: 'Operador Turno 1',
        evidencia_foto_url: `data:image/png;base64,${Buffer.from('triaje-photo-worm').toString('base64')}`,
      },
      { hasValidSsoSession: true, actorEmail: 'op@electrotech-ems.com' }
    );
    assert.equal(triajeRes.success, true);
    assert.ok(triajeRes.finding.evidencia_foto_url?.startsWith('/v1/vault/'), 'Foto Triaje debe persistir en Vault');
    const vaultIdTriaje = triajeRes.finding.evidencia_foto_url.split('/v1/vault/')[1].split('?')[0];

    const conv = resolveTriajeFindingAction(
      tenant,
      { email: 'sup@electrotech-ems.com', rol: 'SUPERVISOR' },
      { id_hallazgo: triajeRes.finding.id_hallazgo, action: 'CONVERT_TO_CAPA' }
    );
    assert.equal(conv.success, true);
    const createdCapa = tenant.tickets.find((t: { id_ticket: string }) => t.id_ticket === conv.id_ticket_capa);
    assert.ok(createdCapa?.turno, 'Ticket CAPA de Triaje debe vincularse al turno activo');
    assert.equal(asset.estado, 'MANTENIMIENTO');

    // 4c. Step-Up MFA desafío TOTP de 6 dígitos (único uso) + FIDO2_WEBAUTHN normalizado
    const session = { email: 'tec@electrotech-ems.com', rol: 'TECNICO_CAPA' };
    const challenge = issueStepUpMfaChallenge(db, tenant, session, 'CAPA_CLOSURE');
    const badCode = verifyStepUpMfaChallenge(db, tenant, session, {
      challenge_id: challenge.challenge_id,
      challenge_code: '000000',
    });
    assert.equal(badCode.ok, false);
    assert.equal(badCode.code, 'STEP_UP_MFA_INVALID_CODE');

    const okChallenge = verifyStepUpMfaChallenge(db, tenant, session, {
      challenge_id: challenge.challenge_id,
      challenge_code: challenge.code,
    });
    assert.equal(okChallenge.ok, true);

    // Replay del mismo código debe fallar
    const replay = verifyStepUpMfaChallenge(db, tenant, session, {
      challenge_id: challenge.challenge_id,
      challenge_code: challenge.code,
    });
    assert.equal(replay.ok, false);
    assert.equal(replay.code, 'STEP_UP_MFA_REPLAY');

    const fidoCheck = validateLocalStepUpMfa(
      { regulatory_profile: 'MEDICAL_ISO13485_P11', require_step_up_mfa_on_capa: true },
      { verified: true, method: 'FIDO2_WEBAUTHN', verified_at_utc: new Date().toISOString() },
      'CAPA_CLOSURE'
    );
    assert.equal(fidoCheck.ok, true, 'FIDO2_WEBAUTHN debe normalizarse a WEBAUTHN');
    assert.equal(fidoCheck.mfa_method, 'WEBAUTHN');

    // Gatekeeper rechaza lectura post-reparación fuera de rango
    const outOfSpecGate = validateLocalCapaQualityGate(
      {
        causa_raiz: 'Cable de conexión a tierra fracturado en terminal banana de estación SMT.',
        acciones_correctivas: 'Se reemplazó cable de tierra 1MOhm y se verificó continuidad con megóhmetro calibrado.',
        medicion_cierre_log10: 10.2,
      },
      asset
    );
    assert.equal(outOfSpecGate.ok, false);
    assert.equal(outOfSpecGate.code, 'CAPA_POST_MEASUREMENT_OUT_OF_SPEC');

    // 4d. RUL/MTBF recompute detecta deriva temprana real (riesgo_vida_util & tasa_deriva_log10_dia)
    const driftAsset = tenant.activos[1];
    driftAsset.estado = 'ACTIVO';
    driftAsset.estado_kpi = 'CUMPLE';
    tenant.tickets = tenant.tickets.filter((t: { id_activo: string }) => t.id_activo !== driftAsset.id_activo);
    const nowMs = Date.now();
    tenant.auditorias = [
      { id_auditoria: 'AUD-DR-1', id_activo: driftAsset.id_activo, fecha: new Date(nowMs - 20 * 86400000).toISOString(), dictamen: 'CUMPLE', valor_log10: 7.4 },
      { id_auditoria: 'AUD-DR-2', id_activo: driftAsset.id_activo, fecha: new Date(nowMs - 10 * 86400000).toISOString(), dictamen: 'CUMPLE', valor_log10: 8.1 },
      { id_auditoria: 'AUD-DR-3', id_activo: driftAsset.id_activo, fecha: new Date(nowMs - 1 * 86400000).toISOString(), dictamen: 'CUMPLE', valor_log10: 8.75 },
    ];
    const risks = recomputeTenantPredictiveRisks(tenant);
    const driftRisk = risks.find((r: { id_activo: string }) => r.id_activo === driftAsset.id_activo);
    assert.ok(driftRisk, 'Debe detectar activo con deriva temprana log10 aunque aún esté en CUMPLE');
    assert.ok(driftRisk.pendiente_log10_dia > 0, 'pendiente_log10_dia debe reflejar la pendiente real (>0)');

    // Limpiar archivo vault de triaje
    const meta = (db.vaultRecords || []).find((r: { vault_id: string }) => r.vault_id === vaultIdTriaje);
    if (meta) {
      const diskPath = path.join(process.cwd(), 'cloud-simulator-api', '.data', 'vault_storage', meta.disk_file);
      if (fs.existsSync(diskPath)) fs.unlinkSync(diskPath);
    }
  });

  it('5. Promoción de SOP (BORRADOR -> APROBADO) indexa automáticamente para el Copiloto IA y excluye vencidos', async () => {
    const db = createInitialDatabase();
    const tenant = db.tenants['TNT-ELECTRO-01'];
    const session = { email: 'admin@electrotech-ems.com', rol: 'CLIENT_ADMIN', id_planta: 'GLOBAL' };

    const sopId = 'SOP-WI-ZIRCON-01';
    const rawText = '## §1 Limpieza de Boquillas de Ionizador Zircon\n\nUsar exclusivamente hisopos antiestáticos libres de pelusa con alcohol isopropílico grado electrónico al 99.9% cada 7 días y verificar balance offset STM3.1 menor a ±25V.';
    tenant.sopDocuments = [
      {
        id_sop_doc: sopId,
        tenant_id: tenant.tenant_id,
        codigo_documento: 'WI-ZIRCON-01',
        titulo: 'Protocolo Zircon para Boquillas Ionizador',
        version_doc: '1.0',
        estado_documento: 'BORRADOR',
        vigente_hasta: '2029-12-31',
        raw_text: rawText,
      },
    ];
    tenant.sopChunks = [];

    // En BORRADOR el Copiloto NO debe citarlo
    const beforeApprove = await runAgenticCopilot(db, tenant, session, {
      pregunta: '¿Cómo limpiar boquillas de ionizador Zircon según WI-ZIRCON-01?',
      modulo_contexto: 'sops',
    });
    assert.equal(
      beforeApprove.citations.some((c: { citation_ref: string }) => c.citation_ref.includes('WI-ZIRCON-01')),
      false
    );

    // Al promover a APROBADO se indexan sus chunks y el Copiloto lo cita en vivo
    tenant.sopDocuments[0].estado_documento = 'APROBADO';
    const chunks = chunkSopMarkdownText(rawText, {
      idSopDoc: sopId,
      tenantId: tenant.tenant_id,
      codigo: 'WI-ZIRCON-01',
      titulo: 'Protocolo Zircon para Boquillas Ionizador',
      tipoActivoTarget: 'IONIZADOR',
    });
    tenant.sopChunks.push(...chunks);

    const afterApprove = await runAgenticCopilot(db, tenant, session, {
      pregunta: '¿Cómo limpiar boquillas de ionizador Zircon según WI-ZIRCON-01?',
      modulo_contexto: 'sops',
    });
    assert.equal(
      afterApprove.citations.some((c: { citation_ref: string }) => c.citation_ref.includes('WI-ZIRCON-01')),
      true,
      'El Copiloto IA debe citar automáticamente el SOP recién promovido a APROBADO'
    );

    // Si el SOP vence (vigente_hasta < hoy), el Copiloto lo excluye automáticamente
    tenant.sopDocuments[0].vigente_hasta = '2020-01-01';
    const afterExpire = await runAgenticCopilot(db, tenant, session, {
      pregunta: '¿Cómo limpiar boquillas de ionizador Zircon según WI-ZIRCON-01?',
      modulo_contexto: 'sops',
    });
    assert.equal(
      afterExpire.citations.some((c: { citation_ref: string }) => c.citation_ref.includes('WI-ZIRCON-01')),
      false,
      'El Copiloto IA no debe citar SOPs vencidos'
    );
  });

  it('6. Cifrado BYOM AES-256-GCM reversible y alertas programadas leen contactos desde tenant.turnos', () => {
    const secret = 'sk-byom-live-enterprise-token-998877';
    const encrypted = encryptByomSecret(secret);
    assert.ok(encrypted?.startsWith('enc-v1:'));
    assert.notEqual(encrypted, secret);
    assert.equal(decryptByomSecret(encrypted), secret);
    assert.equal(decryptByomSecret('kms-v1:deadbeef1234567890abcdef'), null, 'Hashes legacy kms-v1 no deben enviarse como Bearer');

    const db = createInitialDatabase();
    const tenant = db.tenants['TNT-ELECTRO-01'];
    const asset = tenant.activos[0];
    asset.proxima_auditoria = new Date(Date.now() - 3600_000).toISOString();
    tenant.notificaciones = [];
    delete tenant.turnosPlanta;
    tenant.turnos = [
      {
        id_turno: 'TRN-REAL-1',
        id_planta: asset.id_planta,
        codigo_turno: 'T1',
        nombre_turno: 'Turno Matutino Real',
        hora_inicio: '00:00',
        hora_fin: '23:59',
        dias_operacion: [0, 1, 2, 3, 4, 5, 6],
        responsable_nombre: 'Ing. Carlos Vega',
        responsable_email: 'carlos.vega@electrotech-ems.com',
        activo: true,
        orden: 1,
      },
    ];
    const alerts = evaluateTenantScheduledNotifications(tenant, new Date());
    const matched = alerts.find((a: { id_activo: string }) => a.id_activo === asset.id_activo);
    assert.ok(matched);
    assert.equal(matched.responsable_turno?.responsable_nombre, 'Ing. Carlos Vega');
  });
});
