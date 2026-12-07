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
  BulkUsersImportSubpanel,
  LifecycleDiffInboxSubpanel,
  RbacTemplatesSubpanel,
} from './IamBulkDiffLifecycleSubpanels';

type HubTab = 'directory' | 'templates' | 'bulk' | 'lifecycle';

interface ScopeDraft {
  plant_id: string;
  role_template_id: string;
}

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

  // Formulario Alta / Edición por employee_number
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
        toast.success(`Colaborador ${res.user?.employee_number} guardado (alcances multi-planta activos)`);
        setEmpNum('');
        setNombre('');
        setEmail('');
        setInitialPin('');
        setBadgeNfc('');
        await loadAll();
      } else {
        toast.error(res?.error || 'No se pudo guardar el usuario');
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
      toast.success(`Token único de onboarding Web + TOTP emitido para ${targetEmp}`);
    }
  };

  const handleSimulatePayrollTransfer = async (u: TenantIamUserDto) => {
    const altPlant = plants.find((p) => p.id_planta !== u.payroll_site_id)?.id_planta || 'PLT-EXT-NOMINA';
    const res = await repositories.iamOrg.syncPayrollSiteFromExternalIdp({
      employee_number: u.employee_number,
      new_payroll_site_id: altPlant,
      provider: 'MICROSOFT_ENTRA_OIDC',
    });
    if (res?.success) {
      toast.success(`Nómina sincronizada (${res.previous_payroll_site_id} → ${res.new_payroll_site_id})`, {
        description: 'Sus plantas operativas actuales se conservaron intactas y se notificó al Tenant Admin.',
      });
      await loadAll();
    }
  };

  const pendingCount = pendingRequests.filter((r) => r.status === 'PENDING' || r.status === 'PARTIALLY_RESOLVED').length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2 text-xs">
        {(
          [
            { id: 'directory', label: `Padrón por ID Empleado (${users.length})` },
            { id: 'templates', label: `Plantillas RBAC Multi-Planta (${templates.length})` },
            { id: 'bulk', label: 'Importador Masivo Excel / CSV' },
            { id: 'lifecycle', label: `Bajas, Handover & Diff (${pendingCount})` },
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
              Token / QR Único de Activación Web + TOTP/Passkey — {activationModalInfo.emp}
            </div>
            <div className="font-mono text-[11px] text-indigo-800 mt-0.5">
              Token: <strong>{activationModalInfo.token}</strong> · QR: {activationModalInfo.qr}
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
              <h3 className="text-sm font-bold text-slate-900">Identidad por Número de Empleado (Sin Correo Obligatorio)</h3>
              <p className="text-[11px] text-slate-500">
                Separa la Planta de Nómina (AD/RH) de las Plantas Operativas con Plantilla RBAC por sede.
              </p>
            </div>
            <form onSubmit={handleSaveUser} className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">ID Empleado *</label>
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
                    placeholder="Vacío para operador piso"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Planta de Nómina (RH/AD)</label>
                  <EnterpriseSelect
                    value={payrollSite}
                    onChange={setPayrollSite}
                    options={plants.map((p) => ({ value: p.id_planta, label: p.nombre_planta, meta: p.id_planta }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Grupo Operativo</label>
                  <EnterpriseSelect
                    value={workTeamId}
                    onChange={setWorkTeamId}
                    options={[{ value: '', label: 'Sin grupo' }, ...teams.map((t) => ({ value: t.team_id, label: t.nombre }))]}
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Turno Base</label>
                  <EnterpriseSelect
                    value={shiftId}
                    onChange={setShiftId}
                    options={[{ value: '', label: 'Sin turno' }, ...shifts.map((s) => ({ value: s.id_turno, label: `${s.codigo_turno} · ${s.nombre_turno}` }))]}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">PIN Kiosco (4-8 dígitos)</label>
                  <input
                    type="password"
                    value={initialPin}
                    onChange={(e) => setInitialPin(e.target.value)}
                    placeholder="Opcional (ej. 4829)"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">UID Gafete NFC / QR</label>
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
                  <span className="font-bold text-slate-800">Matriz Multi-Planta (Prevalece sobre SSO)</span>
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
                          { value: 'GLOBAL', label: 'GLOBAL' },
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
                {saving ? 'Guardando...' : 'Guardar Colaborador IAM'}
              </button>
            </form>
          </Card>

          <Card className="lg:col-span-7 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between font-bold text-slate-700">
              <span>Padrón Unificado ({users.length} colaboradores)</span>
              <span className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                Llave Maestra: employee_number
              </span>
            </div>
            {loading ? (
              <div className="p-4 text-slate-500">Cargando padrón...</div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                {users.map((u) => (
                  <div key={u.employee_number} className="p-3.5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-slate-900 mr-1.5">{u.employee_number}</span>
                        <span className="font-bold text-slate-800">{u.nombre}</span>
                        {!u.email && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-bold">
                            SIN CORREO (PISO)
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
                        {u.status} {u.offboarding_reason ? `(${u.offboarding_reason})` : ''}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5">
                      <span>Nómina: <strong className="font-mono">{u.payroll_site_id}</strong></span>
                      <span>PIN: <strong>{u.has_pin_configured ? 'Configurado' : 'Pendiente'}</strong></span>
                      <span>Web MFA: <strong>{u.totp_enabled ? 'TOTP Activo' : u.passkey_enrolled ? 'Passkey' : 'Sin activar'}</strong></span>
                      {u.email && <span className="font-mono text-slate-500">{u.email}</span>}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {u.operational_scopes.map((s) => (
                        <span key={s.scope_id} className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] text-slate-700">
                          {s.plant_id} → {s.role_template_id} {s.rotation_id ? '[ROTACIÓN]' : ''}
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
                        Emitir Token/QR Web+TOTP
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSimulatePayrollTransfer(u)}
                        className="px-2 py-0.5 rounded border border-amber-300 text-amber-800 text-[10px] font-bold hover:bg-amber-50 cursor-pointer"
                      >
                        Simular Sync Nómina AD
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
