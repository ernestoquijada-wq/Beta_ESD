import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../../core/context/EnterpriseProviders';
import { Card, Switch } from '../../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../../shared/ui/EnterpriseSelect';
import {
  DEFAULT_BI_BUILDER_CONFIG,
  type BiBuilderConfig,
  type BiScheduleRule,
} from '../../dashboard/components/BiBuilderDrawer';

const WIDGET_CONTROLS: Array<{
  key: keyof BiBuilderConfig['widgets'];
  label: string;
  desc: string;
}> = [
  { key: 'pareto', label: 'Análisis Pareto 80/20', desc: 'Cortes por estación, planta, turno y tiempo de ciclo' },
  { key: 'heatmap', label: 'Mapa de Calor de Incidencias', desc: 'Matriz interactiva Zona × Fecha y Zona × Turno' },
  { key: 'volume_trend', label: 'Volumen de Auditorías y Fallas', desc: 'Gráfica combinada SVG con curva % Desviación' },
  { key: 'areas_ranking', label: 'Ranking Áreas EPA Críticas', desc: 'Áreas con mayor tasa de desviación S20.20' },
  { key: 'log10_chart', label: 'Dispersión Científica log10(Ω)', desc: 'Tendencia de impedancia vs umbrales 10⁶–10⁹ Ω' },
  { key: 'drilldown_table', label: 'Tabla de Drill-Down y Auditores', desc: 'Detalle filtrable por auditor, turno y dictamen' },
];

export const DataHubBiReportBuilderPanel: React.FC = () => {
  const { repositories, revalidateWorkspace } = useEnterpriseContext();
  const [config, setConfig] = useState<BiBuilderConfig>(DEFAULT_BI_BUILDER_CONFIG);
  const [saving, setSaving] = useState(false);

  const [schedName, setSchedName] = useState('Reporte Ejecutivo Semanal S20.20');
  const [schedFreq, setSchedFreq] = useState<'DIARIO' | 'SEMANAL' | 'MENSUAL'>('SEMANAL');
  const [schedHour, setSchedHour] = useState('08:00');
  const [schedFormat, setSchedFormat] = useState<'CSV' | 'JSON' | 'PDF'>('PDF');
  const [schedTarget, setSchedTarget] = useState('calidad@empresa.com');
  const [schedThreshold, setSchedThreshold] = useState<number>(92);

  useEffect(() => {
    repositories.admin
      .getBranding()
      .then((res) => {
        const saved = res?.theme?.ui?.bi_builder_config as BiBuilderConfig | undefined;
        if (saved && saved.widgets) {
          setConfig({
            ...DEFAULT_BI_BUILDER_CONFIG,
            ...saved,
            widgets: { ...DEFAULT_BI_BUILDER_CONFIG.widgets, ...saved.widgets },
            targets: { ...DEFAULT_BI_BUILDER_CONFIG.targets, ...(saved.targets || {}) },
          });
        }
      })
      .catch(() => {});
  }, [repositories]);

  const handlePersist = async (nextConfig: BiBuilderConfig = config) => {
    setSaving(true);
    try {
      const res = await repositories.admin.saveBranding({
        ui: { bi_builder_config: nextConfig },
      });
      if (res?.success) {
        toast.success('Configuración de BI & Reportes publicada al Tenant Plane');
        await revalidateWorkspace({ forceRefresh: true });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAddSchedule = async () => {
    if (!schedName.trim()) return;
    const newRule: BiScheduleRule = {
      id: `sch_${Date.now().toString().slice(-5)}`,
      nombre: schedName.trim(),
      frecuencia: schedFreq,
      hora: schedHour || '08:00',
      formato: schedFormat,
      destinatarios: schedTarget.trim() || 'calidad@empresa.com',
      alerta_umbral_pct: schedThreshold,
      activo: true,
    };
    const next: BiBuilderConfig = {
      ...config,
      schedules: [...config.schedules, newRule],
    };
    setConfig(next);
    await handlePersist(next);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Izquierda: Gráficas y Widgets Visibles en Tableros Operativos */}
      <Card className="lg:col-span-7 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Visibilidad de Gráficas y Widgets en Tableros BI (Tenant Plane)
            </h3>
            <p className="text-xs text-slate-500">
              Activa o desactiva módulos analíticos y dashboards visibles para supervisores y directivos en Reportes y Análisis.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => handlePersist()}
            className="px-3.5 py-2 rounded-lg bg-[var(--token-brand-primary)] hover:opacity-95 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Guardando...' : 'Publicar en Dashboard BI'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {WIDGET_CONTROLS.map((w) => {
            const checked = Boolean(config.widgets[w.key]);
            return (
              <div
                key={w.key}
                className={`rounded-xl border p-3 flex items-start justify-between gap-3 transition ${
                  checked ? 'border-blue-200 bg-blue-50/40' : 'border-slate-200 bg-slate-50/60 opacity-80'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900">{w.label}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">{w.desc}</div>
                </div>
                <Switch
                  checked={checked}
                  onChange={(next) =>
                    setConfig({
                      ...config,
                      widgets: { ...config.widgets, [w.key]: next },
                    })
                  }
                />
              </div>
            );
          })}
        </div>

        {/* Metas SLA Normativas y Granularidad Default */}
        <div className="pt-3 border-t border-slate-200">
          <h4 className="text-xs font-extrabold text-slate-800 mb-2.5">
            Metas SLA y Granularidad Predeterminada en Gráficas
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="block">
              <span className="font-bold text-slate-600 block mb-1">Meta Cumplimiento S20.20 (%)</span>
              <input
                type="number"
                min={50}
                max={100}
                value={config.targets.compliance_goal_pct}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    targets: { ...config.targets, compliance_goal_pct: Number(e.target.value) },
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono font-bold"
              />
            </label>
            <label className="block">
              <span className="font-bold text-slate-600 block mb-1">Ciclo Óptimo Kiosco (min)</span>
              <input
                type="number"
                min={1}
                max={60}
                value={config.targets.optimal_cycle_min}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    targets: { ...config.targets, optimal_cycle_min: Number(e.target.value) },
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono font-bold"
              />
            </label>
            <div className="block">
              <span className="font-bold text-slate-600 block mb-1">Granularidad Gráfica</span>
              <EnterpriseSelect
                size="xs"
                searchable={false}
                value={config.default_granularity}
                onChange={(v) =>
                  setConfig({
                    ...config,
                    default_granularity: v as 'DIA' | 'SEM' | 'MES',
                  })
                }
                options={[
                  { value: 'DIA', label: 'Diaria (DÍA)' },
                  { value: 'SEM', label: 'Semanal (SEM)' },
                  { value: 'MES', label: 'Mensual (MES)' },
                ]}
              />
            </div>
          </div>
        </div>
      </Card>

      {/* Derecha: Plantillas de Reporteo Dinámico y Reglas Programadas */}
      <Card className="lg:col-span-5 p-4 space-y-4 text-xs">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">
            Reporteo Dinámico y Entregas Programadas
          </h3>
          <p className="text-xs text-slate-500">
            Programa envíos periódicos de reportes CSV, JSON o PDF y alertas ante caída de cumplimiento.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Nombre del Reporte</label>
            <input
              type="text"
              value={schedName}
              onChange={(e) => setSchedName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Frecuencia</label>
              <EnterpriseSelect
                size="xs"
                searchable={false}
                value={schedFreq}
                onChange={(v) => setSchedFreq(v as typeof schedFreq)}
                options={[
                  { value: 'DIARIO', label: 'Diario' },
                  { value: 'SEMANAL', label: 'Semanal' },
                  { value: 'MENSUAL', label: 'Mensual' },
                ]}
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Hora</label>
              <input
                type="time"
                value={schedHour}
                onChange={(e) => setSchedHour(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Formato</label>
              <EnterpriseSelect
                size="xs"
                searchable={false}
                value={schedFormat}
                onChange={(v) => setSchedFormat(v as typeof schedFormat)}
                options={[
                  { value: 'PDF', label: 'PDF' },
                  { value: 'CSV', label: 'CSV' },
                  { value: 'JSON', label: 'JSON' },
                ]}
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Destinatarios</label>
              <input
                type="text"
                value={schedTarget}
                onChange={(e) => setSchedTarget(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Alerta &lt; (%)</label>
              <input
                type="number"
                min={50}
                max={100}
                value={schedThreshold}
                onChange={(e) => setSchedThreshold(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-center"
              />
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleAddSchedule}
            className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer disabled:opacity-50"
          >
            + Programar Reporte Dinámico
          </button>
        </div>

        <div className="space-y-2">
          <div className="font-bold text-slate-700">
            Reglas Activas ({config.schedules.length})
          </div>
          {config.schedules.length === 0 ? (
            <p className="text-slate-500 text-center py-4">Sin reglas programadas aún.</p>
          ) : (
            config.schedules.map((sch) => (
              <div
                key={sch.id}
                className="rounded-lg border border-slate-200 bg-white p-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 truncate">{sch.nombre}</div>
                  <div className="text-[11px] text-slate-500 font-mono truncate">
                    {sch.frecuencia} {sch.hora} · {sch.formato} → {sch.destinatarios} (&lt;{sch.alerta_umbral_pct}%)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const next = {
                      ...config,
                      schedules: config.schedules.filter((s) => s.id !== sch.id),
                    };
                    setConfig(next);
                    await handlePersist(next);
                  }}
                  className="px-2 py-1 rounded border border-rose-200 bg-rose-50 text-rose-700 text-[10px] font-bold cursor-pointer shrink-0"
                >
                  Quitar
                </button>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
};
