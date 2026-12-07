import React, { useState } from 'react';
import { toast } from 'sonner';
import type { QrGateEvaluateResult } from '../../../core/types/domain';
import { Card } from '../../../shared/ui/EnterpriseDesignSystem';

export interface QrSmartOnboardingGateCardProps {
  apiBase: string;
  assetCode: string;
  inviteToken?: string;
  onEnterKioskAudit?: (assetId: string) => void;
}

export const QrSmartOnboardingGateCard: React.FC<QrSmartOnboardingGateCardProps> = ({
  apiBase,
  assetCode,
  inviteToken,
  onEnterKioskAudit,
}) => {
  const [empNum, setEmpNum] = useState('');
  const [gateRes, setGateRes] = useState<QrGateEvaluateResult | null>(null);
  const [loading, setLoading] = useState(false);

  // Inputs para Primer Acceso PIN o Auto-Registro
  const [pin, setPin] = useState('');
  const [fullName, setFullName] = useState('');
  const [emailOpt, setEmailOpt] = useState('');
  const [pinReady, setPinReady] = useState(false);
  const [registeredPending, setRegisteredPending] = useState(false);

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empNum.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/qr-gate/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_activo: assetCode.trim().toUpperCase(),
          employee_number: empNum.trim().toUpperCase(),
        }),
      }).then((r) => r.json() as Promise<QrGateEvaluateResult>);
      setGateRes(res);
      if (!res.success) toast.error(res.error || 'No se pudo evaluar el QR Gate');
    } finally {
      setLoading(false);
    }
  };

  const handleSetupFirstPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gateRes) return;
    const res = await fetch(`${apiBase}/qr-gate/first-access-pin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tenant_id: gateRes.context.tenant_id,
        employee_number: empNum.trim().toUpperCase(),
        pin: pin.trim(),
      }),
    }).then((r) => r.json());
    if (res?.success) {
      setPinReady(true);
      toast.success('PIN personal configurado. Ya puedes ingresar directo a la auditoría del activo.');
    } else {
      toast.error(res?.error || 'Error configurando PIN');
    }
  };

  const handleVerifyPinAndEnter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gateRes) return;
    const res = await fetch(`${apiBase}/auth/kiosk-pin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tenant_id: gateRes.context.tenant_id,
        employee_number: empNum.trim().toUpperCase(),
        pin: pin.trim(),
        plant_id: gateRes.context.plant_id,
        asset_id: gateRes.context.asset_id,
      }),
    }).then((r) => r.json());
    if (res?.success) {
      toast.success(`Acceso autorizado para ${res.nombre}. Abriendo auditoría de ${gateRes.context.asset_id}...`);
      if (onEnterKioskAudit) {
        onEnterKioskAudit(gateRes.context.asset_id);
      } else if (typeof window !== 'undefined') {
        window.location.href = `/?module=kiosco&asset=${encodeURIComponent(gateRes.context.asset_id)}`;
      }
    } else {
      toast.error(res?.error || 'PIN inválido');
    }
  };

  const handleSubmitSelfRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !empNum.trim()) return;
    const res = await fetch(`${apiBase}/qr-gate/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tenant_id: gateRes?.context.tenant_id,
        employee_number: empNum.trim().toUpperCase(),
        nombre: fullName.trim(),
        email: emailOpt.trim() || null,
        plant_id: gateRes?.context.plant_id,
        org_node_id: gateRes?.context.org_node_id,
        asset_id: gateRes?.context.asset_id || assetCode,
        invite_token: inviteToken || undefined,
        pin: pin.trim() || undefined,
      }),
    }).then((r) => r.json());
    if (res?.success) {
      setRegisteredPending(true);
      toast.success('Solicitud enviada a la Bandeja de Aprobación del Supervisor/Admin');
    } else {
      toast.error(res?.error || 'No se pudo enviar la solicitud');
    }
  };

  return (
    <Card className="p-4 border-sky-200 bg-sky-50/40 space-y-3 text-xs">
      <div>
        <div className="font-bold text-sky-950">
          QR Smart Onboarding Gate — Acceso Operativo por Número de Empleado ({assetCode})
        </div>
        <div className="text-[11px] text-slate-600">
          ¿Eres colaborador de planta y deseas auditar este equipo o solicitar acceso? Ingresa tu Número de Empleado sin exponer datos sensibles.
        </div>
      </div>

      <form onSubmit={handleEvaluate} className="flex gap-2">
        <input
          type="text"
          value={empNum}
          onChange={(e) => setEmpNum(e.target.value.toUpperCase())}
          placeholder="Número de Empleado (ej. EMP-9001)"
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono uppercase"
        />
        <button
          type="submit"
          disabled={loading}
          className="px-4 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer disabled:opacity-50"
        >
          {loading ? 'Evaluando...' : 'Validar Acceso QR'}
        </button>
      </form>

      {gateRes?.success && (
        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
              Política Activa: {gateRes.gate_mode}
            </span>
            <span className="text-[11px] font-mono text-slate-500">
              {gateRes.context.plant_name} · {gateRes.context.quadrant_path || gateRes.context.asset_id}
            </span>
          </div>
          <p className="text-xs text-slate-800 font-medium">{gateRes.message}</p>

          {gateRes.action === 'PROMPT_FIRST_ACCESS_PIN_SETUP' && !pinReady && (
            <form onSubmit={handleSetupFirstPin} className="flex gap-2">
              <input
                type="password"
                required
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Crea tu PIN personal (4-8 dígitos)"
                className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
              />
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer">
                Guardar PIN y Entrar
              </button>
            </form>
          )}

          {(gateRes.action === 'PROMPT_PIN_VERIFY' || pinReady) && (
            <form onSubmit={handleVerifyPinAndEnter} className="flex gap-2">
              <input
                type="password"
                required
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Ingresa tu PIN personal"
                className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
              />
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-sky-700 text-white font-bold cursor-pointer">
                Abrir Auditoría de {gateRes.context.asset_id}
              </button>
            </form>
          )}

          {gateRes.action === 'ALLOW_SELF_REGISTRATION' && !registeredPending && (
            <form onSubmit={handleSubmitSelfRegister} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Tu Nombre Completo *"
                className="rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
              <input
                type="email"
                value={emailOpt}
                onChange={(e) => setEmailOpt(e.target.value)}
                placeholder="Correo (Opcional)"
                className="rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="PIN personal deseado (opcional)"
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
              />
              <button type="submit" className="py-1.5 rounded-lg bg-indigo-600 text-white font-bold cursor-pointer">
                Solicitar Alta para {gateRes.context.plant_name}
              </button>
            </form>
          )}

          {(gateRes.action === 'PENDING_APPROVAL_TRIAJE_ONLY' || registeredPending) && (
            <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900 font-semibold">
              Estatus en espera de aprobación RBAC: puedes usar el formulario de Triaje QR de abajo, pero cierres y firmas oficiales permanecen bloqueados.
            </div>
          )}

          {gateRes.action === 'BLOCKED_NOTIFY_SUPERVISOR' && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] text-rose-800 font-semibold">
              Acceso operativo bloqueado (Planta Cerrada). {gateRes.supervisor_notified ? 'Se envió notificación directa al supervisor del cuadrante con tu Número de Empleado y activo escaneado.' : ''}
            </div>
          )}
        </div>
      )}
    </Card>
  );
};
