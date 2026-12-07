import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../../core/context/EnterpriseProviders';
import type { KioskPinAuthResult } from '../../../core/types/domain';
import { Card } from '../../../shared/ui/EnterpriseDesignSystem';

export interface KioskAuthenticatedOperator {
  employee_number: string;
  nombre: string;
  auth_method: 'EMPLOYEE_PIN' | 'NFC_BADGE_PIN';
  effective_role: string;
  inactivity_lock_seconds: number;
  auto_lock_after_audit: boolean;
  inherited_audits: NonNullable<KioskPinAuthResult['inherited_audits']>;
}

export interface KioskEmployeePinGateProps {
  activeOperator: KioskAuthenticatedOperator | null;
  plantId?: string;
  assetId?: string;
  onAuthenticated: (operator: KioskAuthenticatedOperator) => void;
  onLocked: (reason: string) => void;
}

export const KioskEmployeePinGate: React.FC<KioskEmployeePinGateProps> = ({
  activeOperator,
  plantId,
  assetId,
  onAuthenticated,
  onLocked,
}) => {
  const { repositories } = useEnterpriseContext();
  const [mode, setMode] = useState<'EMPLOYEE_ID' | 'NFC_QR'>('EMPLOYEE_ID');
  const [identifier, setIdentifier] = useState('');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(45);
  const lastActivityRef = useRef<number>(Date.now());

  // Auto-Lock por inactividad (45s configurable)
  useEffect(() => {
    if (!activeOperator) return;
    const limitSec = activeOperator.inactivity_lock_seconds || 45;
    lastActivityRef.current = Date.now();
    setSecondsLeft(limitSec);

    const resetActivity = () => {
      lastActivityRef.current = Date.now();
    };
    window.addEventListener('pointerdown', resetActivity);
    window.addEventListener('keydown', resetActivity);

    const timer = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - lastActivityRef.current) / 1000);
      const rem = Math.max(0, limitSec - elapsed);
      setSecondsLeft(rem);
      if (rem === 0) {
        window.clearInterval(timer);
        toast.info(`Kiosco bloqueado automáticamente tras ${limitSec}s de inactividad (ALCOA+)`);
        onLocked('INACTIVITY_TIMEOUT');
      }
    }, 1000);

    return () => {
      window.removeEventListener('pointerdown', resetActivity);
      window.removeEventListener('keydown', resetActivity);
      window.clearInterval(timer);
    };
  }, [activeOperator, onLocked]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !pin.trim()) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await repositories.iamOrg.authenticateKioskByEmployeePin({
        employee_number: mode === 'EMPLOYEE_ID' ? identifier.trim().toUpperCase() : undefined,
        badge_code: mode === 'NFC_QR' ? identifier.trim().toUpperCase() : undefined,
        pin: pin.trim(),
        plant_id: plantId,
        asset_id: assetId,
      });
      if (res?.success && res.employee_number) {
        onAuthenticated({
          employee_number: res.employee_number,
          nombre: res.nombre || res.employee_number,
          auth_method: res.auth_method || 'EMPLOYEE_PIN',
          effective_role: res.effective_role || 'AUDITOR',
          inactivity_lock_seconds: res.inactivity_lock_seconds || 45,
          auto_lock_after_audit: res.auto_lock_after_audit !== false,
          inherited_audits: res.inherited_audits || [],
        });
        setPin('');
        toast.success(`Operador verificado: ${res.nombre} (${res.employee_number})`);
      } else {
        setErrorMsg(res?.error || 'Credencial de operador inválida.');
      }
    } finally {
      setLoading(false);
    }
  };

  if (activeOperator) {
    return (
      <Card className="p-3 bg-emerald-50/70 border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded-full bg-emerald-700 text-white font-mono text-[10px] font-bold">
              ALCOA+ VERIFICADO · {activeOperator.auth_method}
            </span>
            <span className="font-bold text-emerald-950">
              {activeOperator.nombre} ({activeOperator.employee_number})
            </span>
          </div>
          {activeOperator.inherited_audits.length > 0 && (
            <div className="text-[11px] text-emerald-900">
              Rondas heredadas de tu grupo/turno:{' '}
              <strong>{activeOperator.inherited_audits.map((a) => a.schedule_name).join(' · ')}</strong>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] px-2 py-1 rounded bg-white border border-emerald-300 text-emerald-900 font-bold">
            Auto-Lock: {secondsLeft}s
          </span>
          <button
            type="button"
            onClick={() => onLocked('MANUAL_LOCK')}
            className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold text-[11px] cursor-pointer"
          >
            Bloquear Kiosco
          </button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-3.5 bg-slate-50 border-slate-200 space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-bold text-slate-900">
            Identificación Anti-Suplantación de Piso (ALCOA+ · ID Empleado + PIN / Gafete NFC-QR)
          </div>
          <div className="text-[11px] text-slate-500">
            Bloqueo temporal tras 3 intentos fallidos · Auto-Lock 45s por inactividad y cierre automático al finalizar auditoría. (Demo piso: <code className="font-mono">EMP-9001</code> / PIN <code className="font-mono">2468</code>)
          </div>
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setMode('EMPLOYEE_ID')}
            className={`px-2 py-1 rounded border text-[10px] font-bold cursor-pointer ${
              mode === 'EMPLOYEE_ID' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-300'
            }`}
          >
            ID Empleado + PIN
          </button>
          <button
            type="button"
            onClick={() => setMode('NFC_QR')}
            className={`px-2 py-1 rounded border text-[10px] font-bold cursor-pointer ${
              mode === 'NFC_QR' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-300'
            }`}
          >
            Gafete NFC/QR + PIN
          </button>
        </div>
      </div>

      <form onSubmit={handleUnlock} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
        <input
          type="text"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value.toUpperCase())}
          placeholder={mode === 'EMPLOYEE_ID' ? 'Número de Empleado (ej. EMP-9001)' : 'UID Gafete NFC/QR (ej. NFC-9001)'}
          className="sm:col-span-5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono uppercase"
        />
        <input
          type="password"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          placeholder="PIN Secreto (4-8 dígitos)"
          className="sm:col-span-4 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
        />
        <button
          type="submit"
          disabled={loading}
          className="sm:col-span-3 py-1.5 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-50"
        >
          {loading ? 'Validando...' : 'Autenticar Operador'}
        </button>
      </form>
      {errorMsg && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-1.5 text-[11px] font-semibold text-rose-800">
          {errorMsg}
        </div>
      )}
    </Card>
  );
};
