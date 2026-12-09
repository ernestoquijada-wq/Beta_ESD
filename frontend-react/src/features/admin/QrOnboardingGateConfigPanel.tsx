import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  PlantShiftDto,
  QrOnboardingGateMode,
  QrOnboardingGatePolicyDto,
  QrOnboardingRequestDto,
  RbacRoleTemplateDto,
  SelfRegistrationLinkDto,
  TenantWorkTeamDto,
  WorkspacePlantCatalogItem,
} from '../../core/types/domain';
import { Card, Switch } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import {
  resolveUniquePlantShifts,
  resolveUniqueWorkTeams,
} from '../../shared/utils/catalogDedupHelpers';
import { QR_GATE_MODE_CATALOG } from '../../../../src/domain/services/EnterpriseIamOrgService';

export const QrOnboardingGateConfigPanel: React.FC<{
  plants: WorkspacePlantCatalogItem[];
  shifts: PlantShiftDto[];
  section?: 'ALL' | 'LINKS_AND_REQUESTS' | 'SECURITY_POLICY';
}> = ({ plants, shifts, section = 'ALL' }) => {
  const { repositories } = useEnterpriseContext();
  const [policy, setPolicy] = useState<QrOnboardingGatePolicyDto | null>(null);
  const [links, setLinks] = useState<SelfRegistrationLinkDto[]>([]);
  const [requests, setRequests] = useState<QrOnboardingRequestDto[]>([]);
  const [templates, setTemplates] = useState<RbacRoleTemplateDto[]>([]);
  const [teams, setTeams] = useState<TenantWorkTeamDto[]>([]);
  const [saving, setSaving] = useState(false);

  // Nuevo enlace de auto-registro
  const [linkLabel, setLinkLabel] = useState('Alta Piso Turno Matutino');
  const [linkPlant, setLinkPlant] = useState(plants[0]?.id_planta || '');
  const [linkShift, setLinkShift] = useState(shifts[0]?.id_turno || '');
  const [linkTeam, setLinkTeam] = useState('');
  const [linkTpl, setLinkTpl] = useState('TPL-FLOOR-AUDITOR');
  const [selectedApproveTpl, setSelectedApproveTpl] = useState<Record<string, string>>({});

  const loadAll = async () => {
    const res = await repositories.iamOrg.getOverview();
    if (res?.success) {
      setPolicy(res.qr_gate_policy);
      setLinks(res.self_registration_links || []);
      setRequests(res.qr_onboarding_requests || []);
      setTemplates(res.role_templates || []);
      setTeams(res.work_teams || []);
      if (!linkTeam && res.work_teams?.[0]) setLinkTeam(res.work_teams[0].team_id);
    }
  };

  useEffect(() => {
    loadAll();
  }, [repositories]);

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!policy) return;
    setSaving(true);
    try {
      const res = await repositories.iamOrg.saveQrGatePolicy(policy);
      if (res?.success && res.qr_gate_policy) {
        setPolicy(res.qr_gate_policy);
        toast.success('Política de acceso por escaneo QR y seguridad en estación guardada');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCreateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await repositories.iamOrg.createSelfRegistrationLink({
      label: linkLabel.trim() || 'Auto-Registro Planta',
      plant_id: linkPlant || plants[0]?.id_planta || 'PLT-AZT-01',
      shift_id: linkShift || null,
      work_team_id: linkTeam || null,
      default_role_template_id: linkTpl,
      expires_in_days: 30,
    });
    if (res?.success) {
      toast.success('Enlace / QR de Auto-Registro creado');
      await loadAll();
    }
  };

  const handleReviewRequest = async (req: QrOnboardingRequestDto, decision: 'APPROVE' | 'REJECT') => {
    const res = await repositories.iamOrg.reviewQrOnboardingRequest({
      request_id: req.request_id,
      decision,
      role_template_id: selectedApproveTpl[req.request_id] || req.assigned_role_template_id || 'TPL-FLOOR-AUDITOR',
    });
    if (res?.success) {
      toast.success(
        decision === 'APPROVE'
          ? `Colaborador ${req.employee_number} aprobado y activado con Perfil de Permisos`
          : `Solicitud ${req.employee_number} rechazada`
      );
      await loadAll();
    }
  };

  if (!policy) return null;

  const pendingRequests = requests.filter((r) => r.status === 'PENDING');
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5174';
  const showSecurityPolicy = section === 'ALL' || section === 'SECURITY_POLICY';
  const showLinksAndRequests = section === 'ALL' || section === 'LINKS_AND_REQUESTS';

  return (
    <div className="space-y-4">
      {showSecurityPolicy && (
      <Card className="p-5 space-y-4">
        <div className="border-b border-slate-200 pb-3">
          <h3 className="text-sm font-bold text-slate-900">
            Política de Acceso por Escaneo QR y Seguridad en Estación
          </h3>
          <p className="text-xs text-slate-500">
            Define el flujo de validación cuando un colaborador escanea el código QR de un activo sin sesión previa, así como las políticas de bloqueo por inactividad e intentos fallidos de PIN.
          </p>
        </div>

        <form onSubmit={handleSavePolicy} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {QR_GATE_MODE_CATALOG.map((item) => {
              const active = policy.mode === item.mode;
              return (
                <button
                  key={item.mode}
                  type="button"
                  onClick={() => setPolicy({ ...policy, mode: item.mode as QrOnboardingGateMode })}
                  className={`text-left rounded-xl border p-3.5 transition cursor-pointer ${
                    active
                      ? 'border-sky-600 bg-sky-50/70 ring-2 ring-sky-200'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-900 text-white">
                      {item.badge}
                    </span>
                    {active && <span className="text-sky-700 font-bold text-[11px]">ACTIVO</span>}
                  </div>
                  <div className="font-bold text-slate-900 text-xs mt-1">{item.title}</div>
                  <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">{item.summary}</p>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Bloqueo por inactividad (seg.)</label>
              <input
                type="number"
                min={15}
                max={600}
                value={policy.kiosk_inactivity_lock_seconds}
                onChange={(e) => setPolicy({ ...policy, kiosk_inactivity_lock_seconds: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Máx. intentos PIN antes de bloqueo</label>
              <input
                type="number"
                min={2}
                max={10}
                value={policy.max_pin_attempts}
                onChange={(e) => setPolicy({ ...policy, max_pin_attempts: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Bloqueo temporal PIN (min)</label>
              <input
                type="number"
                min={1}
                max={120}
                value={policy.pin_lockout_minutes}
                onChange={(e) => setPolicy({ ...policy, pin_lockout_minutes: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
              />
            </div>
            <div className="flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-700">Bloquear sesión al concluir inspección</span>
                <Switch
                  checked={policy.auto_lock_after_audit}
                  onChange={(next) => setPolicy({ ...policy, auto_lock_after_audit: next })}
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-700">Permitir reporte rápido mientras se aprueba</span>
                <Switch
                  checked={policy.allow_pending_triaje_only}
                  onChange={(next) => setPolicy({ ...policy, allow_pending_triaje_only: next })}
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Guardando...' : 'Guardar Políticas de Acceso y Seguridad'}
          </button>
        </form>
      </Card>
      )}

      {showLinksAndRequests && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
        <Card className="lg:col-span-6 p-4 space-y-3">
          <div className="font-bold text-slate-900">Enlaces / QR de Auto-Registro por Planta y Turno</div>
          <form onSubmit={handleCreateLink} className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={linkLabel}
              onChange={(e) => setLinkLabel(e.target.value)}
              placeholder="Etiqueta del enlace"
              className="col-span-2 rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
            <EnterpriseSelect value={linkPlant} onChange={setLinkPlant} options={plants.map((p) => ({ value: p.id_planta, label: p.nombre_planta }))} />
            <EnterpriseSelect
              value={linkShift}
              onChange={setLinkShift}
              options={[
                { value: '', label: 'Cualquier turno' },
                ...resolveUniquePlantShifts(shifts, linkPlant).map((s) => ({
                  value: s.id_turno,
                  label: `${s.codigo_turno} · ${s.nombre_turno}`,
                })),
              ]}
            />
            <EnterpriseSelect
              value={linkTeam}
              onChange={setLinkTeam}
              options={[
                { value: '', label: 'Sin grupo por defecto' },
                ...resolveUniqueWorkTeams(teams, linkPlant).map((t) => ({
                  value: t.team_id,
                  label: t.nombre,
                })),
              ]}
            />
            <EnterpriseSelect
              value={linkTpl}
              onChange={setLinkTpl}
              options={templates.map((t) => ({ value: t.template_id, label: t.nombre }))}
            />
            <button type="submit" className="col-span-2 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer">
              + Generar Enlace / QR de Auto-Registro
            </button>
          </form>

          <div className="space-y-2 max-h-56 overflow-y-auto">
            {links.map((l) => {
              const url = `${origin}/report?mode=register&invite=${l.token}`;
              return (
                <div key={l.link_id} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{l.label}</span>
                    <span className="font-mono text-[10px] text-slate-600">{l.usage_count} usos</span>
                  </div>
                  <div className="font-mono text-[10px] text-sky-700 break-all">{url}</div>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(url);
                        toast.success('URL de auto-registro copiada');
                      }}
                      className="px-2 py-0.5 rounded border border-slate-300 bg-white text-[10px] font-bold cursor-pointer"
                    >
                      Copiar Link
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await repositories.iamOrg.toggleSelfRegistrationLink(l.link_id, !l.activo);
                        await loadAll();
                      }}
                      className="px-2 py-0.5 rounded border border-slate-300 bg-white text-[10px] font-bold cursor-pointer"
                    >
                      {l.activo ? 'Desactivar' : 'Activar'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="lg:col-span-6 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-900">Solicitudes de Alta por QR Pendientes</span>
            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
              {pendingRequests.length} pendientes
            </span>
          </div>
          {pendingRequests.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 p-4 text-slate-500 text-center">
              No hay solicitudes de auto-registro QR pendientes de aprobación.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto">
              {pendingRequests.map((req) => (
                <div key={req.request_id} className="rounded-xl border border-amber-200 bg-amber-50/40 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold text-slate-900">{req.employee_number}</span> ·{' '}
                      <span className="font-bold text-slate-800">{req.nombre}</span>
                    </div>
                    <span className="text-[10px] font-mono bg-white border border-amber-200 px-1.5 py-0.5 rounded">
                      {req.plant_id} {req.asset_id ? `· ${req.asset_id}` : ''}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <div className="sm:col-span-7">
                      <EnterpriseSelect
                        size="xs"
                        value={selectedApproveTpl[req.request_id] || req.assigned_role_template_id || 'TPL-FLOOR-AUDITOR'}
                        onChange={(v) => setSelectedApproveTpl((p) => ({ ...p, [req.request_id]: v }))}
                        options={templates.filter((t) => !t.is_no_access).map((t) => ({ value: t.template_id, label: t.nombre }))}
                      />
                    </div>
                    <div className="sm:col-span-5 flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleReviewRequest(req, 'APPROVE')}
                        className="flex-1 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer text-[11px]"
                      >
                        Aprobar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewRequest(req, 'REJECT')}
                        className="px-2.5 py-1.5 rounded-lg border border-rose-300 text-rose-700 font-bold cursor-pointer text-[11px]"
                      >
                        Rechazar
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
      )}
    </div>
  );
};
