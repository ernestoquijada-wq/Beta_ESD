import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  AssetIdSequenceMode,
  AssetSequenceScopeConfigDto,
  OrgHierarchyNodeDto,
  OrgHierarchyTreeNode,
  StandardPackCode,
  TopologyLevelSpecDto,
  WorkspacePlantCatalogItem,
} from '../../core/types/domain';
import { Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import {
  STANDARD_PACK_CATALOG,
  buildOrgHierarchyTree,
} from '../../../../src/domain/services/OrgBiOrchestrationService';
import { TOPOLOGY_PRESET_LEVELS } from '../../../../src/domain/services/EnterpriseIamOrgService';

const NODE_COLOR_PRESETS = ['#1e40af', '#0f766e', '#0284c7', '#7c3aed', '#b45309', '#be123c'];

export const OrgHierarchySequencesPanel: React.FC<{
  plants: WorkspacePlantCatalogItem[];
  topologyLevels?: TopologyLevelSpecDto[];
  schemaSyncKey?: number;
  section?: 'all' | 'tree' | 'sequences';
  onHierarchyChanged?: () => Promise<void> | void;
}> = ({ plants, topologyLevels, schemaSyncKey = 0, section = 'all', onHierarchyChanged }) => {
  const { repositories } = useEnterpriseContext();
  const [loadedLevels, setLoadedLevels] = useState<TopologyLevelSpecDto[]>(TOPOLOGY_PRESET_LEVELS.INDUSTRIAL_5);
  const [nodes, setNodes] = useState<OrgHierarchyNodeDto[]>([]);
  const [sequences, setSequences] = useState<AssetSequenceScopeConfigDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Form: Nueva Ubicación en el Árbol
  const [editingNodeId, setEditingNodeId] = useState('');
  const [parentNodeId, setParentNodeId] = useState('');
  const [idPlantaRef, setIdPlantaRef] = useState(plants[0]?.id_planta || '');
  const [nodeName, setNodeName] = useState('');
  const [nodeCode, setNodeCode] = useState('');
  const [nodeColor, setNodeColor] = useState('#1e40af');
  const [nodePack, setNodePack] = useState<StandardPackCode>('ANSI_ESD_S2020');

  // Form: Folios Automáticos por Planta / Ubicación
  const [scopeKey, setScopeKey] = useState(plants[0]?.id_planta || '');
  const [seqMode, setSeqMode] = useState<AssetIdSequenceMode>('SEQUENTIAL');
  const [seqPrefix, setSeqPrefix] = useState('GDL-ESD-');
  const [seqPadding, setSeqPadding] = useState('4');
  const [seqRandomLen, setSeqRandomLen] = useState('4');
  const [seqPack, setSeqPack] = useState<StandardPackCode>('ANSI_ESD_S2020');
  const [previewMap, setPreviewMap] = useState<Record<string, string>>({});

  const activeLevels = topologyLevels && topologyLevels.length >= 2 ? topologyLevels : loadedLevels;
  const maxDepth = activeLevels.length;

  const getLevelSpec = (depth: number): TopologyLevelSpecDto | undefined =>
    activeLevels.find((l) => l.depth === depth);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [hierRes, iamRes] = await Promise.all([
        repositories.admin.getOrgHierarchyAndSequences?.().catch(() => null),
        repositories.iamOrg.getOverview().catch(() => null),
      ]);
      if (hierRes?.success) {
        setNodes(hierRes.nodes || []);
        setSequences(hierRes.sequences || []);
      }
      if (iamRes?.success && iamRes.topology_schema?.levels?.length) {
        setLoadedLevels(iamRes.topology_schema.levels);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [repositories, schemaSyncKey]);

  const tree = useMemo(() => buildOrgHierarchyTree(nodes), [nodes]);
  const selectedParent = nodes.find((n) => n.node_id === parentNodeId) || null;
  const targetDepth = selectedParent ? Math.min(maxDepth, selectedParent.level_depth + 1) : 1;
  const targetLevelSpec = getLevelSpec(targetDepth);

  const handleSaveNode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nodeName.trim() || !nodeCode.trim() || !repositories.admin.saveOrgHierarchyNode) return;
    setSaving(true);
    try {
      const res = await repositories.admin.saveOrgHierarchyNode({
        node_id: editingNodeId || undefined,
        parent_node_id: parentNodeId || null,
        id_planta_ref: selectedParent?.id_planta_ref || idPlantaRef || plants[0]?.id_planta || null,
        level_depth: targetDepth,
        level_type_label: targetLevelSpec?.label || `Nivel ${targetDepth}`,
        nombre: nodeName.trim(),
        codigo_unico: nodeCode.trim().toUpperCase(),
        color_etiqueta: nodeColor,
        standard_pack_code: nodePack,
      });
      if (res?.success) {
        toast.success(`Ubicación ${res.node?.nombre || nodeName} guardada en ${targetLevelSpec?.label || `Nivel ${targetDepth}`}`);
        setEditingNodeId('');
        setNodeName('');
        setNodeCode('');
        await loadAll();
        await onHierarchyChanged?.();
      } else {
        toast.error(res?.error || 'No se pudo guardar la ubicación.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteNode = async (nodeId: string) => {
    if (!repositories.admin.deleteOrgHierarchyNode) return;
    if (!window.confirm('¿Eliminar esta ubicación del árbol?')) return;
    const res = await repositories.admin.deleteOrgHierarchyNode(nodeId);
    if (res?.success) {
      toast.success('Ubicación eliminada');
      await loadAll();
      await onHierarchyChanged?.();
    } else {
      toast.error(res?.error || 'No se pudo eliminar la ubicación.');
    }
  };

  const handleSaveSequence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scopeKey || !seqPrefix.trim() || !repositories.admin.saveAssetSequenceScope) return;
    const matchedNode = nodes.find((n) => n.node_id === scopeKey);
    const matchedPlant = plants.find((p) => p.id_planta === scopeKey);
    setSaving(true);
    try {
      const res = await repositories.admin.saveAssetSequenceScope({
        scope_key: scopeKey,
        scope_label: matchedNode?.nombre || matchedPlant?.nombre_planta || scopeKey,
        id_planta: matchedPlant?.id_planta || matchedNode?.id_planta_ref || null,
        org_node_id: matchedNode?.node_id || null,
        id_mode: seqMode,
        prefix: seqPrefix.trim().toUpperCase(),
        padding_digits: Number(seqPadding || 4),
        random_length: Number(seqRandomLen || 4),
        standard_pack_code: seqPack,
      });
      if (res?.success) {
        toast.success(`Numeración automática ${res.sequence?.prefix} guardada`);
        await loadAll();
      } else {
        toast.error(res?.error || 'Error al guardar la regla de numeración.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handlePreviewSequence = async (key: string) => {
    const res = await repositories.admin.previewNextScopedAssetId?.(key);
    if (res?.success && res.next_id) {
      setPreviewMap((prev) => ({ ...prev, [key]: res.next_id! }));
      toast.info(`Siguiente folio disponible: ${res.next_id}`);
    }
  };

  const renderTreeNodes = (items: OrgHierarchyTreeNode[], indent = 0): React.ReactNode => {
    return items.map((item) => {
      const spec = getLevelSpec(item.level_depth);
      const levelLabel = spec?.label || item.level_type_label || `Nivel ${item.level_depth}`;
      return (
        <div key={item.node_id} className="space-y-1">
          <div
            style={{ marginLeft: `${indent * 18}px` }}
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: spec?.color_hex || item.color_etiqueta || '#1e40af' }}
              />
              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                Nivel {item.level_depth} · {levelLabel}
              </span>
              <span className="font-bold text-slate-900 truncate">{item.nombre}</span>
              <span className="font-mono text-[11px] text-slate-500 truncate">{item.path_materialized}</span>
              {spec?.anchor_assets && (
                <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 text-[10px] font-semibold">
                  Equipos
                </span>
              )}
              {spec?.anchor_audits && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                  Auditorías
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setEditingNodeId(item.node_id);
                  setParentNodeId(item.parent_node_id || '');
                  setIdPlantaRef(item.id_planta_ref || plants[0]?.id_planta || '');
                  setNodeName(item.nombre);
                  setNodeCode(item.codigo_unico);
                  setNodeColor(item.color_etiqueta || '#1e40af');
                  setNodePack(item.standard_pack_code);
                }}
                className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold cursor-pointer"
              >
                Editar
              </button>
              <button
                type="button"
                onClick={() => handleDeleteNode(item.node_id)}
                className="px-2 py-1 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-semibold cursor-pointer"
              >
                Eliminar
              </button>
            </div>
          </div>
          {item.children.length > 0 && renderTreeNodes(item.children, indent + 1)}
        </div>
      );
    });
  };

  const scopeOptions = [
    ...plants.map((p) => ({
      value: p.id_planta,
      label: `Planta: ${p.nombre_planta}`,
      badge: 'PLANTA',
      meta: p.id_planta,
    })),
    ...nodes.map((n) => ({
      value: n.node_id,
      label: `${getLevelSpec(n.level_depth)?.label || `Nivel ${n.level_depth}`}: ${n.nombre}`,
      badge: n.codigo_unico,
      meta: n.path_materialized,
    })),
  ];

  const showTree = section === 'all' || section === 'tree';
  const showSequences = section === 'all' || section === 'sequences';

  return (
    <div className="space-y-4">
      {/* 2. Árbol de Ubicaciones conectado 100% a los Niveles de arriba */}
      {showTree && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5 p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {editingNodeId ? 'Editar Ubicación' : '2. Agregar Ubicación en el Árbol'}
            </h3>
            <p className="text-xs text-slate-500">
              Crea plantas, naves, cuadrantes o líneas respetando exactamente los {maxDepth} niveles definidos arriba.
            </p>
          </div>
          <form onSubmit={handleSaveNode} className="space-y-2.5 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Ubicación Superior (déjalo vacío para crear en Nivel 1: {getLevelSpec(1)?.label || 'Planta'})
              </label>
              <EnterpriseSelect
                value={parentNodeId}
                onChange={setParentNodeId}
                searchable
                options={[
                  { value: '', label: `— Nivel Principal (Nivel 1: ${getLevelSpec(1)?.label || 'Planta'}) —` },
                  ...nodes
                    .filter((n) => n.level_depth < maxDepth && n.node_id !== editingNodeId)
                    .map((n) => ({
                      value: n.node_id,
                      label: `Nivel ${n.level_depth} (${getLevelSpec(n.level_depth)?.label || n.level_type_label}) · ${n.nombre}`,
                      badge: n.codigo_unico,
                      meta: n.path_materialized,
                    })),
                ]}
              />
            </div>

            <div className="rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2 text-[11px] text-sky-950 flex flex-wrap items-center justify-between gap-2">
              <span>
                Nivel asignado:{' '}
                <strong>
                  Nivel {targetDepth} — {targetLevelSpec?.label || `Nivel ${targetDepth}`}
                </strong>
              </span>
              <span className="text-[10px] font-semibold text-sky-800">
                {targetLevelSpec?.anchor_assets ? '✓ Permite equipos' : 'Organizativo'}{' '}
                {targetLevelSpec?.anchor_audits ? '· ✓ Se audita aquí' : ''}
              </span>
            </div>

            {!parentNodeId && (
              <div>
                <label className="block font-bold text-slate-700 mb-1">Planta Relacionada</label>
                <EnterpriseSelect
                  value={idPlantaRef}
                  onChange={setIdPlantaRef}
                  options={plants.map((p) => ({ value: p.id_planta, label: p.nombre_planta, meta: p.id_planta }))}
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Nombre de {targetLevelSpec?.label || 'Ubicación'} *
                </label>
                <input
                  type="text"
                  required
                  value={nodeName}
                  onChange={(e) => setNodeName(e.target.value)}
                  placeholder="Ej. Línea SMT-04"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Código Corto *</label>
                <input
                  type="text"
                  required
                  value={nodeCode}
                  onChange={(e) => setNodeCode(e.target.value)}
                  placeholder="Ej. SMT04"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono uppercase"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Norma de Calidad Aplicable</label>
              <EnterpriseSelect
                searchable={false}
                value={nodePack}
                onChange={(v) => setNodePack(v as StandardPackCode)}
                options={STANDARD_PACK_CATALOG.map((p) => ({
                  value: p.code,
                  label: p.label,
                  badge: p.readyStatus === 'ACTIVE' ? 'ACTIVA' : 'PRÓXIMAMENTE',
                }))}
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Color de Identificación</label>
              <div className="flex items-center gap-2">
                {NODE_COLOR_PRESETS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setNodeColor(hex)}
                    className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                      nodeColor === hex ? 'border-slate-900 scale-110' : 'border-white shadow'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
                <span className="font-mono text-[11px] text-slate-500">{nodeColor}</span>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {editingNodeId ? 'Actualizar Ubicación' : `Agregar ${targetLevelSpec?.label || 'Ubicación'}`}
              </button>
              {editingNodeId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingNodeId('');
                    setNodeName('');
                    setNodeCode('');
                  }}
                  className="px-3 py-2 rounded-lg border border-slate-300 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
              )}
            </div>
          </form>
        </Card>

        <Card className="lg:col-span-7 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              Mapa de Ubicaciones de la Empresa ({nodes.length} registradas)
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
              Aislamiento Corporativo Activo
            </span>
          </div>
          {loading ? (
            <div className="text-xs text-slate-500 py-4">Cargando ubicaciones...</div>
          ) : tree.length === 0 ? (
            <div className="text-xs text-slate-500 py-4">Aún no hay ubicaciones registradas.</div>
          ) : (
            <div className="space-y-1.5 max-h-[380px] overflow-y-auto pr-1">{renderTreeNodes(tree)}</div>
          )}
        </Card>
      </div>
      )}

      {/* 3. Folios Automáticos para Equipos por Planta o Ubicación */}
      {showSequences && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5 p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              3. Reglas de Foliado Automático por Sede o Ubicación
            </h3>
            <p className="text-xs text-slate-500">
              Define prefijos y consecutivos propios por planta o área (ej. <code className="font-mono">GDL-ESD-0001</code> o código corto <code className="font-mono">GDL-8F2A</code>).
            </p>
          </div>
          <form onSubmit={handleSaveSequence} className="space-y-2.5 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Alcance de la Regla</label>
              <EnterpriseSelect value={scopeKey} onChange={setScopeKey} options={scopeOptions} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Tipo de Folio</label>
                <EnterpriseSelect
                  searchable={false}
                  value={seqMode}
                  onChange={(v) => setSeqMode(v as AssetIdSequenceMode)}
                  options={[
                    { value: 'SEQUENTIAL', label: 'Consecutivo (0001, 0002...)' },
                    { value: 'ALPHANUM_RANDOM', label: 'Código Aleatorio (8F2A)' },
                  ]}
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Prefijo *</label>
                <input
                  type="text"
                  required
                  value={seqPrefix}
                  onChange={(e) => setSeqPrefix(e.target.value)}
                  placeholder="GDL-ESD-"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono uppercase"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {seqMode === 'SEQUENTIAL' ? (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Cantidad de Dígitos</label>
                  <input
                    type="number"
                    min="3"
                    max="8"
                    value={seqPadding}
                    onChange={(e) => setSeqPadding(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
                  />
                </div>
              ) : (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Caracteres del Código</label>
                  <input
                    type="number"
                    min="4"
                    max="8"
                    value={seqRandomLen}
                    onChange={(e) => setSeqRandomLen(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
                  />
                </div>
              )}
              <div>
                <label className="block font-bold text-slate-700 mb-1">Norma de Calidad</label>
                <EnterpriseSelect
                  searchable={false}
                  value={seqPack}
                  onChange={(v) => setSeqPack(v as StandardPackCode)}
                  options={STANDARD_PACK_CATALOG.map((p) => ({ value: p.code, label: p.label }))}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              Guardar Regla de Numeración
            </button>
          </form>
        </Card>

        <Card className="lg:col-span-7 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800">
            Reglas de Numeración Activas ({sequences.length})
          </div>
          <div className="divide-y divide-slate-100">
            {sequences.map((seq) => (
              <div key={seq.scope_key} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-slate-900">{seq.scope_label}</span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-900 text-white font-mono text-[10px] font-bold">
                      {seq.prefix}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-700 text-[10px] font-bold">
                      {seq.id_mode === 'SEQUENTIAL' ? 'Consecutivo' : 'Aleatorio'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Último asignado: <strong>{seq.ultimo_consecutivo}</strong>
                    {previewMap[seq.scope_key] && (
                      <span className="ml-2 text-emerald-700 font-bold font-mono">
                        → Siguiente: {previewMap[seq.scope_key]}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handlePreviewSequence(seq.scope_key)}
                    className="px-2.5 py-1 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[11px] font-bold cursor-pointer"
                  >
                    Ver Siguiente Folio
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScopeKey(seq.scope_key);
                      setSeqMode(seq.id_mode);
                      setSeqPrefix(seq.prefix);
                      setSeqPadding(String(seq.padding_digits));
                      setSeqRandomLen(String(seq.random_length));
                      setSeqPack(seq.standard_pack_code);
                    }}
                    className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold cursor-pointer"
                  >
                    Editar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
      )}
    </div>
  );
};
