import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../../core/context/EnterpriseProviders';
import { Card } from '../../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../../shared/ui/EnterpriseSelect';
import {
  DEFAULT_BI_BUILDER_CONFIG,
  type BiBuilderConfig,
  type BiScheduleRule,
} from '../../dashboard/components/BiBuilderDrawer';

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
        if (saved) {
          setConfig({
            ...DEFAULT_BI_BUILDER_CONFIG,
            ...saved,
            widgets: { ...DEFAULT_BI_BUILDER_CONFIG.widgets, ...(saved.widgets || {}) },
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
        toast.success('Entregas programadas guardadas y sincronizadas');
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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
      {/* Izquierda: Programar Nueva Entrega */}
      <Card className="lg:col-span-5 p-4 space-y-4">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">
            Programar Entrega Automática de Reporte
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Envía reportes periódicos por correo (PDF, CSV o JSON) y dispara alertas si el cumplimiento cae debajo de la meta.
          </p>
        </div>

        <div className="space-y-2.5">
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
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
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
            className="w-full py-2 rounded-lg bg-[#0F4C81] hover:bg-[#0c3d68] text-white font-bold cursor-pointer disabled:opacity-50"
          >
            + Programar Entrega Automática
          </button>
        </div>
      </Card>

      {/* Derecha: Entregas Programadas Activas */}
      <Card className="lg:col-span-7 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Entregas Programadas Activas ({config.schedules.length})
            </h3>
            <p className="text-xs text-slate-500">
              Reglas vigentes de distribución automática hacia Calidad, Supervisión y Dirección.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          {config.schedules.length === 0 ? (
            <p className="text-slate-500 text-center py-8 border border-dashed border-slate-200 rounded-xl">
              Sin entregas programadas aún. Configura tu primera regla a la izquierda.
            </p>
          ) : (
            config.schedules.map((sch) => (
              <div
                key={sch.id}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 truncate">{sch.nombre}</div>
                  <div className="text-[11px] text-slate-500 font-mono truncate mt-0.5">
                    {sch.frecuencia} {sch.hora} · {sch.formato} → {sch.destinatarios} (alerta &lt;{sch.alerta_umbral_pct}%)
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
                  className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-[11px] font-bold cursor-pointer shrink-0 hover:bg-rose-100"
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
