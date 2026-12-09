import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { createInitialDatabase } from '../cloud-simulator-api/seedData.mjs';
import {
  completeTempPinSetup,
  ensureAccessChatState,
  extractChatMentions,
  getChatConnectorsConfigRecord,
  listInternalChatThreads,
  openOrCreateChatThread,
  performDualAccessLogin,
  postInternalChatMessage,
  resolveAccessFromChatThread,
  saveAccessGovernancePolicyRecord,
  saveChatConnectorsConfigRecord,
  submitGuidedAccessRequest,
  testChatConnectorWebhookRecord,
} from '../cloud-simulator-api/accessChatEngine.mjs';
import {
  activateEmployeeWebCredentials,
  issueEmployeeOnboardingToken,
} from '../cloud-simulator-api/iamLifecycleAuthEngine.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('Unit 34 — Acceso Dual/Silencioso, Activación Sin Correo, Usuarios Sin Perfil y Chat Contextual', () => {
  it('1. Primer ingreso con PIN temporal (EMP-9050 / 0000) guía a definir PIN personal de 4 dígitos y autentica', () => {
    const db = createInitialDatabase();
    const tenant = db.tenants['TNT-ELECTRO-01'];
    ensureAccessChatState(tenant);

    const firstAttempt = performDualAccessLogin(tenant, {
      method: 'EMPLOYEE_PIN',
      employee_number: 'EMP-9050',
      pin: '0000',
    });
    assert.equal(firstAttempt.success, true);
    assert.equal(firstAttempt.outcome, 'REQUIRE_TEMP_PIN_CHANGE');

    const samePinRejected = completeTempPinSetup(tenant, {
      employee_number: 'EMP-9050',
      temporary_pin: '0000',
      new_pin: '0000',
    });
    assert.equal(samePinRejected.success, false);

    const upgraded = completeTempPinSetup(tenant, {
      employee_number: 'EMP-9050',
      temporary_pin: '0000',
      new_pin: '4829',
    });
    assert.equal(upgraded.success, true);
    assert.equal(upgraded.outcome, 'AUTHENTICATED');
    assert.equal(upgraded.employee_number, 'EMP-9050');
  });

  it('2. Pase de Activación sin correo (QR + Código corto) activa contraseña y huella/FaceID', () => {
    const db = createInitialDatabase();
    const tenant = db.tenants['TNT-ELECTRO-01'];
    ensureAccessChatState(tenant);

    const issued = issueEmployeeOnboardingToken(tenant, 'EMP-9050', 72);
    assert.equal(issued.success, true);
    assert.ok(issued.onboarding_token.startsWith('ACT-'));
    assert.ok(issued.qr_activation_payload.includes('EMP-9050'));

    const activated = activateEmployeeWebCredentials(tenant, {
      employee_number: 'EMP-9050',
      onboarding_token: issued.onboarding_token,
      new_password: 'MiClaveSegura2026!',
      new_pin: '5511',
      enable_totp: true,
      enable_passkey: true,
    });
    assert.equal(activated.success, true);
    assert.equal(activated.passkey_enrolled, true);
  });

  it('3. Usuario nuevo respeta Auto-Registro abierto vs cerrado y usuario corporativo sin perfil aplica Modo Bienvenida vs Sala de Espera', () => {
    const db = createInitialDatabase();
    const tenant = db.tenants['TNT-ELECTRO-01'];
    ensureAccessChatState(tenant);

    // Auto-registro cerrado
    saveAccessGovernancePolicyRecord(tenant, {
      allow_self_registration: false,
      unassigned_role_mode: 'WELCOME_BASIC_ACCESS',
    });
    const closedRes = performDualAccessLogin(tenant, {
      method: 'EMPLOYEE_PIN',
      employee_number: 'EMP-DESCONOCIDO',
      pin: '1234',
    });
    assert.equal(closedRes.outcome, 'SELF_REGISTER_CLOSED');

    // Auto-registro abierto -> formulario 3 campos -> entra a Bajas y Cambios Pendientes
    saveAccessGovernancePolicyRecord(tenant, {
      allow_self_registration: true,
      unassigned_role_mode: 'WELCOME_BASIC_ACCESS',
    });
    const openRes = performDualAccessLogin(tenant, {
      method: 'EMPLOYEE_PIN',
      employee_number: 'EMP-9988',
      pin: '1234',
    });
    assert.equal(openRes.outcome, 'SELF_REGISTER_ALLOWED');
    assert.equal(openRes.can_report_quick_failure, true);

    const submitted = submitGuidedAccessRequest(tenant, {
      employee_number: 'EMP-9988',
      nombre: 'Jorge Morales',
      shift_id: 'Matutino',
    });
    assert.equal(submitted.success, true);
    assert.ok(
      tenant.qrOnboardingRequests.some((r: any) => r.employee_number === 'EMP-9988' && r.status === 'PENDING')
    );

    // Usuario corporativo verificado (Google) sin perfil -> Modo Bienvenida (Recomendado)
    const welcomeRes = performDualAccessLogin(tenant, {
      method: 'SILENT_SSO',
      provider: 'GOOGLE',
      email: 'nuevo.ingeniero@empresa.com',
    });
    assert.equal(welcomeRes.outcome, 'UNASSIGNED_WELCOME_BASIC');
    assert.equal(welcomeRes.session?.unassigned_basic_mode, true);
    assert.equal(welcomeRes.can_report_quick_failure, true);

    // Modo Sala de Espera Guiada (Estricto)
    saveAccessGovernancePolicyRecord(tenant, {
      unassigned_role_mode: 'GUIDED_WAITING_ROOM',
    });
    const waitingRes = performDualAccessLogin(tenant, {
      method: 'SILENT_SSO',
      provider: 'MICROSOFT',
      email: 'otra.persona@empresa.com',
    });
    assert.equal(waitingRes.outcome, 'UNASSIGNED_WAITING_ROOM');
    assert.ok((waitingRes.available_plants || []).length > 0);
  });

  it('4. Chat interno contextual (Google Chat) con @menciones, resolución en 1 clic ("Corregir Área y Aprobar") y conector Google Chat / Teams', () => {
    const db = createInitialDatabase();
    const tenant = db.tenants['TNT-ELECTRO-01'];
    ensureAccessChatState(tenant);

    // Conector Google Chat configurado y probado
    const savedConn = saveChatConnectorsConfigRecord(tenant, {
      connectors: [
        {
          provider: 'GOOGLE_CHAT',
          enabled: true,
          webhook_url: 'https://chat.googleapis.com/v1/spaces/AAA/messages?key=demo',
          channel_name: 'Alertas Planta Guadalajara',
          notify_access_requests: true,
          notify_unassigned_messages: true,
          notify_critical_failures: true,
        },
      ],
    });
    assert.equal(savedConn.success, true);
    const testSend = testChatConnectorWebhookRecord(tenant, 'GOOGLE_CHAT');
    assert.equal(testSend.success, true);
    assert.equal(getChatConnectorsConfigRecord(tenant).config.connectors[0].last_delivery_status, 'OK');

    // Hilo directo con el Administrador + @menciones + evidencia
    const created = openOrCreateChatThread(
      tenant,
      {
        channel_type: 'ADMIN_DIRECT',
        subject_employee_number: 'EMP-9120',
        subject_user_name: 'Sofía Ramírez',
        request_id: 'REQ-CHAT-DEMO-01',
      },
      { nombre: 'Sofía Ramírez', employee_number: 'EMP-9120', role_label: 'Solicitud pendiente' }
    );
    assert.equal(created.success, true);

    const posted = postInternalChatMessage(
      tenant,
      {
        thread_id: created.thread.thread_id,
        body: 'Hola @Administrador @Supervisor, me equivoqué de área, soy de Línea 2.',
        attachments: [{ id: 'ATT-1', label: 'Gafete_Linea2.jpg', kind: 'IMAGE' }],
      },
      { nombre: 'Sofía Ramírez', employee_number: 'EMP-9120', role_label: 'Solicitud pendiente' }
    );
    assert.equal(posted.success, true);
    assert.deepEqual(extractChatMentions(posted.message.body), ['Administrador', 'Supervisor']);

    // Resolución dentro del mismo chat: corrige área, asigna perfil y aprueba
    const resolved = resolveAccessFromChatThread(
      tenant,
      {
        thread_id: created.thread.thread_id,
        plant_id: tenant.plantas[0].id_planta,
        area_name: 'Línea 2 Ensamble',
        role_template_id: 'TPL-FLOOR-AUDITOR',
      },
      { nombre: 'Carlos Mendoza', role_label: 'Administrador' }
    );
    assert.equal(resolved.success, true);
    assert.equal(resolved.thread.status, 'RESOLVED');
    assert.equal(resolved.thread.area_name, 'Línea 2 Ensamble');
    assert.ok(resolved.thread.messages.some((m: any) => m.kind === 'SYSTEM_ACTION'));

    const listed = listInternalChatThreads(tenant, { channel_type: 'ADMIN_DIRECT' });
    assert.equal(listed.success, true);
    assert.ok(listed.threads.every((t: any) => t.tenant_id === tenant.tenant_id));
  });

  it('5. Lenguaje humano y limpio: cero jerga técnica visible en pantallas de acceso y chat', () => {
    const uiFiles = [
      'frontend-react/src/features/workspace/EmployeeWebAuthModal.tsx',
      'frontend-react/src/features/workspace/auth/DualAccessSubViews.tsx',
      'frontend-react/src/features/chat/InternalTeamChatDrawer.tsx',
      'frontend-react/src/features/admin/AccessAndChatGovernancePanel.tsx',
    ];
    const forbiddenUserText = [
      'TOTP',
      'Token JIT',
      'SSO Payload',
      'Provisioning',
      'Plantilla RBAC',
      'Socket',
      'Tenant Plane',
    ];

    for (const rel of uiFiles) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      for (const word of forbiddenUserText) {
        assert.equal(
          src.includes(word),
          false,
          `${rel} no debe mostrar jerga técnica "${word}"`
        );
      }
    }

    const modalSrc = fs.readFileSync(path.join(ROOT, uiFiles[0]), 'utf8');
    assert.ok(modalSrc.includes('Entrar con Número de Empleado'));
    assert.ok(modalSrc.includes('Entrar con Correo de Empresa'));
    assert.ok(modalSrc.includes('Escanear Gafete QR'));
    assert.ok(modalSrc.includes('Continuar con Microsoft'));
    assert.ok(modalSrc.includes('Continuar con Google'));

    const chatSrc = fs.readFileSync(path.join(ROOT, uiFiles[2]), 'utf8');
    assert.ok(chatSrc.includes('Hablar con el Administrador'));
    assert.ok(chatSrc.includes('Corregir Área y Aprobar'));
  });
});
