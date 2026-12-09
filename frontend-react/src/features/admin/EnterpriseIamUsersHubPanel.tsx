import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  PendingUserChangeRequestDto,
  PlantShiftDto,
  RbacRoleTemplateDto,
  TenantIamUserDto,
  TenantLifecyclePolicyDto,
  TenantWorkTeamDto,
  WorkspacePlantCatalogItem,
} from '../../core/types/domain';
import { Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import {
  resolveUniquePlantShifts,
  resolveUniqueWorkTeams,
} from '../../shared/utils/catalogDedupHelpers';
import {
  BulkUsersImportSubpanel,
  LifecycleDiffInboxSubpanel,
  RbacTemplatesSubpanel,
} from './IamBulkDiffLifecycleSubpanels';

type HubTab = 'directory' | 'templates' | 'bulk' | 'lifecycle';

interface ScopeDraft {
  plant_id: string;
  role_template_id: string;
}

const STATUS_LABEL_ES: Record<string, string> = {
  ACTIVE: 'Activo',
  PENDING_APPROVAL: 'Pendiente de aprobación',
  SUSPENDED: 'Suspendido',
  OFFBOARDED: 'Baja',
};

export const EnterpriseIamUsersHubPanel: React.FC<{
  plants: WorkspacePlantCatalogItem[];
  shifts: PlantShiftDto[];
}> = ({ plants, shifts }) => {
  const { repositories } = useEnterpriseContext();
  const [subTab, setSubTab] = useState<HubTab>('directory');
  const [users, setUsers] = useState<TenantIamUserDto[]>([]);
  const [templates, setTemplates] = useState<RbacRoleTemplateDto[]>([]);
  const [teams, setTeams] = useState<TenantWorkTeamDto[]>([]);
  const [lifecyclePolicy, setLifecyclePolicy] = useState<TenantLifecyclePolicyDto | null>(null);
  const [pendingRequests, setPendingRequests] = useState<PendingUserChangeRequestDto[]>([]);
  const [loading, setLoading] = useState(true);

  const defaultPlant = plants[0]?.id_planta || 'PLT-AZT-01';
  const [empNum, setEmpNum] = useState('');
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [payrollSite, setPayrollSite] = useState(defaultPlant);
  const [workTeamId, setWorkTeamId] = useState('');
  const [shiftId, setShiftId] = useState(shifts[0]?.id_turno || '');
  const [initialPin, setInitialPin] = useState('');
  const [badgeNfc, setBadgeNfc] = useState('');
  const [scopes, setScopes] = useState<ScopeDraft[]>([{ plant_id: defaultPlant, role_template_id: 'TPL-FLOOR-AUDITOR' }]);
  const [saving, setSaving] = useState(false);
  const [activationModalInfo, setActivationModalInfo] = useState<{ emp: string; token: string; qr: string } | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const res = await repositories.iamOrg.getOverview();
      if (res?.success) {
        setUsers(res.iam_users || []);
        setTemplates(res.role_templates || []);
        setTeams(res.work_teams || []);
        setLifecyclePolicy(res.lifecycle_policy);
        setPendingRequests(res.pending_change_requests || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [repositories]);

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empNum.trim() || !nombre.trim()) return;
    setSaving(true);
    try {
      const res = await repositories.iamOrg.saveIamUser({
        employee_number: empNum.trim().toUpperCase(),
        nombre: nombre.trim(),
        email: email.trim() || null,
        payroll_site_id: payrollSite || defaultPlant,
        work_team_id: workTeamId || null,
        base_shift_id: shiftId || null,
        initial_pin: initialPin.trim() || undefined,
        badge_nfc_uid: badgeNfc.trim() || undefined,
        operational_scopes: scopes.map((s) => ({
          plant_id: s.plant_id,
          role_template_id: s.role_template_id,
          override_sso: true,
        })),
      });
      if (res?.success) {
        toast.success(`Colaborador ${res.user?.nombre || empNum} guardado correctamente`);
        setEmpNum('');
        setNombre('');
        setEmail('');
        setInitialPin('');
        setBadgeNfc('');
        await loadAll();
      } else {
        toast.error(res?.error || 'No se pudo guardar el colaborador');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleIssueWebActivationToken = async (targetEmp: string) => {
    const res = await repositories.iamOrg.issueEmployeeOnboardingToken(targetEmp, 48);
    if (res?.success && res.onboarding_token) {
      setActivationModalInfo({
        emp: targetEmp,
        token: res.onboarding_token,
        qr: res.qr_activation_payload || '',
      });
      toast.success(`Código de activación web generado para ${targetEmp}`);
    }
  };

  const handleSimulatePayrollTransfer = async (u: TenantIamUserDto) => {
    const altPlant = plants.find((p) => p.id_planta !== u.payroll_site_id)?.id_planta || 'PLT-EXT-NOMINA';
    const res = await repositories.iamOrg.syncPayrollSiteFromExternalIdp({
      employee_number: u.employee_number,
      new_payroll_site_id: altPlant,
      provider: 'Directorio Corporativo',
    });
    if (res?.success) {
      toast.success(`Planta de contratación actualizada (${res.previous_payroll_site_id} → ${res.new_payroll_site_id})`, {
        description: 'Sus permisos en las plantas donde trabaja se conservaron intactos y se envió aviso al administrador.',
      });
      await loadAll();
    }
  };

  const pendingCount = pendingRequests.filter((r) => r.status === 'PENDING' || r.status === 'PARTIALLY_RESOLVED').length;
  const tplNameById = new Map(templates.map((t) => [t.template_id, t.nombre]));
  const plantNameById = new Map(plants.map((p) => [p.id_planta, p.nombre_planta]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2 text-xs">
        {(
          [
            { id: 'directory', label: `Colaboradores (${users.length})` },
            { id: 'templates', label: `Perfiles de Acceso (${templates.length})` },
            { id: 'bulk', label: 'Carga Masiva (Excel / CSV)' },
            { id: 'lifecycle', label: `Bajas y Aprobación de Cambios (${pendingCount})` },
          ] as Array<{ id: HubTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition ${
              subTab === tab.id ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activationModalInfo && (
        <Card className="p-3.5 bg-indigo-50 border-indigo-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <div className="font-bold text-indigo-950">
              Código Único para Activar Acceso Web — {activationModalInfo.emp}
            </div>
            <div className="text-[11px] text-indigo-800 mt-0.5">
              Comparte este código temporal con el colaborador para que cree su contraseña y enlace su app de verificación:{' '}
              <strong className="font-mono bg-white px-1.5 py-0.5 rounded border border-indigo-200">{activationModalInfo.token}</strong>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActivationModalInfo(null)}
            className="px-2.5 py-1 rounded bg-white border border-indigo-300 font-bold text-indigo-800 cursor-pointer"
          >
            Cerrar
          </button>
        </Card>
      )}

      {subTab === 'directory' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <Card className="lg:col-span-5 p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Registro de Colaborador</h3>
              <p className="text-[11px] text-slate-500">
                Administra inspectores, operadores y supervisores mediante su Número de Empleado (correo opcional) con asignación independiente por sede.
              </p>
            </div>
            <form onSubmit={handleSaveUser} className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Núm. Empleado *</label>
                  <input
                    type="text"
                    required
                    value={empNum}
                    onChange={(e) => setEmpNum(e.target.value.toUpperCase())}
                    placeholder="EMP-2050"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono uppercase"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Nombre Completo *</label>
                  <input
                    type="text"
                    required
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    placeholder="Ej. María Fernanda Ruiz"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Correo (Opcional)</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Opcional para personal de piso"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Sede de Contratación / Nómina</label>
                  <EnterpriseSelect
                    value={payrollSite}
                    onChange={setPayrollSite}
                    options={plants.map((p) => ({ value: p.id_planta, label: p.nombre_planta, meta: p.id_planta }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Equipo de Trabajo</label>
                  <EnterpriseSelect
                    value={workTeamId}
                    onChange={setWorkTeamId}
                    options={[
                      { value: '', label: 'Sin equipo asignado' },
                      ...resolveUniqueWorkTeams(teams, payrollSite).map((t) => ({
                        value: t.team_id,
                        label: t.nombre,
                      })),
                    ]}
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Turno Habitual</label>
                  <EnterpriseSelect
                    value={shiftId}
                    onChange={setShiftId}
                    options={[
                      { value: '', label: 'Sin turno fijo' },
                      ...resolveUniquePlantShifts(shifts, payrollSite).map((s) => ({
                        value: s.id_turno,
                        label: `${s.codigo_turno} · ${s.nombre_turno}`,
                      })),
                    ]}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">PIN de Verificación en Estación</label>
                  <input
                    type="password"
                    value={initialPin}
                    onChange={(e) => setInitialPin(e.target.value)}
                    placeholder="4 a 8 dígitos (ej. 4829)"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Identificador de Credencial / Gafete</label>
                  <input
                    type="text"
                    value={badgeNfc}
                    onChange={(e) => setBadgeNfc(e.target.value.toUpperCase())}
                    placeholder="NFC-2050"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono uppercase"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">Asignación de Sedes Operativas y Perfil de Acceso</span>
                  <button
                    type="button"
                    onClick={() => setScopes((p) => [...p, { plant_id: defaultPlant, role_template_id: 'TPL-READ-ONLY' }])}
                    className="text-sky-700 font-bold cursor-pointer hover:underline"
                  >
                    + Agregar Planta
                  </button>
                </div>
                {scopes.map((sc, idx) => (
                  <div key={`sc-${idx}`} className="grid grid-cols-12 gap-1.5 items-center">
                    <div className="col-span-5">
                      <EnterpriseSelect
                        size="xs"
                        value={sc.plant_id}
                        onChange={(v) => setScopes((prev) => prev.map((x, i) => (i === idx ? { ...x, plant_id: v } : x)))}
                        options={[
                          { value: 'GLOBAL', label: 'Todas las plantas' },
                          ...plants.map((p) => ({ value: p.id_planta, label: p.nombre_planta })),
                        ]}
                      />
                    </div>
                    <div className="col-span-6">
                      <EnterpriseSelect
                        size="xs"
                        value={sc.role_template_id}
                        onChange={(v) => setScopes((prev) => prev.map((x, i) => (i === idx ? { ...x, role_template_id: v } : x)))}
                        options={templates.map((t) => ({ value: t.template_id, label: t.nombre }))}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setScopes((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev))}
                      className="col-span-1 text-rose-600 font-bold cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer"
              >
                {saving ? 'Guardando...' : 'Guardar Colaborador'}
              </button>
            </form>
          </Card>

          <Card className="lg:col-span-7 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between font-bold text-slate-700">
              <span>Directorio de Personas ({users.length})</span>
              <span className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                Acceso por Número de Empleado
              </span>
            </div>
            {loading ? (
              <div className="p-4 text-slate-500">Cargando directorio...</div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                {users.map((u, uIdx) => (
                  <div key={u.employee_number || `iam-user-${uIdx}`} className="p-3.5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-slate-900 mr-1.5">{u.employee_number}</span>
                        <span className="font-bold text-slate-800">{u.nombre}</span>
                        {!u.email && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-bold">
                            Personal de Piso
                          </span>
                        )}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          u.status === 'ACTIVE'
                            ? 'bg-emerald-100 text-emerald-800'
                            : u.status === 'OFFBOARDED'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {STATUS_LABEL_ES[u.status] || u.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5">
                      <span>Contratado en: <strong>{plantNameById.get(u.payroll_site_id) || u.payroll_site_id}</strong></span>
                      <span>PIN Kiosco: <strong>{u.has_pin_configured ? 'Listo' : 'Pendiente'}</strong></span>
                      <span>Acceso Web: <strong>{u.totp_enabled || u.passkey_enrolled ? 'Activado' : 'Sin activar'}</strong></span>
                      {u.email && <span className="text-slate-500">{u.email}</span>}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {(u.operational_scopes || []).map((s, sIdx) => (
                        <span
                          key={`${u.employee_number}-${s.scope_id || `${s.plant_id}-${s.role_template_id}`}-${sIdx}`}
                          className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] text-slate-700 font-semibold"
                        >
                          {s.plant_id === 'GLOBAL' ? 'Todas las plantas' : plantNameById.get(s.plant_id) || s.plant_id} →{' '}
                          {tplNameById.get(s.role_template_id) || s.role_template_id}{' '}
                          {s.rotation_id ? '(Préstamo temporal)' : ''}
                        </span>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEmpNum(u.employee_number);
                          setNombre(u.nombre);
                          setEmail(u.email || '');
                          setPayrollSite(u.payroll_site_id);
                          setWorkTeamId(u.work_team_id || '');
                          setShiftId(u.base_shift_id || '');
                          setBadgeNfc(u.badge_nfc_uid || '');
                          setScopes(
                            u.operational_scopes.length > 0
                              ? u.operational_scopes.map((s) => ({ plant_id: s.plant_id, role_template_id: s.role_template_id }))
                              : [{ plant_id: u.payroll_site_id, role_template_id: 'TPL-FLOOR-AUDITOR' }]
                          );
                        }}
                        className="px-2 py-0.5 rounded border border-slate-300 text-[10px] font-bold hover:bg-slate-50 cursor-pointer"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleIssueWebActivationToken(u.employee_number)}
                        className="px-2 py-0.5 rounded border border-indigo-300 text-indigo-700 text-[10px] font-bold hover:bg-indigo-50 cursor-pointer"
                      >
                        Habilitar Acceso Web
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSimulatePayrollTransfer(u)}
                        className="px-2 py-0.5 rounded border border-amber-300 text-amber-800 text-[10px] font-bold hover:bg-amber-50 cursor-pointer"
                      >
                        Simular Cambio de Sede (Nómina)
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {subTab === 'templates' && <RbacTemplatesSubpanel templates={templates} onRefresh={loadAll} />}
      {subTab === 'bulk' && <BulkUsersImportSubpanel plants={plants} onRefresh={loadAll} />}
      {subTab === 'lifecycle' && lifecyclePolicy && (
        <LifecycleDiffInboxSubpanel
          policy={lifecyclePolicy}
          users={users}
          pendingRequests={pendingRequests}
          onRefresh={loadAll}
        />
      )}
    </div>
  );
};
