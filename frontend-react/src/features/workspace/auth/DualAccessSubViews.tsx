import React, { useState } from 'react';
import { BrandIcon } from '../../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../../shared/ui/EnterpriseSelect';

export interface GuidedAccessCatalogOption {
  available_plants?: Array<{ id_planta: string; nombre_planta: string }>;
  available_areas?: Array<{ id_area: string; id_planta: string; nombre_area: string }>;
  available_shifts?: Array<{ id_turno: string; nombre_turno: string }>;
}

export const TempPinSetupStep: React.FC<{
  employeeNumber: string;
  employeeName?: string | null;
  temporaryPin: string;
  busy: boolean;
  onSubmitNewPin: (newPin: string) => Promise<void>;
  onBack: () => void;
}> = ({ employeeNumber, employeeName, busy, onSubmitNewPin, onBack }) => {
  const [pin1, setPin1] = useState('');
  const [pin2, setPin2] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(pin1)) {
      setLocalError('Escribe un PIN Secreto de 4 a 6 dígitos numéricos.');
      return;
    }
    if (pin1 !== pin2) {
      setLocalError('Los dos PIN ingresados no coinciden.');
      return;
    }
    setLocalError(null);
    await onSubmitNewPin(pin1);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 text-xs">
      <div className="rounded-xl bg-sky-50 border border-sky-200 p-3 space-y-1">
        <div className="font-bold text-sky-950">
          Paso 2 de 2 · Define tu PIN Secreto personal
        </div>
        <p className="text-[11px] text-sky-900">
          Hola <strong>{employeeName || employeeNumber}</strong> ({employeeNumber}). Ingresaste con tu PIN temporal; elige un PIN personal de 4 dígitos para proteger tus verificaciones.
        </p>
      </div>

      <input
        type="password"
        inputMode="numeric"
        maxLength={6}
        required
        value={pin1}
        onChange={(e) => setPin1(e.target.value.replace(/\D/g, ''))}
        placeholder="Nuevo PIN Secreto personal (4 dígitos)"
        className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
      />
      <input
        type="password"
        inputMode="numeric"
        maxLength={6}
        required
        value={pin2}
        onChange={(e) => setPin2(e.target.value.replace(/\D/g, ''))}
        placeholder="Confirma tu nuevo PIN Secreto"
        className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
      />

      {localError && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-1.5 text-[11px] font-semibold text-rose-800">
          {localError}
        </div>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={onBack}
          className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-bold cursor-pointer"
        >
          Volver
        </button>
        <button
          type="submit"
          disabled={busy}
          className="flex-1 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-50"
        >
          {busy ? 'Guardando PIN...' : 'Guardar PIN y Entrar'}
        </button>
      </div>
    </form>
  );
};

export const SelfRegisterAndWaitingRoomView: React.FC<{
  mode: 'SELF_REGISTER_ALLOWED' | 'SELF_REGISTER_CLOSED' | 'UNASSIGNED_WAITING_ROOM';
  initialEmployeeNumber?: string | null;
  initialName?: string | null;
  initialEmail?: string | null;
  message: string;
  catalogs: GuidedAccessCatalogOption;
  busy: boolean;
  submittedRequestId?: string | null;
  onSubmitRequest: (payload: {
    employee_number: string;
    nombre: string;
    email?: string | null;
    plant_id?: string;
    area_id?: string;
    area_name?: string;
    shift_id?: string;
  }) => Promise<void>;
  onSendAdminMessage: (payload: {
    employee_number?: string | null;
    nombre: string;
    email?: string | null;
    plant_id?: string;
    plant_name?: string;
    area_id?: string;
    area_name?: string;
    request_id?: string | null;
    message: string;
  }) => Promise<void>;
  onOpenQuickFailureReport?: () => void;
  onBack: () => void;
}> = ({
  mode,
  initialEmployeeNumber,
  initialName,
  initialEmail,
  message,
  catalogs,
  busy,
  submittedRequestId,
  onSubmitRequest,
  onSendAdminMessage,
  onOpenQuickFailureReport,
  onBack,
}) => {
  const plants = catalogs.available_plants || [];
  const areas = catalogs.available_areas || [];
  const shifts = catalogs.available_shifts || [];

  const [empNum, setEmpNum] = useState(initialEmployeeNumber || '');
  const [nombre, setNombre] = useState(initialName || '');
  const [plantId, setPlantId] = useState(plants[0]?.id_planta || '');
  const [areaId, setAreaId] = useState(areas[0]?.id_area || '');
  const [shiftId, setShiftId] = useState(shifts[0]?.id_turno || 'Matutino');
  const [showAdminChat, setShowAdminChat] = useState(false);
  const [chatText, setChatText] = useState('');
  const [chatSent, setChatSent] = useState(false);

  const filteredAreas = areas.filter((a) => !plantId || a.id_planta === plantId);
  const selectedPlant = plants.find((p) => p.id_planta === plantId);
  const selectedArea = filteredAreas.find((a) => a.id_area === areaId) || filteredAreas[0];

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSubmitRequest({
      employee_number: empNum.trim().toUpperCase(),
      nombre: nombre.trim(),
      email: initialEmail,
      plant_id: plantId || undefined,
      area_id: selectedArea?.id_area || undefined,
      area_name: selectedArea?.nombre_area || undefined,
      shift_id: shiftId || undefined,
    });
  };

  const handleAdminMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    await onSendAdminMessage({
      employee_number: empNum.trim().toUpperCase() || initialEmployeeNumber,
      nombre: nombre.trim() || initialName || 'Colaborador',
      email: initialEmail,
      plant_id: plantId || undefined,
      plant_name: selectedPlant?.nombre_planta,
      area_id: selectedArea?.id_area,
      area_name: selectedArea?.nombre_area,
      request_id: submittedRequestId || null,
      message: chatText.trim(),
    });
    setChatText('');
    setChatSent(true);
  };

  return (
    <div className="space-y-3 text-xs">
      <div
        className={`rounded-xl border p-3 space-y-1 ${
          mode === 'SELF_REGISTER_CLOSED'
            ? 'bg-amber-50 border-amber-200 text-amber-950'
            : 'bg-sky-50 border-sky-200 text-sky-950'
        }`}
      >
        <div className="font-bold">
          {mode === 'UNASSIGNED_WAITING_ROOM'
            ? 'Sala de Espera · Asigna tu Planta y Área'
            : mode === 'SELF_REGISTER_CLOSED'
              ? 'Alta gestionada por tu supervisor de turno'
              : 'Solicitud Rápida de Acceso'}
        </div>
        <p className="text-[11px] leading-relaxed">{message}</p>
      </div>

      {mode !== 'SELF_REGISTER_CLOSED' && !submittedRequestId && (
        <form onSubmit={handleRequestSubmit} className="space-y-2.5">
          {mode === 'SELF_REGISTER_ALLOWED' && (
            <>
              <input
                type="text"
                required
                value={empNum}
                onChange={(e) => setEmpNum(e.target.value.toUpperCase())}
                placeholder="Número de Empleado (ej. EMP-9200)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase"
              />
              <input
                type="text"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Nombre Completo"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Turno</label>
                <EnterpriseSelect
                  value={shiftId}
                  onChange={setShiftId}
                  searchable={false}
                  options={(() => {
                    const seen = new Set<string>();
                    const uniqueShifts = shifts.filter((s) => {
                      const k = String(s.nombre_turno || '').trim().toLowerCase();
                      if (!k || seen.has(k)) return false;
                      seen.add(k);
                      return true;
                    });
                    return uniqueShifts.length > 0
                      ? uniqueShifts.map((s) => ({ value: s.id_turno, label: s.nombre_turno }))
                      : [
                          { value: 'Matutino', label: 'Matutino (Turno 1)' },
                          { value: 'Vespertino', label: 'Vespertino (Turno 2)' },
                          { value: 'Nocturno', label: 'Nocturno (Turno 3)' },
                        ];
                  })()}
                />
              </div>
            </>
          )}

          {mode === 'UNASSIGNED_WAITING_ROOM' && (
            <>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Planta</label>
                <EnterpriseSelect
                  value={plantId}
                  onChange={setPlantId}
                  options={plants.map((p) => ({ value: p.id_planta, label: p.nombre_planta }))}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Área de trabajo</label>
                <EnterpriseSelect
                  value={selectedArea?.id_area || ''}
                  onChange={setAreaId}
                  options={filteredAreas.map((a) => ({ value: a.id_area, label: a.nombre_area }))}
                />
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-50"
          >
            {busy ? 'Enviando solicitud...' : 'Enviar solicitud a Bajas y Cambios Pendientes'}
          </button>
        </form>
      )}

      {submittedRequestId && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 space-y-2">
          <div className="font-bold text-emerald-900">
            Solicitud enviada correctamente ({submittedRequestId})
          </div>
          <p className="text-[11px] text-emerald-800">
            El Administrador ya recibió tu solicitud en <strong>Bajas y Cambios Pendientes</strong>.
          </p>
          {onOpenQuickFailureReport && (
            <button
              type="button"
              onClick={onOpenQuickFailureReport}
              className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
            >
              Levantar reporte rápido de falla mientras me aprueban
            </button>
          )}
        </div>
      )}

      {/* Botón directo de mensajería contextual con el Administrador */}
      <div className="pt-2 border-t border-slate-200 space-y-2">
        <button
          type="button"
          onClick={() => setShowAdminChat((prev) => !prev)}
          className="w-full py-2 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
        >
          <BrandIcon name="users" size={14} />
          <span>Enviar mensaje al Administrador</span>
        </button>

        {showAdminChat && (
          <form onSubmit={handleAdminMessage} className="space-y-2 rounded-xl border border-indigo-200 bg-white p-2.5">
            <div className="text-[10px] text-slate-500">
              Se adjunta automáticamente tu contexto: <strong>{nombre || initialName || 'Colaborador'}</strong>
              {empNum ? ` · ${empNum}` : ''}
              {selectedPlant ? ` · ${selectedPlant.nombre_planta}` : ''}
              {selectedArea ? ` / ${selectedArea.nombre_area}` : ''}
            </div>
            <textarea
              rows={2}
              required
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="Ej. Me equivoqué de área, soy de Línea 2. ¿Me ayudas a activarlo?"
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs cursor-pointer"
            >
              Enviar mensaje directo
            </button>
            {chatSent && (
              <div className="text-[11px] font-semibold text-emerald-700">
                Mensaje entregado al Administrador de tu planta.
              </div>
            )}
          </form>
        )}

        <button
          type="button"
          onClick={onBack}
          className="w-full py-1.5 text-[11px] font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
        >
          ← Volver al inicio de sesión
        </button>
      </div>
    </div>
  );
};
