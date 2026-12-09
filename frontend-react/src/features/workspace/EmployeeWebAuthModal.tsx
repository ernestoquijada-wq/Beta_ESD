import React, { useState } from 'react';
import { toast } from 'sonner';
import { getViteEnv } from '../../core/config/viteEnv';
import type { DualLoginResponseDto } from '../../core/types/domain';
import { BrandIcon, Card } from '../../shared/ui/EnterpriseDesignSystem';
import {
  SelfRegisterAndWaitingRoomView,
  TempPinSetupStep,
  type GuidedAccessCatalogOption,
} from './auth/DualAccessSubViews';

export const UNASSIGNED_BASIC_BANNER_STORAGE_KEY = 'ESD_UNASSIGNED_BASIC_BANNER';

export interface EmployeeWebAuthModalProps {
  open: boolean;
  tenantId?: string;
  onClose: () => void;
  onOpenQuickFailureReport?: () => void;
  onOpenAdminChat?: () => void;
}

type ModalScreen =
  | 'DUAL_LOGIN'
  | 'TEMP_PIN_STEP'
  | 'ACTIVATE_PASS'
  | 'SELF_REGISTER_ALLOWED'
  | 'SELF_REGISTER_CLOSED'
  | 'UNASSIGNED_WAITING_ROOM';

export const EmployeeWebAuthModal: React.FC<EmployeeWebAuthModalProps> = ({
  open,
  tenantId,
  onClose,
  onOpenQuickFailureReport,
  onOpenAdminChat,
}) => {
  const apiBase = getViteEnv('VITE_AWS_API_BASE_URL', 'http://localhost:4000/v1');

  const [screen, setScreen] = useState<ModalScreen>('DUAL_LOGIN');
  const [loginMode, setLoginMode] = useState<'EMPLOYEE' | 'CORPORATE'>('EMPLOYEE');
  const [scanBadgeMode, setScanBadgeMode] = useState(false);

  // Campos de acceso por Número de Empleado / Gafete QR
  const [empNum, setEmpNum] = useState('EMP-9001');
  const [pin, setPin] = useState('');
  const [badgeCode, setBadgeCode] = useState('');

  // Campos de acceso con Correo de Empresa
  const [corpEmail, setCorpEmail] = useState('');
  const [corpPassword, setCorpPassword] = useState('');

  // Campos de Pase de Activación (QR + Código corto) sin correo
  const [passCode, setPassCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPersonalPin, setNewPersonalPin] = useState('');
  const [enableBiometric, setEnableBiometric] = useState(true);
  const [activationNotice, setActivationNotice] = useState<{
    securityCode?: string | null;
    biometricReady?: boolean;
  } | null>(null);

  // Contexto para paso 2 (PIN temporal) y sala de espera / auto-registro
  const [pendingContext, setPendingContext] = useState<{
    employeeNumber?: string | null;
    nombre?: string | null;
    email?: string | null;
    message: string;
    catalogs: GuidedAccessCatalogOption;
    submittedRequestId?: string | null;
  }>({
    message: '',
    catalogs: {},
  });

  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const finalizeSessionAndEnter = (
    res: DualLoginResponseDto,
    isUnassignedBasic: boolean = false
  ) => {
    if (!res.session?.jwt_token) return;
    sessionStorage.setItem(
      'ESD_CORPORATE_JWT_SESSION',
      JSON.stringify({
        jwtToken: res.session.jwt_token,
        jwtClaims: res.session.jwt_claims,
      })
    );
    if (isUnassignedBasic) {
      sessionStorage.setItem(
        UNASSIGNED_BASIC_BANNER_STORAGE_KEY,
        JSON.stringify({
          nombre: res.nombre || 'Colaborador',
          email: res.email || null,
          employee_number: res.employee_number || null,
          request_id: res.pending_request_id || null,
          message: res.message,
        })
      );
    } else {
      sessionStorage.removeItem(UNASSIGNED_BASIC_BANNER_STORAGE_KEY);
    }
    toast.success(res.message || 'Sesión iniciada correctamente');
    onClose();
    window.location.reload();
  };

  const applyDualLoginOutcome = (res: DualLoginResponseDto) => {
    if (res.outcome === 'AUTHENTICATED') {
      finalizeSessionAndEnter(res, false);
      return;
    }
    if (res.outcome === 'UNASSIGNED_WELCOME_BASIC') {
      finalizeSessionAndEnter(res, true);
      return;
    }
    if (res.outcome === 'REQUIRE_TEMP_PIN_CHANGE') {
      setPendingContext({
        employeeNumber: res.employee_number || empNum.trim().toUpperCase(),
        nombre: res.nombre,
        message: res.message,
        catalogs: {},
      });
      setScreen('TEMP_PIN_STEP');
      return;
    }
    if (
      res.outcome === 'SELF_REGISTER_ALLOWED' ||
      res.outcome === 'SELF_REGISTER_CLOSED' ||
      res.outcome === 'UNASSIGNED_WAITING_ROOM'
    ) {
      setPendingContext({
        employeeNumber: res.employee_number,
        nombre: res.nombre,
        email: res.email,
        message: res.message,
        catalogs: {
          available_plants: res.available_plants,
          available_areas: res.available_areas,
          available_shifts: res.available_shifts,
        },
        submittedRequestId: res.pending_request_id || null,
      });
      setScreen(res.outcome);
      return;
    }
    toast.error(res.error || res.message || 'No pudimos verificar tus datos de acceso.');
  };

  const handleEmployeeLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res: DualLoginResponseDto = await fetch(`${apiBase}/auth/dual-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant_id: tenantId,
          method: scanBadgeMode ? 'BADGE_QR' : 'EMPLOYEE_PIN',
          employee_number: scanBadgeMode ? undefined : empNum.trim().toUpperCase(),
          pin: scanBadgeMode ? undefined : pin.trim(),
          badge_code: scanBadgeMode ? badgeCode.trim().toUpperCase() : undefined,
        }),
      }).then((r) => r.json());
      applyDualLoginOutcome(res);
    } finally {
      setBusy(false);
    }
  };

  const handleCorporateLogin = async (
    method: 'CORPORATE_EMAIL' | 'SILENT_SSO',
    provider?: 'MICROSOFT' | 'GOOGLE'
  ) => {
    const emailToUse =
      corpEmail.trim() ||
      (provider === 'GOOGLE'
        ? 'nuevo.ingeniero@empresa.com'
        : 'carlos.mendoza@electrotech-ems.com');
    setBusy(true);
    try {
      const res: DualLoginResponseDto = await fetch(`${apiBase}/auth/dual-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant_id: tenantId,
          method,
          provider,
          email: emailToUse,
          password: corpPassword || undefined,
        }),
      }).then((r) => r.json());
      applyDualLoginOutcome(res);
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteTempPin = async (newPinValue: string) => {
    setBusy(true);
    try {
      const res: DualLoginResponseDto = await fetch(`${apiBase}/auth/temp-pin-setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant_id: tenantId,
          employee_number: pendingContext.employeeNumber,
          temporary_pin: pin.trim(),
          new_pin: newPinValue,
        }),
      }).then((r) => r.json());
      if (res.success) {
        applyDualLoginOutcome(res);
      } else {
        toast.error(res.error || 'No se pudo actualizar tu PIN personal.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleActivatePass = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const cleanPass = passCode.trim();
      const extractedToken = cleanPass.includes('token=')
        ? decodeURIComponent(cleanPass.split('token=')[1].split('&')[0])
        : cleanPass;
      const res = await fetch(`${apiBase}/auth/employee-activate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant_id: tenantId,
          employee_number: empNum.trim().toUpperCase(),
          onboarding_token: extractedToken,
          new_password: newPassword,
          new_pin: newPersonalPin.trim() || undefined,
          enable_totp: true,
          enable_passkey: enableBiometric,
        }),
      }).then((r) => r.json());

      if (res?.success) {
        setActivationNotice({
          securityCode: res.sample_current_totp_code,
          biometricReady: Boolean(res.passkey_enrolled),
        });
        toast.success('Tu cuenta quedó activada sin necesidad de correo electrónico.');
      } else {
        toast.error(res?.error || 'Código de Pase de Activación inválido o vencido.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleOpenSelfRegistration = async () => {
    setBusy(true);
    try {
      const res: DualLoginResponseDto = await fetch(`${apiBase}/auth/dual-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant_id: tenantId,
          method: 'EMPLOYEE_PIN',
          employee_number: 'EMP-NUEVO',
        }),
      }).then((r) => r.json());
      applyDualLoginOutcome({
        ...res,
        employee_number: '',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitAccessRequest = async (payload: {
    employee_number: string;
    nombre: string;
    email?: string | null;
    plant_id?: string;
    area_id?: string;
    area_name?: string;
    shift_id?: string;
  }) => {
    setBusy(true);
    try {
      const res = await fetch(`${apiBase}/auth/request-access`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenant_id: tenantId, ...payload }),
      }).then((r) => r.json());
      if (res?.success) {
        setPendingContext((prev) => ({
          ...prev,
          submittedRequestId: res.request?.request_id || 'SOLICITUD-ENVIADA',
        }));
        toast.success('Solicitud enviada a Bajas y Cambios Pendientes');
      } else {
        toast.error(res?.error || 'No se pudo enviar tu solicitud.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSendAdminMessage = async (payload: {
    employee_number?: string | null;
    nombre: string;
    email?: string | null;
    plant_id?: string;
    plant_name?: string;
    area_id?: string;
    area_name?: string;
    request_id?: string | null;
    message: string;
  }) => {
    setBusy(true);
    try {
      const res = await fetch(`${apiBase}/chat/admin-direct`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenant_id: tenantId, ...payload }),
      }).then((r) => r.json());
      if (res?.success) {
        toast.success('Mensaje enviado al Administrador de tu planta');
      } else {
        toast.error(res?.error || 'No se pudo entregar tu mensaje.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4">
      <Card className="w-full max-w-md p-5 space-y-4 text-xs bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Inicio de Sesión y Acceso de Planta
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Elige tu forma de entrar: Número de Empleado para piso o Correo de Empresa para oficina.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="text-slate-500 hover:text-slate-900 font-bold text-sm cursor-pointer"
          >
            ✕
          </button>
        </div>

        {screen === 'DUAL_LOGIN' && (
          <div className="space-y-3.5">
            {/* Selector Dual Principal desde el primer segundo */}
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setLoginMode('EMPLOYEE')}
                className={`py-2 px-2 rounded-lg font-bold text-[11px] cursor-pointer transition ${
                  loginMode === 'EMPLOYEE'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Entrar con Número de Empleado
              </button>
              <button
                type="button"
                onClick={() => setLoginMode('CORPORATE')}
                className={`py-2 px-2 rounded-lg font-bold text-[11px] cursor-pointer transition ${
                  loginMode === 'CORPORATE'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Entrar con Correo de Empresa
              </button>
            </div>

            {loginMode === 'EMPLOYEE' ? (
              <form onSubmit={handleEmployeeLogin} className="space-y-2.5">
                {!scanBadgeMode ? (
                  <>
                    <input
                      type="text"
                      required
                      value={empNum}
                      onChange={(e) => setEmpNum(e.target.value.toUpperCase())}
                      placeholder="Número de Empleado (ej. EMP-9001 o EMP-9050)"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
                    />
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={pin}
                      onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                      placeholder="PIN Secreto (4-6 dígitos)"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                    />
                    <div className="text-[10px] text-slate-500">
                      Demo planta: <code className="font-mono">EMP-9001</code> / PIN <code className="font-mono">2468</code> · Primer ingreso temporal: <code className="font-mono">EMP-9050</code> / PIN <code className="font-mono">0000</code>
                    </div>
                  </>
                ) : (
                  <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/70 p-3">
                    <div className="flex items-center gap-2 font-bold text-sky-950">
                      <BrandIcon name="qr" size={15} />
                      <span>Escaneo rápido de Gafete QR</span>
                    </div>
                    <input
                      type="text"
                      required
                      value={badgeCode}
                      onChange={(e) => setBadgeCode(e.target.value.toUpperCase())}
                      placeholder="Escanea o escribe código de gafete (ej. NFC-9001)"
                      className="w-full rounded-lg border border-sky-300 bg-white px-3 py-2 font-mono uppercase"
                    />
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 py-2 rounded-lg bg-[var(--token-brand-primary)] hover:opacity-95 text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    {busy ? 'Verificando...' : 'Entrar ahora'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setScanBadgeMode((prev) => !prev)}
                    className="px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <BrandIcon name="qr" size={14} />
                    <span>{scanBadgeMode ? 'Usar PIN' : 'Escanear Gafete QR'}</span>
                  </button>
                </div>

                <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={handleOpenSelfRegistration}
                    className="font-bold text-[var(--token-brand-primary)] hover:underline cursor-pointer"
                  >
                    ¿Eres nuevo? Solicitar acceso
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActivationNotice(null);
                      setScreen('ACTIVATE_PASS');
                    }}
                    className="font-semibold text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
                  >
                    Usar Pase de Activación (QR / Código)
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-3">
                {/* Inicio de Sesión Silencioso con Microsoft / Google */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleCorporateLogin('SILENT_SSO', 'MICROSOFT')}
                    className="py-2 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <BrandIcon name="shieldCheck" size={14} className="text-sky-700" />
                    <span>Continuar con Microsoft</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleCorporateLogin('SILENT_SSO', 'GOOGLE')}
                    className="py-2 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <BrandIcon name="globe" size={14} className="text-emerald-700" />
                    <span>Continuar con Google</span>
                  </button>
                </div>

                <p className="text-[10px] text-slate-500 text-center">
                  En equipos de empresa inicia sesión automáticamente durante tu turno laboral (en Kioscos compartidos aplica cierre automático).
                </p>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleCorporateLogin('CORPORATE_EMAIL');
                  }}
                  className="space-y-2 pt-2 border-t border-slate-200"
                >
                  <input
                    type="email"
                    required
                    value={corpEmail}
                    onChange={(e) => setCorpEmail(e.target.value)}
                    placeholder="Correo de empresa (ej. carlos.mendoza@electrotech-ems.com)"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                  <input
                    type="password"
                    value={corpPassword}
                    onChange={(e) => setCorpPassword(e.target.value)}
                    placeholder="Contraseña corporativa"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    {busy ? 'Iniciando sesión...' : 'Entrar con Correo de Empresa'}
                  </button>
                </form>

                {onOpenAdminChat && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAdminChat();
                    }}
                    className="w-full py-1.5 text-[11px] font-bold text-indigo-700 hover:underline cursor-pointer"
                  >
                    ¿Problemas para entrar? Hablar con el Administrador
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {screen === 'TEMP_PIN_STEP' && (
          <TempPinSetupStep
            employeeNumber={pendingContext.employeeNumber || empNum}
            employeeName={pendingContext.nombre}
            temporaryPin={pin}
            busy={busy}
            onSubmitNewPin={handleCompleteTempPin}
            onBack={() => setScreen('DUAL_LOGIN')}
          />
        )}

        {screen === 'ACTIVATE_PASS' && (
          <form onSubmit={handleActivatePass} className="space-y-2.5">
            <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-3 space-y-1">
              <div className="font-bold text-indigo-950">
                Activación sin correo · Pase de Activación (QR + Código corto)
              </div>
              <p className="text-[11px] text-indigo-900">
                Usa el código corto o QR que te compartió tu administrador para crear tu contraseña y activar la huella/FaceID de tu dispositivo.
              </p>
            </div>
            <input
              type="text"
              required
              value={empNum}
              onChange={(e) => setEmpNum(e.target.value.toUpperCase())}
              placeholder="Número de Empleado (ej. EMP-9001)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
            />
            <input
              type="text"
              required
              value={passCode}
              onChange={(e) => setPassCode(e.target.value)}
              placeholder="Código corto del Pase de Activación (ej. ACT-XXXX)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
            />
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Crea tu contraseña personal (mín. 8 caracteres)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={newPersonalPin}
              onChange={(e) => setNewPersonalPin(e.target.value.replace(/\D/g, ''))}
              placeholder="PIN Secreto personal para Kiosco (4 dígitos, opcional)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
            />
            <label className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={enableBiometric}
                onChange={(e) => setEnableBiometric(e.target.checked)}
              />
              <span>Activar huella o FaceID de este dispositivo (Passkey)</span>
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setScreen('DUAL_LOGIN')}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-bold cursor-pointer"
              >
                Volver
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Activando...' : 'Activar mi cuenta'}
              </button>
            </div>
            {activationNotice && (
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-[11px] space-y-1 text-emerald-950">
                <div className="font-bold">Cuenta activada correctamente sin correo</div>
                {activationNotice.biometricReady && (
                  <div>Huella / FaceID del dispositivo lista para tus próximos ingresos.</div>
                )}
                {activationNotice.securityCode && (
                  <div>
                    Código de seguridad actual:{' '}
                    <strong className="font-mono">{activationNotice.securityCode}</strong>
                  </div>
                )}
              </div>
            )}
          </form>
        )}

        {(screen === 'SELF_REGISTER_ALLOWED' ||
          screen === 'SELF_REGISTER_CLOSED' ||
          screen === 'UNASSIGNED_WAITING_ROOM') && (
          <SelfRegisterAndWaitingRoomView
            mode={screen}
            initialEmployeeNumber={pendingContext.employeeNumber}
            initialName={pendingContext.nombre}
            initialEmail={pendingContext.email}
            message={pendingContext.message}
            catalogs={pendingContext.catalogs}
            busy={busy}
            submittedRequestId={pendingContext.submittedRequestId}
            onSubmitRequest={handleSubmitAccessRequest}
            onSendAdminMessage={handleSendAdminMessage}
            onOpenQuickFailureReport={onOpenQuickFailureReport}
            onBack={() => setScreen('DUAL_LOGIN')}
          />
        )}
      </Card>
    </div>
  );
};
