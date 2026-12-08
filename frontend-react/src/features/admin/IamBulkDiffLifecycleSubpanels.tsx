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
  buildBulkUserErrorWorkbookSheets,
  buildBulkUsersTemplateCsv,
  mapMatrixToBulkUserRows,
  parseBulkUsersCsv,
  parseXlsxArrayBuffer,
} from '../../../../src/domain/services/EnterpriseIamOrgService';
import { downloadXlsxWorkbook } from '../../shared/utils/xlsxExporter';

const PERMISSION_LABELS: ReadonlyArray<{ code: RbacPermissionCode; label: string }> = [
  { code: 'KIOSK_AUDIT', label: 'Ejecutar inspecciones y auditorías' },
  { code: 'TRIAJE_REPORT', label: 'Registrar reporte rápido QR' },
  { code: 'CAPA_VIEW', label: 'Consultar acciones correctivas (CAPA)' },
  { code: 'CAPA_RESOLVE', label: 'Documentar resolución de hallazgos' },
  { code: 'CAPA_CLOSE_MFA', label: 'Firmar y cerrar acciones correctivas' },
  { code: 'ASSETS_VIEW', label: 'Consultar inventario de activos' },
  { code: 'ASSETS_EDIT', label: 'Administrar inventario de activos' },
  { code: 'QUALITY_EDIT', label: 'Administrar protocolos y criterios' },
  { code: 'SOPS_VIEW', label: 'Consultar procedimientos (SOP)' },
  { code: 'SOPS_APPROVE', label: 'Aprobar procedimientos (SOP)' },
  { code: 'BI_VIEW', label: 'Consultar reportes e indicadores' },
  { code: 'ADMIN_CONFIG', label: 'Configuración organizacional' },
  { code: 'READ_ONLY', label: 'Solo consulta' },
  { code: 'NO_ACCESS', label: 'Sin acceso en esta sede' },
];

const GUARDED_FIELD_LABELS: ReadonlyArray<{ key: ApprovalGuardedFieldKey; label: string }> = [
  { key: 'operational_scopes', label: 'Cambio de planta donde trabaja' },
  { key: 'rbac_template', label: 'Cambio de perfil de permisos' },
  { key: 'work_team_id', label: 'Cambio de equipo de trabajo' },
  { key: 'payroll_site_id', label: 'Cambio de planta de contratación' },
  { key: 'base_shift_id', label: 'Cambio de turno habitual' },
  { key: 'status', label: 'Suspensión o baja del colaborador' },
];

const PERM_LABEL_MAP = new Map(PERMISSION_LABELS.map((p) => [p.code, p.label]));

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
        toast.success(`Perfil de acceso '${res.template?.nombre}' guardado`);
        setCode('');
        setNombre('');
        setDescripcion('');
        await onRefresh();
      } else {
        toast.error(res?.error || 'No se pudo guardar el perfil');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
      <Card className="lg:col-span-5 p-4 space-y-3">
        <div className="font-bold text-slate-900">Crear Nuevo Perfil de Acceso</div>
        <p className="text-[11px] text-slate-500">
          Crea perfiles reutilizables (ej. Auditor de Piso, Supervisor de Calidad, Solo Consulta) para asignarlos en 1 clic por planta.
        </p>
        <form onSubmit={handleSave} className="space-y-2.5">
          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="CLAVE"
              className="rounded-lg border border-slate-300 px-2 py-1.5 font-mono uppercase"
            />
            <input
              type="text"
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Nombre del Perfil (ej. Inspector Línea A) *"
              className="col-span-2 rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
          </div>
          <input
            type="text"
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="¿Qué puede hacer una persona con este perfil?"
            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
          />
          <EnterpriseSelect
            value={baseRole}
            onChange={(v) => setBaseRole(v as TenantPlaneRole)}
            options={[
              { value: 'AUDITOR', label: 'Nivel base: Auditor de Piso' },
              { value: 'SUPERVISOR', label: 'Nivel base: Supervisor Operativo' },
              { value: 'TECNICO_CAPA', label: 'Nivel base: Técnico de Mantenimiento / Fallas' },
              { value: 'ADMIN_CALIDAD', label: 'Nivel base: Ingeniero / Admin de Calidad' },
              { value: 'ADMIN_PLANTA', label: 'Nivel base: Administrador de Planta' },
              { value: 'AUDITOR_EXTERNO', label: 'Nivel base: Solo Consulta / Auditor Externo' },
            ]}
          />
          <div className="space-y-1">
            <div className="font-semibold text-slate-700">Permisos incluidos:</div>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {PERMISSION_LABELS.map((p) => {
                const active = perms.includes(p.code);
                return (
                  <button
                    key={p.code}
                    type="button"
                    onClick={() => togglePerm(p.code)}
                    className={`px-2 py-1 rounded-md border text-[10px] font-bold cursor-pointer ${
                      active ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-300'
                    }`}
                  >
                    {active ? '✓ ' : '+ '}
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer"
          >
            {saving ? 'Guardando...' : 'Guardar Perfil de Acceso'}
          </button>
        </form>
      </Card>

      <Card className="lg:col-span-7 p-4 space-y-2.5">
        <div className="font-bold text-slate-900">Perfiles de Acceso Disponibles ({templates.length})</div>
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {templates.map((t) => (
            <div key={t.template_id} className="rounded-xl border border-slate-200 p-3 flex items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-slate-900">{t.nombre}</span>
                  {t.is_no_access && <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">Bloquea acceso</span>}
                  {t.is_read_only && !t.is_no_access && <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">Solo consulta</span>}
                </div>
                <div className="text-[11px] text-slate-500">{t.descripcion}</div>
                <div className="text-[10px] text-slate-600">
                  {t.permissions.map((p) => PERM_LABEL_MAP.get(p) || p).join(' · ')}
                </div>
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
  const [rowFilter, setRowFilter] = useState<'ACTIONABLE' | 'ALL' | 'CREATE' | 'UPDATE' | 'UNCHANGED' | 'ERROR'>('ACTIONABLE');
  const [selectedMissingEmpNums, setSelectedMissingEmpNums] = useState<string[]>([]);

  const applyPreviewResult = (res: BulkUserImportPreviewResult | null) => {
    setPreview(res);
    setSelectedMissingEmpNums([]); // Nunca preseleccionar bajas por seguridad
    if (res && res.summary.creates + res.summary.direct_updates + res.summary.pending_approval_updates + res.summary.errors === 0) {
      setRowFilter('ALL');
    } else {
      setRowFilter('ACTIONABLE');
    }
  };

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
      applyPreviewResult(res);
      toast.info(`Archivo ${file.name} revisado: ${rows.length} colaboradores analizados`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'No se pudo leer el archivo Excel/CSV');
    }
    e.target.value = '';
  };

  const handlePreviewCsv = async () => {
    setWorking(true);
    try {
      const rows = parseBulkUsersCsv(csvText);
      setParsedRows(rows);
      const res = await repositories.iamOrg.previewBulkUsersImport(rows);
      applyPreviewResult(res);
    } finally {
      setWorking(false);
    }
  };

  const handleDownloadErrorWorkbook = () => {
    if (!preview) return;
    const errorRows = preview.rows.filter((r) => r.action === 'ERROR');
    if (errorRows.length === 0) return;
    const sheets = buildBulkUserErrorWorkbookSheets(errorRows);
    downloadXlsxWorkbook('Errores_Carga_Colaboradores.xlsx', sheets);
    toast.success(`Excel de errores descargado (${errorRows.length} fila(s) con motivo)`);
  };

  const toggleMissingSelection = (empNum: string) => {
    setSelectedMissingEmpNums((prev) =>
      prev.includes(empNum) ? prev.filter((x) => x !== empNum) : [...prev, empNum]
    );
  };

  const handleCommit = async () => {
    const rows = parsedRows.length > 0 ? parsedRows : parseBulkUsersCsv(csvText);
    setWorking(true);
    try {
      const res = await repositories.iamOrg.commitBulkUsersImport(rows, {
        source: 'BULK_EXCEL',
        confirm_missing_offboarding_employee_numbers: selectedMissingEmpNums,
      });
      if (res?.success) {
        const offMsg =
          res.offboarding_queued_count && res.offboarding_queued_count > 0
            ? `, ${res.offboarding_queued_count} posibles bajas enviadas a revisión`
            : '';
        toast.success(
          `Conciliación completada: ${res.created_count} nuevos, ${res.updated_count} actualizados, ${res.queued_approval_count} en aprobación${offMsg}`
        );
        setPreview(null);
        setSelectedMissingEmpNums([]);
        await onRefresh();
      }
    } finally {
      setWorking(false);
    }
  };

  const handleDownloadXlsxTemplate = () => {
    downloadXlsxWorkbook('Plantilla_Colaboradores_ESD.xlsx', [
      {
        name: 'Colaboradores',
        headers: ['ID Empleado', 'Nombre', 'Correo (Opcional)', 'Planta Nómina', 'Plantas Operativas', 'Plantilla RBAC', 'Grupo Operativo', 'Turno', 'PIN Inicial', 'NFC'],
        rows: [
          ['EMP-2001', 'Ana Sofía Morales', 'ana.morales@empresa.com', defaultPlant, `${defaultPlant}:QUALITY_ENG`, 'QUALITY_ENG', 'TEAM-CALIDAD', 'T1', '4829', 'NFC-2001'],
          ['EMP-2002', 'Luis Fernando Ortiz', '', defaultPlant, `${defaultPlant}:FLOOR_AUDITOR`, 'FLOOR_AUDITOR', 'TEAM-PRODUCCION', 'T2', '7315', 'NFC-2002'],
        ],
      },
    ]);
  };

  const ACTION_META: Record<string, { label: string; cls: string }> = {
    CREATE: { label: 'NUEVO', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
    UPDATE_DIRECT: { label: 'ACTUALIZACIÓN', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
    UPDATE_PENDING_APPROVAL: { label: 'ACTUALIZACIÓN (APROBACIÓN)', cls: 'bg-amber-100 text-amber-900 border-amber-200' },
    UNCHANGED: { label: 'SIN CAMBIOS', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
    ERROR: { label: 'ERROR / DUPLICADO', cls: 'bg-rose-100 text-rose-800 border-rose-200' },
  };

  const filteredPreviewRows = (preview?.rows || []).filter((r) => {
    if (rowFilter === 'ALL') return true;
    if (rowFilter === 'ACTIONABLE') return r.action !== 'UNCHANGED';
    if (rowFilter === 'UPDATE') return r.action === 'UPDATE_DIRECT' || r.action === 'UPDATE_PENDING_APPROVAL';
    return r.action === rowFilter;
  });

  const missingActiveUsers = preview?.missing_active_users || [];

  return (
    <Card className="p-4 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-bold text-slate-900">Conciliación y Carga Masiva de Colaboradores (Excel / CSV)</div>
          <div className="text-[11px] text-slate-500">
            Revisa altas, cambios Antes → Después, filas sin cambios, duplicados y posibles bajas antes de guardar. Ningún colaborador se desactiva sin tu confirmación explícita.
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleDownloadXlsxTemplate}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-bold cursor-pointer hover:bg-slate-50"
          >
            ↓ Descargar Plantilla Excel
          </button>
          <label className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer hover:bg-slate-800">
            ↑ Subir Archivo Excel / CSV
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

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handlePreviewCsv}
          disabled={working}
          className="px-4 py-1.5 rounded-lg border border-sky-600 text-sky-700 font-bold cursor-pointer hover:bg-sky-50"
        >
          1. Revisar Archivo Antes de Guardar
        </button>
        {preview && preview.summary.errors > 0 && (
          <button
            type="button"
            onClick={handleDownloadErrorWorkbook}
            className="px-3.5 py-1.5 rounded-lg border border-rose-300 bg-rose-50 text-rose-800 font-bold cursor-pointer hover:bg-rose-100"
          >
            ↓ Descargar Excel con {preview.summary.errors} error(es)
          </button>
        )}
        {preview && (
          <button
            type="button"
            onClick={handleCommit}
            disabled={working}
            className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
          >
            2. Confirmar Carga ({preview.summary.creates} nuevos · {preview.summary.direct_updates + preview.summary.pending_approval_updates} cambios
            {selectedMissingEmpNums.length > 0 ? ` · ${selectedMissingEmpNums.length} bajas a revisión` : ''})
          </button>
        )}
      </div>

      {preview && (
        <div className="space-y-3 pt-2 border-t border-slate-200">
          {/* KPIs interactivos para filtrar la vista previa */}
          <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setRowFilter('ACTIONABLE')}
              className={`px-2.5 py-1 rounded-full border cursor-pointer ${
                rowFilter === 'ACTIONABLE' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              Con acción ({preview.summary.total_rows - preview.summary.unchanged})
            </button>
            <button
              type="button"
              onClick={() => setRowFilter('CREATE')}
              className={`px-2.5 py-1 rounded-full border cursor-pointer ${
                rowFilter === 'CREATE' ? 'bg-emerald-700 text-white border-emerald-700' : 'bg-emerald-50 text-emerald-800 border-emerald-200'
              }`}
            >
              Nuevos: {preview.summary.creates}
            </button>
            <button
              type="button"
              onClick={() => setRowFilter('UPDATE')}
              className={`px-2.5 py-1 rounded-full border cursor-pointer ${
                rowFilter === 'UPDATE' ? 'bg-sky-700 text-white border-sky-700' : 'bg-sky-50 text-sky-800 border-sky-200'
              }`}
            >
              Actualizaciones: {preview.summary.direct_updates + preview.summary.pending_approval_updates}
            </button>
            <button
              type="button"
              onClick={() => setRowFilter('UNCHANGED')}
              className={`px-2.5 py-1 rounded-full border cursor-pointer ${
                rowFilter === 'UNCHANGED' ? 'bg-slate-700 text-white border-slate-700' : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              Sin cambios (omitidos): {preview.summary.unchanged}
            </button>
            <button
              type="button"
              onClick={() => setRowFilter('ERROR')}
              className={`px-2.5 py-1 rounded-full border cursor-pointer ${
                rowFilter === 'ERROR' ? 'bg-rose-700 text-white border-rose-700' : 'bg-rose-50 text-rose-800 border-rose-200'
              }`}
            >
              Duplicados / Errores: {preview.summary.errors}
            </button>
            <button
              type="button"
              onClick={() => setRowFilter('ALL')}
              className={`px-2.5 py-1 rounded-full border cursor-pointer ${
                rowFilter === 'ALL' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-500 border-slate-200'
              }`}
            >
              Ver todas ({preview.summary.total_rows})
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-1.5">Fila</th>
                  <th className="px-3 py-1.5">Núm. Empleado</th>
                  <th className="px-3 py-1.5">Nombre</th>
                  <th className="px-3 py-1.5">Clasificación</th>
                  <th className="px-3 py-1.5">Detalle / Cambios (Antes → Después)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPreviewRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-4 text-center text-slate-500">
                      No hay filas en esta categoría.
                    </td>
                  </tr>
                ) : (
                  filteredPreviewRows.map((r) => {
                    const meta = ACTION_META[r.action] || ACTION_META.UNCHANGED;
                    return (
                      <tr key={`${r.row_number}-${r.employee_number}`}>
                        <td className="px-3 py-1.5 font-mono">{r.row_number}</td>
                        <td className="px-3 py-1.5 font-mono font-bold">{r.employee_number}</td>
                        <td className="px-3 py-1.5">{r.nombre}</td>
                        <td className="px-3 py-1.5">
                          <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${meta.cls}`}>
                            {r.is_duplicate ? 'DUPLICADO' : meta.label}
                          </span>
                        </td>
                        <td className="px-3 py-1.5">
                          {r.errors.length > 0 && <div className="text-rose-700 font-semibold">{r.errors.join('; ')}</div>}
                          {r.warnings.length > 0 && <div className="text-amber-700">{r.warnings.join('; ')}</div>}
                          {r.action === 'CREATE' && (
                            <div className="text-emerald-700">
                              Alta lista con sede {r.normalized?.payroll_site_id || defaultPlant}
                              {r.normalized?.base_shift_code ? ` · Turno ${r.normalized.base_shift_code}` : ''}
                              {r.normalized?.role_template_code ? ` · Perfil ${r.normalized.role_template_code}` : ''}
                            </div>
                          )}
                          {r.action === 'UNCHANGED' && (
                            <span className="text-slate-400">Sin diferencias detectadas (se omitirá al guardar)</span>
                          )}
                          {r.diffs.map((d) => (
                            <div key={d.field} className="text-[11px]">
                              <strong>{d.label}:</strong> {d.before_value || '—'} →{' '}
                              <span className="text-sky-700 font-semibold">{d.after_value}</span>
                              {d.requires_approval && (
                                <span className="ml-1 text-amber-700 font-bold">(Requiere aprobación)</span>
                              )}
                            </div>
                          ))}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* DETECCIÓN SEGURA DE POSIBLES BAJAS (NO VIENEN EN ESTE ARCHIVO) */}
          {missingActiveUsers.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold text-amber-950">
                    ⚠️ No vienen en este archivo — Posibles Bajas ({missingActiveUsers.length})
                  </div>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    Protección activa: <strong>ningún colaborador se elimina ni desactiva automáticamente</strong>. Marca únicamente a quienes desees enviar a revisión explícita en &quot;Bajas y Cambios&quot;.
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-white border border-amber-300 text-amber-900 text-[10px] font-bold">
                  {selectedMissingEmpNums.length} marcado(s) para revisión
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                {missingActiveUsers.map((mu) => {
                  const checked = selectedMissingEmpNums.includes(mu.employee_number);
                  return (
                    <label
                      key={mu.employee_number}
                      className={`flex items-start gap-2 p-2 rounded-lg border cursor-pointer transition ${
                        checked ? 'bg-amber-100/80 border-amber-400' : 'bg-white border-amber-200/80'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleMissingSelection(mu.employee_number)}
                        className="mt-0.5"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">
                          {mu.nombre} <span className="font-mono text-slate-500">({mu.employee_number})</span>
                        </div>
                        <div className="text-[10px] text-slate-600">
                          Sede: {mu.payroll_site_id}
                          {mu.work_team_name ? ` · Grupo: ${mu.work_team_name}` : ''}
                          {mu.base_shift_name ? ` · Turno: ${mu.base_shift_name}` : ''}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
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
      toast.success('Reglas de bajas y aprobación de cambios guardadas');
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
          ? `Baja aplicada · Sus pendientes pasaron a ${res.handover?.target_leader_name} (${res.handover?.reassigned_open_capas.length || 0} acciones abiertas reasignadas)`
          : `Baja enviada a tu bandeja de confirmación`
      );
      setOffEmp('');
      await onRefresh();
    }
  };

  const handleApplyDiffDecisions = async (req: PendingUserChangeRequestDto) => {
    const map = decisionsByReq[req.request_id] || {};
    if (Object.keys(map).length === 0) {
      toast.warning('Elige Aprobar o Rechazar en al menos un cambio.');
      return;
    }
    const res = await repositories.iamOrg.resolveSelectiveChangeDiff({
      request_id: req.request_id,
      decisions: map,
    });
    if (res?.success) {
      toast.success(
        `Cambios procesados: ${res.approved_fields?.length || 0} aprobados y ${res.rejected_fields?.length || 0} rechazados`
      );
      await onRefresh();
    }
  };

  const openRequests = pendingRequests.filter((r) => r.status === 'PENDING' || r.status === 'PARTIALLY_RESOLVED');

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-7 p-4 space-y-3">
          <div className="font-bold text-slate-900">Reglas de Bajas y Aprobación de Cambios</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">¿Cómo procesar una baja de personal?</label>
              <EnterpriseSelect
                value={policy.offboarding_mode}
                onChange={(v) => setPolicy({ ...policy, offboarding_mode: v as 'IMMEDIATE_AUTO' | 'CONFIRMATION_INBOX' })}
                options={[
                  { value: 'CONFIRMATION_INBOX', label: 'Pedir confirmación del administrador primero' },
                  { value: 'IMMEDIATE_AUTO', label: 'Aplicar baja automática y pasar pendientes al líder' },
                ]}
              />
            </div>
            <div className="flex flex-col justify-center gap-2 pt-2">
              <div className="flex items-center justify-between">
                <span>Mantener plantas donde trabaja si cambia de nómina</span>
                <Switch
                  checked={policy.preserve_operational_scopes_on_payroll_sync}
                  onChange={(v) => setPolicy({ ...policy, preserve_operational_scopes_on_payroll_sync: v })}
                />
              </div>
              <div className="flex items-center justify-between">
                <span>Pasar pendientes al líder del equipo al dar de baja</span>
                <Switch
                  checked={policy.auto_handover_to_team_leader}
                  onChange={(v) => setPolicy({ ...policy, auto_handover_to_team_leader: v })}
                />
              </div>
            </div>
          </div>

          <div>
            <div className="font-semibold text-slate-700 mb-1.5">¿Qué cambios deben pasar por tu aprobación antes de aplicarse?</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {GUARDED_FIELD_LABELS.map((f) => {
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
            Guardar Reglas
          </button>
        </Card>

        <Card className="lg:col-span-5 p-4 space-y-3">
          <div className="font-bold text-slate-900">Registrar Baja y Reasignar Pendientes</div>
          <p className="text-[11px] text-slate-500">
            El historial firmado del colaborador se conserva intacto; sus acciones abiertas y auditorías pendientes se transfieren automáticamente.
          </p>
          <form onSubmit={handleOffboard} className="space-y-2.5">
            <EnterpriseSelect
              value={offEmp}
              onChange={setOffEmp}
              searchable
              placeholder="Selecciona a la persona..."
              options={users
                .filter((u) => u.status === 'ACTIVE')
                .map((u) => ({ value: u.employee_number, label: `${u.nombre} (${u.employee_number})` }))}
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
                { value: '', label: 'Automático → Líder de su equipo de trabajo' },
                ...users
                  .filter((u) => u.status === 'ACTIVE' && u.employee_number !== offEmp)
                  .map((u) => ({ value: u.employee_number, label: `Entregar pendientes a: ${u.nombre}` })),
              ]}
            />
            <button
              type="submit"
              disabled={!offEmp}
              className="w-full py-2 rounded-lg bg-rose-600 text-white font-bold cursor-pointer disabled:opacity-40"
            >
              {policy.offboarding_mode === 'IMMEDIATE_AUTO'
                ? 'Dar de Baja y Reasignar Pendientes'
                : 'Enviar a Confirmación de Baja'}
            </button>
          </form>
        </Card>
      </div>

      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="font-bold text-slate-900">Bandeja de Cambios por Aprobar (Antes vs. Después)</div>
          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
            {openRequests.length} pendientes
          </span>
        </div>
        {openRequests.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-slate-500">
            No tienes cambios ni bajas pendientes de revisión.
          </div>
        ) : (
          <div className="space-y-3">
            {openRequests.map((req) => {
              const reqDecisions = decisionsByReq[req.request_id] || {};
              return (
                <div key={req.request_id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-slate-900">{req.employee_name}</span>{' '}
                      <span className="font-mono text-slate-500">({req.employee_number})</span>
                      <span className="ml-2 px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                        {req.request_kind === 'OFFBOARDING_CONFIRMATION' ? 'Confirmación de Baja' : 'Cambio Propuesto'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleApplyDiffDecisions(req)}
                      className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold text-[11px] cursor-pointer"
                    >
                      Aplicar Decisiones
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {req.changes.map((ch) => {
                      const picked = reqDecisions[ch.change_id] || (ch.status !== 'PENDING' ? ch.status : '');
                      return (
                        <div key={ch.change_id} className="rounded-lg border border-slate-200 bg-white px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-slate-800">{ch.label}</div>
                            <div className="text-[11px] flex flex-wrap items-center gap-1.5 mt-0.5">
                              <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 line-through">{ch.before_value || 'Sin dato'}</span>
                              <span>→</span>
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 font-bold">{ch.after_value || 'Sin dato'}</span>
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
                            <span className="text-[10px] font-bold text-slate-500">
                              {ch.status === 'APPROVED' ? 'Aprobado' : 'Rechazado'}
                            </span>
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
