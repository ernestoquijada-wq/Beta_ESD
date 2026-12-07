import React, { useState } from 'react';
import { toast } from 'sonner';
import { getViteEnv } from '../../core/config/viteEnv';
import { Card } from '../../shared/ui/EnterpriseDesignSystem';

export interface EmployeeWebAuthModalProps {
  open: boolean;
  tenantId?: string;
  onClose: () => void;
}

export const EmployeeWebAuthModal: React.FC<EmployeeWebAuthModalProps> = ({
  open,
  tenantId,
  onClose,
}) => {
  const apiBase = getViteEnv('VITE_AWS_API_BASE_URL', 'http://localhost:4000/v1');
  const [tab, setTab] = useState<'login' | 'activate'>('login');
  const [empNum, setEmpNum] = useState('EMP-9001');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [usePasskey, setUsePasskey] = useState(false);

  // Activación con Token/QR único
  const [onboardingToken, setOnboardingToken] = useState('');
  const [newPin, setNewPin] = useState('');
  const [activationResult, setActivationResult] = useState<{
    totp_secret?: string;
    totp_otpauth_uri?: string | null;
    sample_current_totp_code?: string | null;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch(`${apiBase}/auth/employee-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant_id: tenantId,
          employee_number: empNum.trim().toUpperCase(),
          password,
          totp_code: usePasskey ? undefined : totpCode.trim(),
          passkey_assertion: usePasskey ? `webauthn-biometric-${Date.now()}` : undefined,
        }),
      }).then((r) => r.json());

      if (res?.success && res.session?.jwt_token) {
        sessionStorage.setItem(
          'ESD_CORPORATE_JWT_SESSION',
          JSON.stringify({ jwtToken: res.session.jwt_token, jwtClaims: res.session.jwt_claims })
        );
        toast.success(`Sesión Web iniciada por ID Empleado (${res.session.employee_number}) · ${res.session.auth_method}`);
        onClose();
        window.location.reload();
      } else {
        toast.error(res?.error || 'Credenciales o TOTP inválidos');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch(`${apiBase}/auth/employee-activate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant_id: tenantId,
          employee_number: empNum.trim().toUpperCase(),
          onboarding_token: onboardingToken.trim(),
          new_password: password,
          new_pin: newPin.trim() || undefined,
          enable_totp: true,
          enable_passkey: usePasskey,
        }),
      }).then((r) => r.json());

      if (res?.success) {
        setActivationResult(res);
        toast.success('Cuenta Web + TOTP/Passkey activada sin correo corporativo');
      } else {
        toast.error(res?.error || 'Token de activación inválido');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
      <Card className="w-full max-w-md p-5 space-y-4 text-xs bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Acceso Web por Número de Empleado (TOTP / Passkey)</h3>
            <p className="text-[11px] text-slate-500">
              Sin correo corporativo obligatorio · Listo para Step-Up MFA en cierres CAPA y aprobaciones SOP.
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-500 hover:text-slate-900 font-bold text-sm cursor-pointer">
            ✕
          </button>
        </div>

        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setTab('login')}
            className={`flex-1 py-1.5 rounded-lg font-bold cursor-pointer ${
              tab === 'login' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            Iniciar Sesión (TOTP / Passkey)
          </button>
          <button
            type="button"
            onClick={() => setTab('activate')}
            className={`flex-1 py-1.5 rounded-lg font-bold cursor-pointer ${
              tab === 'activate' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            Activar Token/QR Único
          </button>
        </div>

        {tab === 'login' ? (
          <form onSubmit={handleLogin} className="space-y-2.5">
            <input
              type="text"
              required
              value={empNum}
              onChange={(e) => setEmpNum(e.target.value.toUpperCase())}
              placeholder="ID Empleado (ej. EMP-9001)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
            />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Contraseña Personal"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            {!usePasskey && (
              <input
                type="text"
                required
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="Código TOTP 6 dígitos (App Autenticadora)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            )}
            <label className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
              <input type="checkbox" checked={usePasskey} onChange={(e) => setUsePasskey(e.target.checked)} />
              <span>Usar Passkey Biométrico enrolado en lugar de TOTP</span>
            </label>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer"
            >
              {busy ? 'Autenticando...' : 'Entrar al Workspace'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleActivate} className="space-y-2.5">
            <input
              type="text"
              required
              value={empNum}
              onChange={(e) => setEmpNum(e.target.value.toUpperCase())}
              placeholder="ID Empleado"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
            />
            <input
              type="text"
              required
              value={onboardingToken}
              onChange={(e) => setOnboardingToken(e.target.value)}
              placeholder="Token único de onboarding (ej. ACT-XXXX)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
            />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Nueva Contraseña Personal (mín. 8 caracteres)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="password"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="PIN personal Kiosco opcional (4-8 dígitos)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
            />
            <label className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
              <input type="checkbox" checked={usePasskey} onChange={(e) => setUsePasskey(e.target.checked)} />
              <span>Enrolar también Passkey biométrico</span>
            </label>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2 rounded-lg bg-indigo-600 text-white font-bold cursor-pointer"
            >
              {busy ? 'Activando...' : 'Activar Contraseña + TOTP'}
            </button>
            {activationResult && (
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 font-mono text-[10px] space-y-1">
                <div className="font-bold text-emerald-900">TOTP Enrolado Correctamente</div>
                <div>Secret: {activationResult.totp_secret}</div>
                <div>Código TOTP actual (QA): <strong>{activationResult.sample_current_totp_code}</strong></div>
              </div>
            )}
          </form>
        )}
      </Card>
    </div>
  );
};
