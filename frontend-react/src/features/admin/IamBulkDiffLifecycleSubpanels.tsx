import React, { useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  ApprovalGuardedFieldKey,
  BulkUserImportPreviewResult,
  BulkUserImportRowInput,
  OffboardingReasonCode,
  PendingUserChangeRequestDto,
  RbacPermissionCode,
  RbacRoleTemplateDto,
  TenantIamUserDto,
  TenantLifecyclePolicyDto,
  TenantPlaneRole,
  WorkspacePlantCatalogItem,
} from '../../core/types/domain';
import { Card, Switch } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import {
  APPROVAL_GUARDED_FIELD_CATALOG,
  buildBulkUsersTemplateCsv,
  mapMatrixToBulkUserRows,
  parseBulkUsersCsv,
  parseXlsxArrayBuffer,
} from '../../../../src/domain/services/EnterpriseIamOrgService';
import { downloadXlsxWorkbook } from '../../shared/utils/xlsxExporter';

const ALL_PERMISSIONS: RbacPermissionCode[] = [
  'KIOSK_AUDIT',
  'TRIAJE_REPORT',
  'CAPA_VIEW',
  'CAPA_RESOLVE',
  'CAPA_CLOSE_MFA',
  'ASSETS_VIEW',
  'ASSETS_EDIT',
  'QUALITY_EDIT',
  'SOPS_VIEW',
  'SOPS_APPROVE',
  'BI_VIEW',
  'ADMIN_CONFIG',
  'READ_ONLY',
  'NO_ACCESS',
];

export const RbacTemplatesSubpanel: React.FC<{
  templates: RbacRoleTemplateDto[];
  onRefresh: () => Promise<void>;
}> = ({ templates, onRefresh }) => {
  const { repositories } = useEnterpriseContext();
  const [code, setCode] = useState('');
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [baseRole, setBaseRole] = useState<TenantPlaneRole>('AUDITOR');
  const [perms, setPerms] = useState<RbacPermissionCode[]>(['KIOSK_AUDIT', 'TRIAJE_REPORT', 'ASSETS_VIEW']);
  const [saving, setSaving] = useState(false);

  const togglePerm = (p: RbacPermissionCode) => {
    setPerms((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim() || !code.trim()) return;
    setSaving(true);
    try {
      const res = await repositories.iamOrg.saveRoleTemplate({
        code: code.trim().toUpperCase(),
        nombre: nombre.trim(),
        descripcion: descripcion.trim(),
        base_role: baseRole,
        permissions: perms,
      });
      if (res?.success) {
        toast.success(`Plantilla RBAC '${res.template?.nombre}' guardada`);
        setCode('');
        setNombre('');
        setDescripcion('');
        await onRefresh();
      } else {
        toast.error(res?.error || 'Error guardando plantilla');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
      <Card className="lg:col-span-5 p-4 space-y-3">
        <div className="font-bold text-slate-900">Nueva Plantilla de Rol RBAC Multi-Planta</div>
        <form onSubmit={handleSave} className="space-y-2.5">
          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="CALIDAD_B"
              className="rounded-lg border border-slate-300 px-2 py-1.5 font-mono uppercase"
            />
            <input
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Nombre Plantilla *"
              className="col-span-2 rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
          </div>
          <input
            type="text"
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="Descripción operativa..."
            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
          />
          <EnterpriseSelect
            value={baseRole}
            onChange={(v) => setBaseRole(v as TenantPlaneRole)}
            options={[
              { value: 'AUDITOR', label: 'Rol Base: AUDITOR' },
              { value: 'SUPERVISOR', label: 'Rol Base: SUPERVISOR' },
              { value: 'TECNICO_CAPA', label: 'Rol Base: TECNICO_CAPA' },
              { value: 'ADMIN_CALIDAD', label: 'Rol Base: ADMIN_CALIDAD' },
              { value: 'ADMIN_PLANTA', label: 'Rol Base: ADMIN_PLANTA' },
              { value: 'AUDITOR_EXTERNO', label: 'Rol Base: AUDITOR_EXTERNO (Lectura)' },
            ]}
          />
          <div className="flex flex-wrap gap-1.5 pt-1">
            {ALL_PERMISSIONS.map((p) => {
              const active = perms.includes(p);
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => togglePerm(p)}
                  className={`px-2 py-1 rounded-md border font-mono text-[10px] font-bold cursor-pointer ${
                    active ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-300'
                  }`}
                >
                  {p}
                </button>
              );
            })}
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer"
          >
            {saving ? 'Guardando...' : 'Guardar Plantilla RBAC'}
          </button>
        </form>
      </Card>

      <Card className="lg:col-span-7 p-4 space-y-2.5">
        <div className="font-bold text-slate-900">Plantillas RBAC Disponibles ({templates.length})</div>
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {templates.map((t) => (
            <div key={t.template_id} className="rounded-xl border border-slate-200 p-3 flex items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100">{t.code}</span>
                  <span className="font-bold text-slate-900">{t.nombre}</span>
                  {t.is_no_access && <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">BLOQUEO SSO</span>}
                  {t.is_read_only && !t.is_no_access && <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">SOLO LECTURA</span>}
                </div>
                <div className="text-[11px] text-slate-500">{t.descripcion}</div>
                <div className="text-[10px] font-mono text-slate-600">{t.permissions.join(' · ')}</div>
              </div>
              {!t.is_system_default && (
                <button
                  type="button"
                  onClick={async () => {
                    await repositories.iamOrg.deleteRoleTemplate(t.template_id);
                    await onRefresh();
                  }}
                  className="px-2 py-1 rounded border border-rose-200 text-rose-700 text-[10px] font-bold cursor-pointer"
                >
                  Eliminar
                </button>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};

export const BulkUsersImportSubpanel: React.FC<{
  plants: WorkspacePlantCatalogItem[];
  onRefresh: () => Promise<void>;
}> = ({ plants, onRefresh }) => {
  const { repositories } = useEnterpriseContext();
  const defaultPlant = plants[0]?.id_planta || 'PLT-AZT-01';
  const [csvText, setCsvText] = useState(() => buildBulkUsersTemplateCsv(defaultPlant));
  const [parsedRows, setParsedRows] = useState<BulkUserImportRowInput[]>([]);
  const [preview, setPreview] = useState<BulkUserImportPreviewResult | null>(null);
  const [working, setWorking] = useState(false);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      let rows: BulkUserImportRowInput[] = [];
      if (file.name.toLowerCase().endsWith('.xlsx')) {
        const ab = await file.arrayBuffer();
        const matrix = await parseXlsxArrayBuffer(ab);
        rows = mapMatrixToBulkUserRows(matrix);
      } else {
        const text = await file.text();
        setCsvText(text);
        rows = parseBulkUsersCsv(text);
      }
      setParsedRows(rows);
      const res = await repositories.iamOrg.previewBulkUsersImport(rows);
      setPreview(res);
      toast.info(`Archivo ${file.name} analizado: ${rows.length} filas`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error leyendo archivo Excel/CSV');
    }
    e.target.value = '';
  };

  const handlePreviewCsv = async () => {
    setWorking(true);
    try {
      const rows = parseBulkUsersCsv(csvText);
      setParsedRows(rows);
      const res = await repositories.iamOrg.previewBulkUsersImport(rows);
      setPreview(res);
    } finally {
      setWorking(false);
    }
  };

  const handleCommit = async () => {
    const rows = parsedRows.length > 0 ? parsedRows : parseBulkUsersCsv(csvText);
    setWorking(true);
    try {
      const res = await repositories.iamOrg.commitBulkUsersImport(rows, { source: 'BULK_EXCEL' });
      if (res?.success) {
        toast.success(
          `Carga masiva aplicada: ${res.created_count} altas, ${res.updated_count} actualizaciones directas, ${res.queued_approval_count} enviadas a Bandeja Diff`
        );
        setPreview(null);
        await onRefresh();
      }
    } finally {
      setWorking(false);
    }
  };

  const handleDownloadXlsxTemplate = () => {
    downloadXlsxWorkbook('Plantilla_Usuarios_IAM_ESD.xlsx', [
      {
        name: 'Usuarios_IAM',
        headers: ['ID Empleado', 'Nombre', 'Correo (Opcional)', 'Planta Nómina', 'Plantas Operativas', 'Plantilla RBAC', 'Grupo Operativo', 'Turno', 'PIN Inicial', 'NFC'],
        rows: [
          ['EMP-2001', 'Ana Sofía Morales', 'ana.morales@empresa.com', defaultPlant, `${defaultPlant}:QUALITY_ENG`, 'QUALITY_ENG', 'TEAM-CALIDAD', 'T1', '4829', 'NFC-2001'],
          ['EMP-2002', 'Luis Fernando Ortiz', '', defaultPlant, `${defaultPlant}:FLOOR_AUDITOR`, 'FLOOR_AUDITOR', 'TEAM-PRODUCCION', 'T2', '7315', 'NFC-2002'],
        ],
      },
    ]);
  };

  return (
    <Card className="p-4 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-bold text-slate-900">Importación y Actualización Masiva Excel (.xlsx) / CSV</div>
          <div className="text-[11px] text-slate-500">
            Soporta altas y actualizaciones masivas por `ID Empleado`. Los cambios protegidos por política caen automáticamente a la Bandeja de Aprobación Selectiva con Diff.
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleDownloadXlsxTemplate}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-bold cursor-pointer"
          >
            Descargar Plantilla .XLSX
          </button>
          <label className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer">
            Subir .XLSX / .CSV
            <input type="file" accept=".xlsx,.csv,.txt" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>
      </div>

      <textarea
        rows={5}
        value={csvText}
        onChange={(e) => setCsvText(e.target.value)}
        className="w-full rounded-xl border border-slate-300 p-2.5 font-mono text-[11px]"
      />

      <div className="flex gap-2">
        <button
          type="button"
          onClick={handlePreviewCsv}
          disabled={working}
          className="px-4 py-1.5 rounded-lg border border-sky-600 text-sky-700 font-bold cursor-pointer"
        >
          1. Validar y Previsualizar Diff
        </button>
        {preview && (
          <button
            type="button"
            onClick={handleCommit}
            disabled={working}
            className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
          >
            2. Confirmar Carga Masiva ({preview.summary.creates} Altas · {preview.summary.direct_updates + preview.summary.pending_approval_updates} Updates)
          </button>
        )}
      </div>

      {preview && (
        <div className="space-y-2 pt-2 border-t border-slate-200">
          <div className="flex flex-wrap gap-2 text-[11px] font-bold">
            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">Altas: {preview.summary.creates}</span>
            <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800">Directos: {preview.summary.direct_updates}</span>
            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800">Requieren Aprobación Diff: {preview.summary.pending_approval_updates}</span>
            <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800">Errores: {preview.summary.errors}</span>
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-1.5">Fila</th>
                  <th className="px-3 py-1.5">ID Empleado</th>
                  <th className="px-3 py-1.5">Nombre</th>
                  <th className="px-3 py-1.5">Acción</th>
                  <th className="px-3 py-1.5">Detalle / Diff (Antes → Después)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {preview.rows.map((r) => (
                  <tr key={`${r.row_number}-${r.employee_number}`}>
                    <td className="px-3 py-1.5 font-mono">{r.row_number}</td>
                    <td className="px-3 py-1.5 font-mono font-bold">{r.employee_number}</td>
                    <td className="px-3 py-1.5">{r.nombre}</td>
                    <td className="px-3 py-1.5 font-bold">{r.action}</td>
                    <td className="px-3 py-1.5">
                      {r.errors.length > 0 && <div className="text-rose-700">{r.errors.join('; ')}</div>}
                      {r.diffs.map((d) => (
                        <div key={d.field} className="font-mono text-[10px]">
                          <strong>{d.label}:</strong> {d.before_value || '—'} → <span className="text-sky-700">{d.after_value}</span>
                          {d.requires_approval && <span className="ml-1 text-amber-700 font-bold">[DIFF APPROVAL]</span>}
                        </div>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Card>
  );
};

export const LifecycleDiffInboxSubpanel: React.FC<{
  policy: TenantLifecyclePolicyDto;
  users: TenantIamUserDto[];
  pendingRequests: PendingUserChangeRequestDto[];
  onRefresh: () => Promise<void>;
}> = ({ policy: initialPolicy, users, pendingRequests, onRefresh }) => {
  const { repositories } = useEnterpriseContext();
  const [policy, setPolicy] = useState<TenantLifecyclePolicyDto>(initialPolicy);
  const [offEmp, setOffEmp] = useState('');
  const [offReason, setOffReason] = useState<OffboardingReasonCode>('RENUNCIA_VOLUNTARIA');
  const [offDelegate, setOffDelegate] = useState('');
  const [decisionsByReq, setDecisionsByReq] = useState<Record<string, Record<string, 'APPROVED' | 'REJECTED'>>>({});

  const toggleGuardedField = (key: ApprovalGuardedFieldKey) => {
    const exists = policy.approval_required_fields.includes(key);
    setPolicy({
      ...policy,
      approval_required_fields: exists
        ? policy.approval_required_fields.filter((f) => f !== key)
        : [...policy.approval_required_fields, key],
    });
  };

  const handleSavePolicy = async () => {
    const res = await repositories.iamOrg.saveLifecyclePolicy(policy);
    if (res?.success) {
      toast.success('Políticas de bajas, handover y aprobación selectiva guardadas');
      await onRefresh();
    }
  };

  const handleOffboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offEmp) return;
    const res = await repositories.iamOrg.requestOrExecuteOffboarding({
      employee_number: offEmp,
      reason: offReason,
      handover_target_employee_number: offDelegate || null,
    });
    if (res?.success) {
      toast.success(
        res.mode_executed === 'IMMEDIATE_AUTO'
          ? `Baja aplicada (${offReason}) · Handover a ${res.handover?.target_leader_name} (${res.handover?.reassigned_open_capas.length || 0} CAPAs reasignados)`
          : `Baja enviada a Bandeja de Confirmación (${res.pending_request_id})`
      );
      setOffEmp('');
      await onRefresh();
    }
  };

  const handleApplyDiffDecisions = async (req: PendingUserChangeRequestDto) => {
    const map = decisionsByReq[req.request_id] || {};
    if (Object.keys(map).length === 0) {
      toast.warning('Selecciona Aprobar o Rechazar en al menos un campo del Diff.');
      return;
    }
    const res = await repositories.iamOrg.resolveSelectiveChangeDiff({
      request_id: req.request_id,
      decisions: map,
    });
    if (res?.success) {
      toast.success(
        `Diff aplicado: ${res.approved_fields?.length || 0} aprobados, ${res.rejected_fields?.length || 0} rechazados (registrado en UniversalRevisionLedger)`
      );
      await onRefresh();
    }
  };

  const openRequests = pendingRequests.filter((r) => r.status === 'PENDING' || r.status === 'PARTIALLY_RESOLVED');

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-7 p-4 space-y-3">
          <div className="font-bold text-slate-900">Políticas Configurables de Bajas y Aprobación Selectiva (Diff)</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Modo de Bajas (AD/Google o Excel)</label>
              <EnterpriseSelect
                value={policy.offboarding_mode}
                onChange={(v) => setPolicy({ ...policy, offboarding_mode: v as 'IMMEDIATE_AUTO' | 'CONFIRMATION_INBOX' })}
                options={[
                  { value: 'CONFIRMATION_INBOX', label: 'Bandeja de Confirmación de Baja' },
                  { value: 'IMMEDIATE_AUTO', label: 'Baja Automática Inmediata + Handover' },
                ]}
              />
            </div>
            <div className="flex flex-col justify-center gap-2 pt-2">
              <div className="flex items-center justify-between">
                <span>Preservar operación al cambiar nómina</span>
                <Switch
                  checked={policy.preserve_operational_scopes_on_payroll_sync}
                  onChange={(v) => setPolicy({ ...policy, preserve_operational_scopes_on_payroll_sync: v })}
                />
              </div>
              <div className="flex items-center justify-between">
                <span>Auto-Handover al Líder del Grupo</span>
                <Switch
                  checked={policy.auto_handover_to_team_leader}
                  onChange={(v) => setPolicy({ ...policy, auto_handover_to_team_leader: v })}
                />
              </div>
            </div>
          </div>

          <div>
            <div className="font-semibold text-slate-700 mb-1.5">Campos que exigen Aprobación Selectiva con Diff:</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {APPROVAL_GUARDED_FIELD_CATALOG.map((f) => {
                const active = policy.approval_required_fields.includes(f.key);
                return (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => toggleGuardedField(f.key)}
                    className={`text-left px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                      active ? 'bg-indigo-50 border-indigo-400 text-indigo-950 font-bold' : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    {active ? '✓ ' : '+ '}
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button type="button" onClick={handleSavePolicy} className="px-4 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer">
            Guardar Política de Ciclo de Vida
          </button>
        </Card>

        <Card className="lg:col-span-5 p-4 space-y-3">
          <div className="font-bold text-slate-900">Ejecutar Baja con Motivo &amp; Handover de Trabajo Huérfano</div>
          <form onSubmit={handleOffboard} className="space-y-2.5">
            <EnterpriseSelect
              value={offEmp}
              onChange={setOffEmp}
              searchable
              placeholder="Selecciona colaborador activo..."
              options={users
                .filter((u) => u.status === 'ACTIVE')
                .map((u) => ({ value: u.employee_number, label: `${u.employee_number} · ${u.nombre}` }))}
            />
            <EnterpriseSelect
              value={offReason}
              onChange={setOffReason}
              options={policy.offboarding_reasons.map((r) => ({ value: r.code, label: r.label }))}
            />
            <EnterpriseSelect
              value={offDelegate}
              onChange={setOffDelegate}
              searchable
              options={[
                { value: '', label: 'Automático → Líder del Grupo Operativo' },
                ...users
                  .filter((u) => u.status === 'ACTIVE' && u.employee_number !== offEmp)
                  .map((u) => ({ value: u.employee_number, label: `Receptor: ${u.employee_number} · ${u.nombre}` })),
              ]}
            />
            <button
              type="submit"
              disabled={!offEmp}
              className="w-full py-2 rounded-lg bg-rose-600 text-white font-bold cursor-pointer disabled:opacity-40"
            >
              {policy.offboarding_mode === 'IMMEDIATE_AUTO'
                ? 'Aplicar Baja Inmediata + Handover'
                : 'Enviar a Bandeja de Confirmación de Baja'}
            </button>
          </form>
        </Card>
      </div>

      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="font-bold text-slate-900">Bandeja de Aprobación Selectiva con Comparativo Diff (Antes → Después)</div>
          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
            {openRequests.length} pendientes
          </span>
        </div>
        {openRequests.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-slate-500">
            No hay solicitudes de cambio o confirmaciones de baja pendientes.
          </div>
        ) : (
          <div className="space-y-3">
            {openRequests.map((req) => {
              const reqDecisions = decisionsByReq[req.request_id] || {};
              return (
                <div key={req.request_id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold text-slate-900">{req.employee_number}</span> ·{' '}
                      <span className="font-bold text-slate-800">{req.employee_name}</span>
                      <span className="ml-2 px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                        {req.request_kind} · {req.source}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleApplyDiffDecisions(req)}
                      className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold text-[11px] cursor-pointer"
                    >
                      Aplicar Decisiones Seleccionadas
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {req.changes.map((ch) => {
                      const picked = reqDecisions[ch.change_id] || (ch.status !== 'PENDING' ? ch.status : '');
                      return (
                        <div key={ch.change_id} className="rounded-lg border border-slate-200 bg-white px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-slate-800">{ch.label}</div>
                            <div className="font-mono text-[11px] flex flex-wrap items-center gap-1.5 mt-0.5">
                              <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 line-through">{ch.before_value || '—'}</span>
                              <span>→</span>
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 font-bold">{ch.after_value || '—'}</span>
                            </div>
                          </div>
                          {ch.status === 'PENDING' ? (
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setDecisionsByReq((prev) => ({
                                    ...prev,
                                    [req.request_id]: { ...(prev[req.request_id] || {}), [ch.change_id]: 'APPROVED' },
                                  }))
                                }
                                className={`px-2.5 py-1 rounded border text-[11px] font-bold cursor-pointer ${
                                  picked === 'APPROVED' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-emerald-700 border-emerald-300'
                                }`}
                              >
                                Aprobar
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDecisionsByReq((prev) => ({
                                    ...prev,
                                    [req.request_id]: { ...(prev[req.request_id] || {}), [ch.change_id]: 'REJECTED' },
                                  }))
                                }
                                className={`px-2.5 py-1 rounded border text-[11px] font-bold cursor-pointer ${
                                  picked === 'REJECTED' ? 'bg-rose-600 text-white border-rose-600' : 'bg-white text-rose-700 border-rose-300'
                                }`}
                              >
                                Rechazar
                              </button>
                            </div>
                          ) : (
                            <span className="font-mono text-[10px] font-bold text-slate-500">{ch.status}</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
};
