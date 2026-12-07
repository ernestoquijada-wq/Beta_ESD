import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../../core/context/EnterpriseProviders';
import type { KioskPinAuthResult } from '../../../core/types/domain';
import { BrandIcon, Card } from '../../../shared/ui/EnterpriseDesignSystem';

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
        toast.info(`Sesión de inspector cerrada automáticamente tras ${limitSec}s de inactividad`);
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
        toast.success(`Inspector verificado: ${res.nombre} (${res.employee_number})`);
      } else {
        setErrorMsg(res?.error || 'Credencial de inspector inválida.');
      }
    } finally {
      setLoading(false);
    }
  };

  // Estado verificado: colapsado en una píldora limpia de encabezado
  if (activeOperator) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/85 px-3 py-1.5 text-xs text-emerald-950 shadow-2xs">
          <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
          <span className="font-semibold">
            Inspector activo:{' '}
            <strong className="font-mono font-extrabold text-emerald-900">
              {activeOperator.employee_number}
            </strong>
          </span>
          {activeOperator.nombre && activeOperator.nombre !== activeOperator.employee_number && (
            <span className="hidden sm:inline text-emerald-800">
              · {activeOperator.nombre}
            </span>
          )}
          <span className="text-emerald-300" aria-hidden="true">
            ·
          </span>
          <button
            type="button"
            onClick={() => onLocked('MANUAL_LOCK')}
            className="font-bold text-emerald-900 hover:text-rose-700 hover:underline cursor-pointer transition"
          >
            Cerrar sesión
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px]">
          {activeOperator.inherited_audits.length > 0 && (
            <span className="hidden md:inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2.5 py-1 text-sky-900 font-medium">
              Rondas de turno:{' '}
              <strong>{activeOperator.inherited_audits.map((a) => a.schedule_name).join(' · ')}</strong>
            </span>
          )}
          <span
            className="font-mono px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600 font-semibold"
            title="Cierre automático por inactividad"
          >
            Auto-cierre {secondsLeft}s
          </span>
        </div>
      </div>
    );
  }

  // Estado sin verificar: franja compacta de 1 sola línea
  return (
    <Card className="px-3 py-2 bg-slate-50/90 border-slate-200 space-y-1.5 text-xs">
      <form
        onSubmit={handleUnlock}
        className="flex flex-wrap lg:flex-nowrap items-center gap-2"
      >
        <div
          className="inline-flex items-center gap-1.5 shrink-0"
          title="Bloqueo temporal tras 3 intentos fallidos y cierre automático tras 45s sin actividad. Credencial demo: EMP-9001 / PIN 2468"
        >
          <BrandIcon name="userCheck" size={14} className="text-[var(--token-brand-primary)]" />
          <span className="font-bold text-slate-800 whitespace-nowrap">
            Inspector
          </span>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setMode('EMPLOYEE_ID')}
            className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer transition ${
              mode === 'EMPLOYEE_ID'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ID Empleado + PIN
          </button>
          <button
            type="button"
            onClick={() => setMode('NFC_QR')}
            className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer transition ${
              mode === 'NFC_QR'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Gafete NFC/QR
          </button>
        </div>

        <input
          type="text"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value.toUpperCase())}
          placeholder={
            mode === 'EMPLOYEE_ID'
              ? 'Núm. Empleado (ej. EMP-9001)'
              : 'Código Gafete NFC/QR (ej. NFC-9001)'
          }
          className="min-w-[170px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs uppercase focus:outline-none focus:border-[var(--token-brand-primary)]"
        />

        <input
          type="password"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          placeholder="PIN (4-8 dígitos)"
          className="w-36 sm:w-40 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs focus:outline-none focus:border-[var(--token-brand-primary)]"
        />

        <button
          type="submit"
          disabled={loading}
          className="px-3.5 py-1.5 rounded-lg bg-[var(--token-brand-primary)] hover:opacity-95 text-white font-bold text-xs cursor-pointer disabled:opacity-50 shrink-0 transition"
        >
          {loading ? 'Verificando...' : 'Verificar'}
        </button>
      </form>

      {errorMsg && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-800">
          {errorMsg}
        </div>
      )}
    </Card>
  );
};
