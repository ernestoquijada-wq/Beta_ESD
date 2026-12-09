import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  CalibratedInstrumentDto,
  CalibratedInstrumentType,
  CustomFieldDefinitionDto,
  CustomFieldScope,
  CustomFieldType,
  MultidisciplinaryDiscipline,
  MultidisciplinaryTeamDto,
  OrgHierarchyNodeDto,
  WorkspacePlantCatalogItem,
} from '../../core/types/domain';
import { BrandIcon, Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import { resolveUniqueScopedOrgNodes } from '../../shared/utils/catalogDedupHelpers';

const DISCIPLINE_OPTIONS: Array<{ value: MultidisciplinaryDiscipline; label: string }> = [
  { value: 'CALIDAD', label: 'Calidad y Metrología' },
  { value: 'MANTENIMIENTO', label: 'Mantenimiento Eléctrico / Tierras' },
  { value: 'INGENIERIA', label: 'Ingeniería de Procesos' },
  { value: 'PRODUCCION', label: 'Producción / Supervisión Piso' },
];

const INSTRUMENT_TYPE_OPTIONS: Array<{ value: CalibratedInstrumentType; label: string }> = [
  { value: 'MEGOHMETRO', label: 'Megóhmetro (Resistencia 10^n Ω)' },
  { value: 'CARGA_PLACA_IONIZADOR', label: 'Monitor Placa Cargada (Ionizadores STM3.1)' },
  { value: 'CAMPO_ELECTROSTATICO', label: 'Medidor de Campo Electrostático' },
  { value: 'VERIFICADOR_MUNEQUERA_CALZADO', label: 'Verificador Muñequera / Calzado' },
  { value: 'TERMOHIGROMETRO', label: 'Termohigrómetro Ambiental (%HR / °C)' },
];

const FIELD_TYPE_OPTIONS: Array<{ value: CustomFieldType; label: string }> = [
  { value: 'TEXT', label: 'Texto Libre' },
  { value: 'NUMBER', label: 'Numérico' },
  { value: 'SELECT', label: 'Lista Desplegable' },
  { value: 'DATE', label: 'Fecha' },
  { value: 'BOOLEAN', label: 'Sí / No' },
];

const FIELD_SCOPE_OPTIONS: Array<{ value: CustomFieldScope; label: string }> = [
  { value: 'BOTH', label: 'Ubicaciones (Cuadrantes) y Activos' },
  { value: 'ASSET', label: 'Solo Activos / Estaciones' },
  { value: 'ORG_NODE', label: 'Solo Nodos Organizacionales' },
];

export const TeamsAndInstrumentsPanel: React.FC<{
  plants: WorkspacePlantCatalogItem[];
  orgNodes: OrgHierarchyNodeDto[];
  initialSection?: 'teams' | 'instruments' | 'custom_fields';
  onCatalogChanged?: () => Promise<void> | void;
}> = ({ plants, orgNodes, initialSection = 'teams', onCatalogChanged }) => {
  const { repositories } = useEnterpriseContext();
  const [section, setSection] = useState<'teams' | 'instruments' | 'custom_fields'>(initialSection);
  const [teams, setTeams] = useState<MultidisciplinaryTeamDto[]>([]);
  const [instruments, setInstruments] = useState<CalibratedInstrumentDto[]>([]);
  const [fields, setFields] = useState<CustomFieldDefinitionDto[]>([]);
  const [saving, setSaving] = useState(false);

  // Team Form
  const [teamDisciplina, setTeamDisciplina] = useState<MultidisciplinaryDiscipline>('MANTENIMIENTO');
  const [teamName, setTeamName] = useState('');
  const [teamLeaderName, setTeamLeaderName] = useState('');
  const [teamLeaderEmail, setTeamLeaderEmail] = useState('');
  const [teamSlaHours, setTeamSlaHours] = useState('8');
  const [teamPlantId, setTeamPlantId] = useState(plants[0]?.id_planta || '');
  const [teamNodeId, setTeamNodeId] = useState('');

  // Instrument Form
  const [instType, setInstType] = useState<CalibratedInstrumentType>('MEGOHMETRO');
  const [instModel, setInstModel] = useState('');
  const [instSerial, setInstSerial] = useState('');
  const [instNist, setInstNist] = useState('');
  const [instLab, setInstLab] = useState('MetroLab ISO/IEC 17025');
  const [instCalDate, setInstCalDate] = useState(new Date().toISOString().slice(0, 10));
  const [instExpDate, setInstExpDate] = useState(
    new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10)
  );
  const [instPlantId, setInstPlantId] = useState(plants[0]?.id_planta || '');

  // Custom Field Form
  const [fldLabel, setFldLabel] = useState('');
  const [fldScope, setFldScope] = useState<CustomFieldScope>('BOTH');
  const [fldType, setFldType] = useState<CustomFieldType>('TEXT');
  const [fldOptionsCsv, setFldOptionsCsv] = useState('');
  const [fldPlaceholder, setFldPlaceholder] = useState('');

  const loadAll = async () => {
    const [tRes, iRes, fRes] = await Promise.all([
      repositories.admin.getMultidisciplinaryTeams?.().catch(() => null),
      repositories.admin.getCalibratedInstruments?.().catch(() => null),
      repositories.admin.getCustomFieldDefinitions?.().catch(() => null),
    ]);
    if (tRes?.success) setTeams(tRes.teams || []);
    if (iRes?.success) setInstruments(iRes.instruments || []);
    if (fRes?.success) setFields(fRes.definitions || []);
  };

  useEffect(() => {
    loadAll();
  }, [repositories]);

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamName.trim() || !repositories.admin.saveMultidisciplinaryTeam) return;
    setSaving(true);
    try {
      const res = await repositories.admin.saveMultidisciplinaryTeam({
        disciplina: teamDisciplina,
        nombre: teamName.trim(),
        lider_nombre: teamLeaderName.trim() || undefined,
        lider_email: teamLeaderEmail.trim() || undefined,
        sla_horas_objetivo: Number(teamSlaHours || 8),
        id_planta: teamPlantId || null,
        org_node_ids: teamNodeId ? [teamNodeId] : [],
      });
      if (res?.success) {
        toast.success(`Equipo ${teamDisciplina} guardado`);
        setTeamName('');
        setTeamLeaderName('');
        setTeamLeaderEmail('');
        await loadAll();
        await onCatalogChanged?.();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveInstrument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!instModel.trim() || !instSerial.trim() || !instNist.trim() || !repositories.admin.saveCalibratedInstrument) {
      toast.error('Completa marca/modelo, número de serie y certificado NIST.');
      return;
    }
    setSaving(true);
    try {
      const res = await repositories.admin.saveCalibratedInstrument({
        tipo_instrumento: instType,
        marca_modelo: instModel.trim(),
        numero_serie: instSerial.trim(),
        certificado_nist: instNist.trim(),
        laboratorio_calibracion: instLab.trim(),
        fecha_calibracion: instCalDate,
        fecha_vencimiento: instExpDate,
        id_planta: instPlantId || null,
      });
      if (res?.success) {
        toast.success(`Instrumento ${res.instrument?.id_instrumento || ''} registrado en catálogo metrológico`);
        setInstModel('');
        setInstSerial('');
        setInstNist('');
        await loadAll();
        await onCatalogChanged?.();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCustomField = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fldLabel.trim() || !repositories.admin.saveCustomFieldDefinition) return;
    setSaving(true);
    try {
      const res = await repositories.admin.saveCustomFieldDefinition({
        label: fldLabel.trim(),
        entity_scope: fldScope,
        field_type: fldType,
        options: fldOptionsCsv
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        placeholder: fldPlaceholder.trim(),
      });
      if (res?.success) {
        toast.success(`Campo dinámico "${fldLabel}" propagado a Inventario, Kiosco, CAPA y BI`);
        setFldLabel('');
        setFldOptionsCsv('');
        setFldPlaceholder('');
        await loadAll();
        await onCatalogChanged?.();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: 'teams', label: `Equipos Multidisciplinarios (${teams.length})` },
            { id: 'instruments', label: `Instrumentos Calibrados NIST (${instruments.length})` },
            { id: 'custom_fields', label: `Campos Dinámicos (${fields.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
              section === tab.id
                ? 'bg-[#0f4c81] text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {section === 'teams' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Card className="lg:col-span-5 p-4 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900">Alta de Equipo Multidisciplinario</h3>
            <p className="text-xs text-slate-600">
              Vincula responsables de Calidad, Mantenimiento, Ingeniería o Producción a cuadrantes y enrutamiento CAPA.
            </p>
            <form onSubmit={handleSaveTeam} className="space-y-2.5">
              <EnterpriseSelect
                value={teamDisciplina}
                onChange={(v) => setTeamDisciplina(v as MultidisciplinaryDiscipline)}
                options={DISCIPLINE_OPTIONS}
                placeholder="Disciplina"
              />
              <input
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="Nombre del equipo (ej. Mantenimiento SMT Cuadrante A)"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={teamLeaderName}
                  onChange={(e) => setTeamLeaderName(e.target.value)}
                  placeholder="Líder responsable"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
                <input
                  value={teamLeaderEmail}
                  onChange={(e) => setTeamLeaderEmail(e.target.value)}
                  placeholder="correo@empresa.com"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <EnterpriseSelect
                  value={teamPlantId}
                  onChange={setTeamPlantId}
                  options={[
                    { value: '', label: 'Todas las plantas' },
                    ...plants.map((p) => ({ value: p.id_planta, label: p.nombre_planta })),
                  ]}
                  placeholder="Planta"
                />
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={teamSlaHours}
                  onChange={(e) => setTeamSlaHours(e.target.value)}
                  placeholder="SLA (horas)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
              </div>
              <EnterpriseSelect
                value={teamNodeId}
                onChange={setTeamNodeId}
                options={[
                  { value: '', label: 'Todos los cuadrantes / nodos' },
                  ...resolveUniqueScopedOrgNodes(orgNodes, teamPlantId).map((n) => ({
                    value: n.node_id,
                    label: `${n.path_materialized} · ${n.nombre}`,
                  })),
                ]}
                placeholder="Cuadrante / Nodo asignado"
              />
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2 rounded-lg bg-[#0f4c81] hover:bg-[#0078d4] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Guardando...' : 'Guardar Equipo Multidisciplinario'}
              </button>
            </form>
          </Card>

          <Card className="lg:col-span-7 p-4 space-y-2.5">
            <h3 className="text-sm font-extrabold text-slate-900">Equipos Activos por Disciplina</h3>
            <div className="divide-y divide-slate-100">
              {teams.map((t) => (
                <div key={t.team_id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 font-bold text-[10px]">
                        {t.disciplina}
                      </span>
                      <span className="font-bold text-slate-900">{t.nombre}</span>
                    </div>
                    <p className="text-slate-600 mt-0.5">
                      Líder: {t.lider_nombre || 'N/A'} ({t.lider_email || 'sin correo'}) · SLA objetivo: {t.sla_horas_objetivo}h
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await repositories.admin.deleteMultidisciplinaryTeam?.(t.team_id);
                      await loadAll();
                      await onCatalogChanged?.();
                    }}
                    className="p-1.5 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <BrandIcon name="trash" size={14} />
                  </button>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {section === 'instruments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Card className="lg:col-span-5 p-4 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900">Registrar Instrumento Calibrado NIST</h3>
            <p className="text-xs text-slate-600">
              Si un instrumento expira, el Kiosco y el cierre CAPA bloquean automáticamente su uso bajo ANSI/ESD S20.20.
            </p>
            <form onSubmit={handleSaveInstrument} className="space-y-2.5">
              <EnterpriseSelect
                value={instType}
                onChange={(v) => setInstType(v as CalibratedInstrumentType)}
                options={INSTRUMENT_TYPE_OPTIONS}
                placeholder="Tipo de instrumento"
              />
              <input
                value={instModel}
                onChange={(e) => setInstModel(e.target.value)}
                placeholder="Marca y modelo (ej. Prostat PRS-801B)"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={instSerial}
                  onChange={(e) => setInstSerial(e.target.value)}
                  placeholder="Número de serie"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
                <input
                  value={instNist}
                  onChange={(e) => setInstNist(e.target.value)}
                  placeholder="Certificado NIST"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
              </div>
              <input
                value={instLab}
                onChange={(e) => setInstLab(e.target.value)}
                placeholder="Laboratorio ISO/IEC 17025"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Fecha Calibración</label>
                  <input
                    type="date"
                    value={instCalDate}
                    onChange={(e) => setInstCalDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Vigencia Hasta</label>
                  <input
                    type="date"
                    value={instExpDate}
                    onChange={(e) => setInstExpDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
              </div>
              <EnterpriseSelect
                value={instPlantId}
                onChange={setInstPlantId}
                options={plants.map((p) => ({ value: p.id_planta, label: p.nombre_planta }))}
                placeholder="Planta propietaria"
              />
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2 rounded-lg bg-[#0f4c81] hover:bg-[#0078d4] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Guardando...' : 'Registrar Instrumento Calibrado'}
              </button>
            </form>
          </Card>

          <Card className="lg:col-span-7 p-4 space-y-2.5">
            <h3 className="text-sm font-extrabold text-slate-900">Instrumentos de Medición por Planta</h3>
            <div className="divide-y divide-slate-100">
              {instruments.map((inst) => (
                <div key={inst.id_instrumento} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[#0f4c81]">{inst.id_instrumento}</span>
                      <span className="font-bold text-slate-900">{inst.marca_modelo}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          inst.estado === 'VIGENTE'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : inst.estado === 'POR_VENCER'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {inst.estado}
                      </span>
                    </div>
                    <p className="text-slate-600 font-mono text-[11px]">
                      Serie: {inst.numero_serie} · NIST: {inst.certificado_nist} · Vence: {inst.fecha_vencimiento}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await repositories.admin.deleteCalibratedInstrument?.(inst.id_instrumento);
                      await loadAll();
                      await onCatalogChanged?.();
                    }}
                    className="p-1.5 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <BrandIcon name="trash" size={14} />
                  </button>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {section === 'custom_fields' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Card className="lg:col-span-5 p-4 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900">Definir Campo Personalizado</h3>
            <p className="text-xs text-slate-600">
              Agrega atributos propios (ej. Cuadrante, Centro de Costos, Cliente OEM) que propagan automáticamente a Inventario, Kiosco, CAPA y BI.
            </p>
            <form onSubmit={handleSaveCustomField} className="space-y-2.5">
              <input
                value={fldLabel}
                onChange={(e) => setFldLabel(e.target.value)}
                placeholder="Etiqueta visible (ej. Cuadrante Operativo)"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <EnterpriseSelect
                  value={fldScope}
                  onChange={(v) => setFldScope(v as CustomFieldScope)}
                  options={FIELD_SCOPE_OPTIONS}
                />
                <EnterpriseSelect
                  value={fldType}
                  onChange={(v) => setFldType(v as CustomFieldType)}
                  options={FIELD_TYPE_OPTIONS}
                />
              </div>
              {fldType === 'SELECT' && (
                <input
                  value={fldOptionsCsv}
                  onChange={(e) => setFldOptionsCsv(e.target.value)}
                  placeholder="Opciones separadas por coma (ej. Norte, Sur, Este)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
              )}
              <input
                value={fldPlaceholder}
                onChange={(e) => setFldPlaceholder(e.target.value)}
                placeholder="Ejemplo / Placeholder"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2 rounded-lg bg-[#0f4c81] hover:bg-[#0078d4] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Guardando...' : 'Crear Campo Personalizado'}
              </button>
            </form>
          </Card>

          <Card className="lg:col-span-7 p-4 space-y-2.5">
            <h3 className="text-sm font-extrabold text-slate-900">Campos Personalizados de tu Empresa</h3>
            <div className="divide-y divide-slate-100">
              {fields.map((f) => (
                <div key={f.field_id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold text-slate-900">{f.label}</span>
                    <span className="ml-2 font-mono text-[11px] text-slate-500">{f.field_key}</span>
                    <p className="text-slate-600 text-[11px]">
                      Tipo: {f.field_type} · Alcance: {f.entity_scope}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await repositories.admin.deleteCustomFieldDefinition?.(f.field_id);
                      await loadAll();
                      await onCatalogChanged?.();
                    }}
                    className="p-1.5 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <BrandIcon name="trash" size={14} />
                  </button>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};
