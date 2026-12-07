import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type { TenantTopologySchemaDto, TopologyLevelSpecDto } from '../../core/types/domain';
import { Card } from '../../shared/ui/EnterpriseDesignSystem';
import {
  TOPOLOGY_PRESET_LEVELS,
  validateTopologySchema,
} from '../../../../src/domain/services/EnterpriseIamOrgService';

const LEVEL_COLORS = ['#0f172a', '#1e40af', '#0f766e', '#0284c7', '#7c3aed', '#b45309', '#be123c', '#334155'];

export const PolymorphicTopologyPanel: React.FC<{
  onSchemaSaved?: (schema: TenantTopologySchemaDto) => Promise<void> | void;
}> = ({ onSchemaSaved }) => {
  const { repositories } = useEnterpriseContext();
  const [schemaName, setSchemaName] = useState('Estructura Industrial Estándar');
  const [presetCode, setPresetCode] = useState<TenantTopologySchemaDto['preset_code']>('INDUSTRIAL_5');
  const [levels, setLevels] = useState<TopologyLevelSpecDto[]>(TOPOLOGY_PRESET_LEVELS.INDUSTRIAL_5);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadSchema = async () => {
    setLoading(true);
    try {
      const res = await repositories.iamOrg.getOverview();
      if (res?.success && res.topology_schema) {
        setSchemaName(res.topology_schema.schema_name);
        setPresetCode(res.topology_schema.preset_code);
        setLevels(res.topology_schema.levels);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSchema();
  }, [repositories]);

  const applyPreset = (code: 'COMPACT_3' | 'INDUSTRIAL_5' | 'CORPORATE_7') => {
    setPresetCode(code);
    setLevels(TOPOLOGY_PRESET_LEVELS[code].map((l) => ({ ...l })));
    setSchemaName(
      code === 'COMPACT_3'
        ? 'Estructura Compacta (3 Niveles)'
        : code === 'CORPORATE_7'
          ? 'Estructura Corporativa Multi-Planta (7 Niveles)'
          : 'Estructura Industrial Estándar (5 Niveles)'
    );
  };

  const addLevel = () => {
    if (levels.length >= 10) return;
    const nextDepth = levels.length + 1;
    setPresetCode('CUSTOM');
    setLevels((prev) => [
      ...prev,
      {
        depth: nextDepth,
        code: `NIVEL_${nextDepth}`,
        label: `Nivel ${nextDepth}`,
        plural_label: `Niveles ${nextDepth}`,
        anchor_assets: true,
        anchor_audits: true,
        show_in_nup_labels: true,
        show_in_kiosk: true,
        show_in_bi: true,
        color_hex: LEVEL_COLORS[(nextDepth - 1) % LEVEL_COLORS.length],
      },
    ]);
  };

  const removeLevel = (idx: number) => {
    if (levels.length <= 2) {
      toast.warning('Debes mantener al menos 2 niveles en la estructura de tu empresa.');
      return;
    }
    setPresetCode('CUSTOM');
    setLevels((prev) =>
      prev.filter((_, i) => i !== idx).map((lvl, i) => ({ ...lvl, depth: i + 1 }))
    );
  };

  const updateLevel = (idx: number, patch: Partial<TopologyLevelSpecDto>) => {
    setPresetCode('CUSTOM');
    setLevels((prev) => prev.map((lvl, i) => (i === idx ? { ...lvl, ...patch } : lvl)));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateTopologySchema(levels);
    if (!check.valid) {
      toast.error(check.error || 'Revisa los niveles configurados');
      return;
    }
    setSaving(true);
    try {
      const res = await repositories.iamOrg.saveTopologySchema({
        schema_name: schemaName.trim() || `Estructura de ${levels.length} Niveles`,
        preset_code: presetCode,
        levels,
      });
      if (res?.success && res.topology_schema) {
        toast.success(`Niveles de tu empresa actualizados (${levels.length} niveles) y reflejados en todo el sistema`);
        await onSchemaSaved?.(res.topology_schema);
      } else {
        toast.error(res?.error || 'No se pudieron guardar los niveles');
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <Card className="p-4 text-xs text-slate-500">Cargando niveles de tu empresa...</Card>;
  }

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            1. Niveles de Estructura Organizacional (2 a 10 Niveles)
          </h3>
          <p className="text-xs text-slate-500">
            Define la arquitectura jerárquica de tus instalaciones. Los niveles configurados gobiernan el árbol de ubicaciones, etiquetas, inspecciones y reportes ejecutivos.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 text-[11px]">
          <button
            type="button"
            onClick={() => applyPreset('COMPACT_3')}
            className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
              presetCode === 'COMPACT_3' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            3 Niveles (Bodega / PyME)
          </button>
          <button
            type="button"
            onClick={() => applyPreset('INDUSTRIAL_5')}
            className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
              presetCode === 'INDUSTRIAL_5' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            5 Niveles (Planta Industrial)
          </button>
          <button
            type="button"
            onClick={() => applyPreset('CORPORATE_7')}
            className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
              presetCode === 'CORPORATE_7' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            7 Niveles (Corporativo Multi-Planta)
          </button>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex-1 min-w-[220px]">
            <label className="block font-bold text-slate-700 mb-1">Nombre de esta Estructura</label>
            <input
              type="text"
              value={schemaName}
              onChange={(e) => setSchemaName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
            />
          </div>
          <div className="flex items-center gap-2 pt-4">
            <button
              type="button"
              onClick={addLevel}
              disabled={levels.length >= 10}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 font-bold text-slate-800 cursor-pointer disabled:opacity-40"
            >
              + Agregar Nivel ({levels.length}/10)
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Guardando...' : 'Guardar Niveles'}
            </button>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-700 overflow-x-auto">
          Jerarquía activa: <span className="text-slate-900">{levels.map((l) => l.label).join(' → ')}</span>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-[11px]">
            <thead className="bg-slate-50 text-slate-600 uppercase">
              <tr>
                <th className="px-3 py-2">Nivel</th>
                <th className="px-3 py-2">Nombre del Nivel</th>
                <th className="px-3 py-2">Clave Corta</th>
                <th className="px-3 py-2 text-center">Activos Asignables</th>
                <th className="px-3 py-2 text-center">Alcance de Auditoría</th>
                <th className="px-3 py-2 text-center">Etiquetas</th>
                <th className="px-3 py-2 text-center">Inspección</th>
                <th className="px-3 py-2 text-center">Reportes</th>
                <th className="px-3 py-2 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {levels.map((lvl, idx) => (
                <tr key={`lvl-${lvl.depth}`}>
                  <td className="px-3 py-2 font-mono font-bold text-slate-700">
                    <span
                      className="inline-block w-2.5 h-2.5 rounded-full mr-1.5"
                      style={{ backgroundColor: lvl.color_hex }}
                    />
                    Nivel {lvl.depth}
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      value={lvl.label}
                      onChange={(e) => updateLevel(idx, { label: e.target.value })}
                      className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      value={lvl.code}
                      onChange={(e) => updateLevel(idx, { code: e.target.value.toUpperCase() })}
                      className="w-28 rounded border border-slate-300 px-2 py-1 font-mono text-xs uppercase"
                    />
                  </td>
                  <td className="px-3 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={lvl.anchor_assets}
                      onChange={(e) => updateLevel(idx, { anchor_assets: e.target.checked })}
                    />
                  </td>
                  <td className="px-3 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={lvl.anchor_audits}
                      onChange={(e) => updateLevel(idx, { anchor_audits: e.target.checked })}
                    />
                  </td>
                  <td className="px-3 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={lvl.show_in_nup_labels}
                      onChange={(e) => updateLevel(idx, { show_in_nup_labels: e.target.checked })}
                    />
                  </td>
                  <td className="px-3 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={lvl.show_in_kiosk}
                      onChange={(e) => updateLevel(idx, { show_in_kiosk: e.target.checked })}
                    />
                  </td>
                  <td className="px-3 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={lvl.show_in_bi}
                      onChange={(e) => updateLevel(idx, { show_in_bi: e.target.checked })}
                    />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => removeLevel(idx)}
                      disabled={levels.length <= 2}
                      className="text-rose-600 hover:underline font-semibold cursor-pointer disabled:opacity-30"
                    >
                      Quitar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </form>
    </Card>
  );
};
