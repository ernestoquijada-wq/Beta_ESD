import React, { useState } from 'react';
import { toast } from 'sonner';
import { DrawerDialog, Switch } from '../../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../../shared/ui/EnterpriseSelect';

export interface BiScheduleRule {
  id: string;
  nombre: string;
  frecuencia: 'DIARIO' | 'SEMANAL' | 'MENSUAL';
  hora: string;
  formato: 'CSV' | 'JSON' | 'PDF';
  destinatarios: string;
  alerta_umbral_pct: number;
  activo: boolean;
}

export interface BiSavedPreset {
  id: string;
  nombre: string;
  period: string;
  plant: string;
  granularity: 'DIA' | 'SEM' | 'MES';
  subTab: 'cumplimiento' | 'protocolos' | 'auditores';
}

export interface BiBuilderConfig {
  widgets: {
    pareto: boolean;
    heatmap: boolean;
    volume_trend: boolean;
    areas_ranking: boolean;
    log10_chart: boolean;
    drilldown_table: boolean;
  };
  targets: {
    compliance_goal_pct: number;
    optimal_cycle_min: number;
  };
  default_granularity: 'DIA' | 'SEM' | 'MES';
  presets: BiSavedPreset[];
  schedules: BiScheduleRule[];
}

export const DEFAULT_BI_BUILDER_CONFIG: BiBuilderConfig = {
  widgets: {
    pareto: true,
    heatmap: true,
    volume_trend: true,
    areas_ranking: true,
    log10_chart: true,
    drilldown_table: true,
  },
  targets: {
    compliance_goal_pct: 95,
    optimal_cycle_min: 3,
  },
  default_granularity: 'MES',
  presets: [
    {
      id: 'pre-semanal',
      nombre: 'Comité Semanal EPA (7D)',
      period: '7D',
      plant: 'TODAS',
      granularity: 'DIA',
      subTab: 'cumplimiento',
    },
    {
      id: 'pre-mensual',
      nombre: 'Revisión Mensual Calidad (30D)',
      period: '30D',
      plant: 'TODAS',
      granularity: 'SEM',
      subTab: 'protocolos',
    },
  ],
  schedules: [
    {
      id: 'sch-01',
      nombre: 'Reporte Ejecutivo ANSI/ESD S20.20',
      frecuencia: 'SEMANAL',
      hora: '08:00',
      formato: 'CSV',
      destinatarios: 'calidad@electrotech-ems.com',
      alerta_umbral_pct: 90,
      activo: true,
    },
  ],
};

export interface BiBuilderDrawerProps {
  open: boolean;
  config: BiBuilderConfig;
  currentFilterSummary: {
    period: string;
    plant: string;
    granularity: 'DIA' | 'SEM' | 'MES';
    subTab: 'cumplimiento' | 'protocolos' | 'auditores';
  };
  onClose: () => void;
  onChangeConfig: (next: BiBuilderConfig) => void;
  onApplyPreset: (preset: BiSavedPreset) => void;
  onPersistConfig?: (next: BiBuilderConfig) => Promise<void> | void;
}

export const BiBuilderDrawer: React.FC<BiBuilderDrawerProps> = ({
  open,
  config,
  currentFilterSummary,
  onClose,
  onChangeConfig,
  onApplyPreset,
  onPersistConfig,
}) => {
  const [tab, setTab] = useState<'widgets' | 'programar' | 'json'>('widgets');
  const [newPresetName, setNewPresetName] = useState('');
  const [newSchName, setNewSchName] = useState('');
  const [newSchFreq, setNewSchFreq] = useState<BiScheduleRule['frecuencia']>('SEMANAL');
  const [newSchHora, setNewSchHora] = useState('08:00');
  const [newSchDest, setNewSchDest] = useState('');
  const [newSchUmbral, setNewSchUmbral] = useState(90);
  const [jsonDraft, setJsonDraft] = useState('');
  const [saving, setSaving] = useState(false);

  const toggleWidget = (key: keyof BiBuilderConfig['widgets']) => {
    onChangeConfig({
      ...config,
      widgets: { ...config.widgets, [key]: !config.widgets[key] },
    });
  };

  const handleSavePreset = () => {
    if (!newPresetName.trim()) return;
    const preset: BiSavedPreset = {
      id: `pre-${Date.now().toString().slice(-4)}`,
      nombre: newPresetName.trim(),
      ...currentFilterSummary,
    };
    const next = { ...config, presets: [preset, ...config.presets] };
    onChangeConfig(next);
    setNewPresetName('');
    toast.success(`Vista BI "${preset.nombre}" guardada`);
  };

  const handleAddSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSchName.trim()) return;
    const rule: BiScheduleRule = {
      id: `sch-${Date.now().toString().slice(-4)}`,
      nombre: newSchName.trim(),
      frecuencia: newSchFreq,
      hora: newSchHora,
      formato: 'CSV',
      destinatarios: newSchDest.trim() || 'calidad@empresa.com',
      alerta_umbral_pct: newSchUmbral,
      activo: true,
    };
    const next = { ...config, schedules: [rule, ...config.schedules] };
    onChangeConfig(next);
    setNewSchName('');
    setNewSchDest('');
    toast.success(`Programación "${rule.nombre}" agregada`);
  };

  const handlePersistAll = async () => {
    setSaving(true);
    try {
      if (onPersistConfig) await onPersistConfig(config);
      toast.success('Configuración del Constructor BI guardada');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <DrawerDialog
      open={open}
      onClose={onClose}
      title="Constructor BI & Programador Analítico"
      subtitle="Personaliza gráficas, fija metas SLA, guarda vistas y programa reportes/alertas automáticas."
    >
      <div className="space-y-4">
        <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs font-bold">
          {([
            ['widgets', 'Widgets y Metas'],
            ['programar', 'Vistas y Programador'],
            ['json', 'Schema JSON'],
          ] as const).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                if (k === 'json') setJsonDraft(JSON.stringify(config, null, 2));
                setTab(k);
              }}
              className={`px-3 py-1.5 rounded-md cursor-pointer ${
                tab === k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {tab === 'widgets' && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 bg-white overflow-hidden">
              <div className="px-3.5 py-2.5 bg-slate-50 font-bold text-slate-700">
                Módulos Visuales Activos en Reportes y Análisis
              </div>
              {([
                ['pareto', 'Análisis de Pareto 80/20 (Estación / Planta / Turno / Ciclo)'],
                ['heatmap', 'Mapa de Calor de Incidencias (Zona × Fecha / Turno)'],
                ['volume_trend', 'Volumen de Auditorías, Fallas y % Desviación'],
                ['areas_ranking', 'Ranking Áreas EPA con Mayor Incidencia'],
                ['log10_chart', 'Tendencia Científica log10(Ω) vs Límites S20.20'],
                ['drilldown_table', 'Tabla Interactiva de Trazabilidad Drill-Down'],
              ] as const).map(([key, label]) => (
                <div key={key} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <span className="font-medium text-slate-800">{label}</span>
                  <Switch checked={config.widgets[key]} onChange={() => toggleWidget(key)} />
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
              <span className="font-bold text-slate-800 block">Metas Normativas y Umbrales SLA</span>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Meta Cumplimiento (%)</label>
                  <input
                    type="number"
                    min={50}
                    max={100}
                    value={config.targets.compliance_goal_pct}
                    onChange={(e) =>
                      onChangeConfig({
                        ...config,
                        targets: { ...config.targets, compliance_goal_pct: Number(e.target.value) },
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Ciclo Óptimo (min)</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={config.targets.optimal_cycle_min}
                    onChange={(e) =>
                      onChangeConfig({
                        ...config,
                        targets: { ...config.targets, optimal_cycle_min: Number(e.target.value) },
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono font-bold"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'programar' && (
          <div className="space-y-4 text-xs">
            {/* Guardar Vista Actual como Preset */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
              <span className="font-bold text-slate-800 block">Vistas Rápidas Guardadas (Presets BI)</span>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                  placeholder="Ej. Auditoría Mensual SMT..."
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={handleSavePreset}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
                >
                  Guardar Vista Actual
                </button>
              </div>
              <div className="space-y-1.5">
                {config.presets.map((pr) => (
                  <div
                    key={pr.id}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-bold text-slate-900 block">{pr.nombre}</span>
                      <span className="text-[10px] font-mono text-slate-500">
                        Período: {pr.period} · Planta: {pr.plant} · Granularidad: {pr.granularity}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onApplyPreset(pr);
                          toast.info(`Preset "${pr.nombre}" aplicado`);
                        }}
                        className="px-2.5 py-1 rounded bg-sky-50 text-sky-800 font-bold hover:bg-sky-100 cursor-pointer"
                      >
                        Aplicar
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeConfig({
                            ...config,
                            presets: config.presets.filter((x) => x.id !== pr.id),
                          })
                        }
                        className="text-rose-600 font-bold px-1 cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Programador de Reportes y Alertas */}
            <form onSubmit={handleAddSchedule} className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5">
              <span className="font-bold text-slate-800 block">Programar Envío Automático / Regla de Alerta</span>
              <input
                type="text"
                required
                value={newSchName}
                onChange={(e) => setNewSchName(e.target.value)}
                placeholder="Ej. Alerta Semanal de Desviación S20.20"
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
              <div className="grid grid-cols-3 gap-2">
                <EnterpriseSelect
                  searchable={false}
                  value={newSchFreq}
                  onChange={(v) => setNewSchFreq(v as BiScheduleRule['frecuencia'])}
                  options={[
                    { value: 'DIARIO', label: 'Diario' },
                    { value: 'SEMANAL', label: 'Semanal' },
                    { value: 'MENSUAL', label: 'Mensual' },
                  ]}
                />
                <input
                  type="time"
                  value={newSchHora}
                  onChange={(e) => setNewSchHora(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2 py-1.5 font-mono"
                />
                <input
                  type="number"
                  min={50}
                  max={100}
                  value={newSchUmbral}
                  onChange={(e) => setNewSchUmbral(Number(e.target.value))}
                  title="Disparar alerta si cumplimiento cae debajo de este %"
                  className="rounded-lg border border-slate-300 px-2 py-1.5 font-mono"
                  placeholder="< 90%"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newSchDest}
                  onChange={(e) => setNewSchDest(e.target.value)}
                  placeholder="Destinatarios: calidad@planta.com"
                  className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
                <button type="submit" className="px-3 py-1.5 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer">
                  + Programar
                </button>
              </div>
            </form>

            <div className="space-y-1.5">
              {config.schedules.map((sch) => (
                <div key={sch.id} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-slate-900 block">{sch.nombre}</span>
                    <span className="text-[10px] font-mono text-slate-500">
                      {sch.frecuencia} @ {sch.hora} · Alerta &lt; {sch.alerta_umbral_pct}% · {sch.destinatarios}
                    </span>
                  </div>
                  <Switch
                    size="sm"
                    checked={sch.activo}
                    onChange={(nextVal) =>
                      onChangeConfig({
                        ...config,
                        schedules: config.schedules.map((s) => (s.id === sch.id ? { ...s, activo: nextVal } : s)),
                      })
                    }
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'json' && (
          <div className="space-y-2.5 text-xs">
            <p className="text-slate-500">
              Edita o clona el esquema declarativo de Reportes y Análisis entre plantas o tenants.
            </p>
            <textarea
              rows={12}
              value={jsonDraft}
              onChange={(e) => setJsonDraft(e.target.value)}
              className="w-full rounded-xl bg-slate-950 text-emerald-300 font-mono text-[11px] p-3 border border-slate-800"
            />
            <button
              type="button"
              onClick={() => {
                try {
                  const parsed = JSON.parse(jsonDraft) as BiBuilderConfig;
                  onChangeConfig(parsed);
                  toast.success('Esquema JSON BI aplicado');
                } catch (err) {
                  toast.error('JSON inválido', { description: err instanceof Error ? err.message : String(err) });
                }
              }}
              className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
            >
              Aplicar Schema JSON
            </button>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Cerrar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handlePersistAll}
            className="px-4 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Guardando...' : 'Guardar Configuración BI'}
          </button>
        </div>
      </div>
    </DrawerDialog>
  );
};
