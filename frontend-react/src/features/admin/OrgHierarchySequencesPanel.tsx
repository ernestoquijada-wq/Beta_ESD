import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  AssetIdSequenceMode,
  AssetSequenceScopeConfigDto,
  OrgHierarchyLevelLabelsConfig,
  OrgHierarchyNodeDto,
  OrgHierarchyTreeNode,
  StandardPackCode,
  WorkspacePlantCatalogItem,
} from '../../core/types/domain';
import { Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import {
  DEFAULT_ORG_LEVEL_LABELS,
  STANDARD_PACK_CATALOG,
  buildOrgHierarchyTree,
} from '../../../../src/domain/services/OrgBiOrchestrationService';

const NODE_COLOR_PRESETS = ['#1e40af', '#0f766e', '#0284c7', '#7c3aed', '#b45309', '#be123c'];

export const OrgHierarchySequencesPanel: React.FC<{
  plants: WorkspacePlantCatalogItem[];
  onHierarchyChanged?: () => Promise<void> | void;
}> = ({ plants, onHierarchyChanged }) => {
  const { repositories } = useEnterpriseContext();
  const [levelLabels, setLevelLabels] = useState<OrgHierarchyLevelLabelsConfig>(DEFAULT_ORG_LEVEL_LABELS);
  const [nodes, setNodes] = useState<OrgHierarchyNodeDto[]>([]);
  const [sequences, setSequences] = useState<AssetSequenceScopeConfigDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Form: Nodo Organizacional
  const [editingNodeId, setEditingNodeId] = useState('');
  const [parentNodeId, setParentNodeId] = useState('');
  const [idPlantaRef, setIdPlantaRef] = useState(plants[0]?.id_planta || '');
  const [nodeName, setNodeName] = useState('');
  const [nodeCode, setNodeCode] = useState('');
  const [nodeColor, setNodeColor] = useState('#1e40af');
  const [nodePack, setNodePack] = useState<StandardPackCode>('ANSI_ESD_S2020');

  // Form: Secuencia por Sede / Nodo
  const [scopeKey, setScopeKey] = useState(plants[0]?.id_planta || '');
  const [seqMode, setSeqMode] = useState<AssetIdSequenceMode>('SEQUENTIAL');
  const [seqPrefix, setSeqPrefix] = useState('GDL-ESD-');
  const [seqPadding, setSeqPadding] = useState('4');
  const [seqRandomLen, setSeqRandomLen] = useState('4');
  const [seqPack, setSeqPack] = useState<StandardPackCode>('ANSI_ESD_S2020');
  const [previewMap, setPreviewMap] = useState<Record<string, string>>({});

  const loadAll = async () => {
    setLoading(true);
    try {
      const res = await repositories.admin.getOrgHierarchyAndSequences?.();
      if (res?.success) {
        if (res.level_labels) setLevelLabels(res.level_labels);
        setNodes(res.nodes || []);
        setSequences(res.sequences || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [repositories]);

  const tree = useMemo(() => buildOrgHierarchyTree(nodes), [nodes]);

  const handleSaveLevelLabels = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repositories.admin.saveOrgLevelLabels) return;
    setSaving(true);
    try {
      const res = await repositories.admin.saveOrgLevelLabels(levelLabels);
      if (res?.success) {
        toast.success('Plantilla de niveles organizacionales guardada');
        await loadAll();
        await onHierarchyChanged?.();
      } else {
        toast.error(res?.error || 'No se pudieron guardar las etiquetas.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nodeName.trim() || !nodeCode.trim() || !repositories.admin.saveOrgHierarchyNode) return;
    const parent = nodes.find((n) => n.node_id === parentNodeId);
    const depth = (parent ? Math.min(5, parent.level_depth + 1) : 1) as 1 | 2 | 3 | 4 | 5;
    setSaving(true);
    try {
      const res = await repositories.admin.saveOrgHierarchyNode({
        node_id: editingNodeId || undefined,
        parent_node_id: parentNodeId || null,
        id_planta_ref: parent?.id_planta_ref || idPlantaRef || plants[0]?.id_planta || null,
        level_depth: depth,
        nombre: nodeName.trim(),
        codigo_unico: nodeCode.trim().toUpperCase(),
        color_etiqueta: nodeColor,
        standard_pack_code: nodePack,
      });
      if (res?.success) {
        toast.success(`Nodo ${res.node?.path_materialized || nodeCode} guardado`);
        setEditingNodeId('');
        setNodeName('');
        setNodeCode('');
        await loadAll();
        await onHierarchyChanged?.();
      } else {
        toast.error(res?.error || 'No se pudo guardar el nodo.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteNode = async (nodeId: string) => {
    if (!repositories.admin.deleteOrgHierarchyNode) return;
    if (!window.confirm('¿Eliminar este nodo organizacional?')) return;
    const res = await repositories.admin.deleteOrgHierarchyNode(nodeId);
    if (res?.success) {
      toast.success('Nodo eliminado');
      await loadAll();
      await onHierarchyChanged?.();
    } else {
      toast.error(res?.error || 'No se pudo eliminar el nodo.');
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
        toast.success(`Secuencia ${res.sequence?.prefix} (${res.sequence?.id_mode}) guardada`);
        await loadAll();
      } else {
        toast.error(res?.error || 'Error al guardar la secuencia.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handlePreviewSequence = async (key: string) => {
    const res = await repositories.admin.previewNextScopedAssetId?.(key);
    if (res?.success && res.next_id) {
      setPreviewMap((prev) => ({ ...prev, [key]: res.next_id! }));
      toast.info(`Próximo folio para ${key}: ${res.next_id} (${res.id_mode})`);
    }
  };

  const renderTreeNodes = (items: OrgHierarchyTreeNode[], indent = 0): React.ReactNode => {
    return items.map((item) => (
      <div key={item.node_id} className="space-y-1">
        <div
          style={{ marginLeft: `${indent * 18}px` }}
          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: item.color_etiqueta || '#1e40af' }}
            />
            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px] font-bold">
              N{item.level_depth} · {item.level_type_label}
            </span>
            <span className="font-bold text-slate-900 truncate">{item.nombre}</span>
            <span className="font-mono text-[11px] text-slate-500 truncate">{item.path_materialized}</span>
            <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-mono text-[10px] font-semibold">
              {item.standard_pack_code}
            </span>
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
    ));
  };

  const scopeOptions = [
    ...plants.map((p) => ({
      value: p.id_planta,
      label: `Planta: ${p.nombre_planta}`,
      badge: 'SEDE',
      meta: p.id_planta,
    })),
    ...nodes.map((n) => ({
      value: n.node_id,
      label: `Nodo N${n.level_depth}: ${n.nombre}`,
      badge: n.codigo_unico,
      meta: n.path_materialized,
    })),
  ];

  return (
    <div className="space-y-4">
      {/* 1. Nombres Personalizables de los 5 Niveles */}
      <Card className="p-4 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            1. Taxonomía Corporativa (Hasta 5 Niveles Configurables)
          </h3>
          <p className="text-xs text-slate-500">
            Define los nombres propios de tu empresa (ej. Planta → Nave → Línea → Celda → Estación, o Factoría → Proyecto → Cuadrante → Estación → Equipo).
          </p>
        </div>
        <form onSubmit={handleSaveLevelLabels} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs items-end">
          {([1, 2, 3, 4, 5] as const).map((lvl) => {
            const key = `level_${lvl}` as keyof OrgHierarchyLevelLabelsConfig;
            return (
              <div key={key}>
                <label className="block font-bold text-slate-600 mb-1">Nivel {lvl}</label>
                <input
                  type="text"
                  value={levelLabels[key]}
                  onChange={(e) => setLevelLabels((prev) => ({ ...prev, [key]: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-semibold"
                />
              </div>
            );
          })}
          <button
            type="submit"
            disabled={saving}
            className="py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer disabled:opacity-50"
          >
            Guardar Niveles
          </button>
        </form>
      </Card>

      {/* 2. Árbol Recursivo de Nodos Organizacionales */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5 p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {editingNodeId ? 'Editar Nodo Organizacional' : '2. Nuevo Nodo en Árbol Jerárquico'}
            </h3>
            <p className="text-xs text-slate-500">
              Cada nodo conserva código único por sede, color visual y enchufe estructural `standard_pack_code`.
            </p>
          </div>
          <form onSubmit={handleSaveNode} className="space-y-2.5 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Nodo Padre (vacío = Nivel 1 Raíz)</label>
              <EnterpriseSelect
                value={parentNodeId}
                onChange={setParentNodeId}
                options={[
                  { value: '', label: '— Sin padre (Nivel 1: ' + levelLabels.level_1 + ') —' },
                  ...nodes
                    .filter((n) => n.level_depth < 5 && n.node_id !== editingNodeId)
                    .map((n) => ({
                      value: n.node_id,
                      label: `N${n.level_depth} · ${n.nombre}`,
                      badge: n.codigo_unico,
                      meta: n.path_materialized,
                    })),
                ]}
              />
            </div>

            {!parentNodeId && (
              <div>
                <label className="block font-bold text-slate-700 mb-1">Planta Vinculada</label>
                <EnterpriseSelect
                  value={idPlantaRef}
                  onChange={setIdPlantaRef}
                  options={plants.map((p) => ({ value: p.id_planta, label: p.nombre_planta, meta: p.id_planta }))}
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nombre del Nodo *</label>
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
                <label className="block font-bold text-slate-700 mb-1">Código Único *</label>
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
              <label className="block font-bold text-slate-700 mb-1">Estándar Normativo (`standard_pack_code`)</label>
              <EnterpriseSelect
                searchable={false}
                value={nodePack}
                onChange={(v) => setNodePack(v as StandardPackCode)}
                options={STANDARD_PACK_CATALOG.map((p) => ({
                  value: p.code,
                  label: p.label,
                  badge: p.readyStatus === 'ACTIVE' ? 'ACTIVO' : 'OLA 6',
                }))}
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Color de Etiqueta</label>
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
                {editingNodeId ? 'Actualizar Nodo' : 'Crear Nodo'}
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
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Árbol Organizacional Activo ({nodes.length} nodos)
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
              FORCE RLS · Compatible Plantas/Áreas
            </span>
          </div>
          {loading ? (
            <div className="text-xs text-slate-500 py-4">Cargando jerarquía...</div>
          ) : tree.length === 0 ? (
            <div className="text-xs text-slate-500 py-4">Aún no hay nodos registrados.</div>
          ) : (
            <div className="space-y-1.5 max-h-[380px] overflow-y-auto pr-1">{renderTreeNodes(tree)}</div>
          )}
        </Card>
      </div>

      {/* 3. Secuencias Independientes de ID por Sede / Nodo */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5 p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              3. Secuencias de Folio Independientes por Sede o Nodo
            </h3>
            <p className="text-xs text-slate-500">
              Configura prefijos y contadores independientes (ej. `GDL-ESD-0001` vs `MTY-ESD-0001`) o folios alfanuméricos aleatorios (`GDL-8F2A`).
            </p>
          </div>
          <form onSubmit={handleSaveSequence} className="space-y-2.5 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Alcance (Planta o Nodo)</label>
              <EnterpriseSelect value={scopeKey} onChange={setScopeKey} options={scopeOptions} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Modo de Generación</label>
                <EnterpriseSelect
                  searchable={false}
                  value={seqMode}
                  onChange={(v) => setSeqMode(v as AssetIdSequenceMode)}
                  options={[
                    { value: 'SEQUENTIAL', label: 'SEQUENTIAL (Consecutivo)' },
                    { value: 'ALPHANUM_RANDOM', label: 'ALPHANUM_RANDOM (Aleatorio)' },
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
                  <label className="block font-bold text-slate-700 mb-1">Dígitos de Padding</label>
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
                  <label className="block font-bold text-slate-700 mb-1">Longitud Alfanumérica</label>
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
                <label className="block font-bold text-slate-700 mb-1">Paquete Estándar</label>
                <EnterpriseSelect
                  searchable={false}
                  value={seqPack}
                  onChange={(v) => setSeqPack(v as StandardPackCode)}
                  options={STANDARD_PACK_CATALOG.map((p) => ({ value: p.code, label: p.code }))}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              Guardar Regla de Secuencia
            </button>
          </form>
        </Card>

        <Card className="lg:col-span-7 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800">
            Secuencias Configuradas por Sede ({sequences.length})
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
                    <span className="px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-700 font-mono text-[10px] font-bold">
                      {seq.id_mode}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                    scope: {seq.scope_key} · último: {seq.ultimo_consecutivo} · pack: {seq.standard_pack_code}
                    {previewMap[seq.scope_key] && (
                      <span className="ml-2 text-emerald-700 font-bold">
                        → Próximo: {previewMap[seq.scope_key]}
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
                    Previsualizar ID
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
    </div>
  );
};
