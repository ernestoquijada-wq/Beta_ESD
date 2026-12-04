import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  CmsBlockDto,
  CmsBlockType,
  CmsLandingVersionDto,
  CmsMediaAssetDto,
  SaasPricingAddonDto,
  SaasPricingPlanRecordDto,
} from '../../core/types/domain';
import { Card, Switch } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import { openRevisionLedgerDrawer } from '../../shared/ui/revision/RevisionHistoryPanel';
import { CmsLandingRenderer } from '../../../../src/shared/cms/CmsLandingRenderer';
import {
  CMS_BLOCK_CATALOG,
  createDefaultBlockByType,
  duplicateCmsBlock,
  reorderCmsBlocks,
} from '../../../../src/domain/services/CmsPricingOrchestrationService';

type StudioTab = 'visual_cms' | 'pricing_catalog' | 'history_rollback';
type ViewportMode = 'DESKTOP' | 'TABLET' | 'MOBILE';

const VIEWPORT_WIDTH: Record<ViewportMode, string> = {
  DESKTOP: 'w-full',
  TABLET: 'max-w-[768px] w-full mx-auto shadow-lg border border-slate-300 rounded-xl overflow-hidden',
  MOBILE: 'max-w-[390px] w-full mx-auto shadow-xl border-4 border-slate-900 rounded-[28px] overflow-hidden',
};

export const CmsVisualStudioView: React.FC<{
  onOpenPreviewRoute?: (versionId: string) => void;
}> = ({ onOpenPreviewRoute }) => {
  const { repositories, session } = useEnterpriseContext();
  const [studioTab, setStudioTab] = useState<StudioTab>('visual_cms');
  const [canEdit, setCanEdit] = useState(false);
  const [versions, setVersions] = useState<CmsLandingVersionDto[]>([]);
  const [mediaAssets, setMediaAssets] = useState<CmsMediaAssetDto[]>([]);
  const [pricingPlans, setPricingPlans] = useState<SaasPricingPlanRecordDto[]>([]);
  const [addons, setAddons] = useState<SaasPricingAddonDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Estado del editor 3 paneles
  const [activeVersion, setActiveVersion] = useState<CmsLandingVersionDto | null>(null);
  const [selectedBlockId, setSelectedBlockId] = useState<string>('');
  const [viewport, setViewport] = useState<ViewportMode>('DESKTOP');
  const [addBlockType, setAddBlockType] = useState<CmsBlockType>('CASE_STUDIES');

  // Form Media Library
  const [mediaName, setMediaName] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');

  // Form Plan Comercial Dinámico
  const [editPlan, setEditPlan] = useState<Partial<SaasPricingPlanRecordDto>>({
    plan_codigo: 'PRO_MULTI_SITE',
    nombre_comercial: 'Pro Multi-Site',
    descripcion: '',
    price_usd_monthly: 399,
    price_mxn_monthly: 7890,
    annual_discount_pct: 20,
    trial_days: 14,
    max_sites: 5,
    max_assets: 1500,
    max_users: 150,
    max_rtls_gateways: 15,
    ai_monthly_quota: 2500000,
    recommended: true,
    activo: true,
  });

  // Form Add-on
  const [addonCode, setAddonCode] = useState('');
  const [addonName, setAddonName] = useState('');
  const [addonDesc, setAddonDesc] = useState('');
  const [addonUsd, setAddonUsd] = useState('149');
  const [addonMxn, setAddonMxn] = useState('2950');

  const loadWorkspace = async (keepVersionId?: string) => {
    setLoading(true);
    try {
      const res = await repositories.cms.getStudioWorkspace();
      if (res?.success) {
        setCanEdit(Boolean(res.can_edit));
        setVersions(res.versions || []);
        setMediaAssets(res.media_assets || []);
        setPricingPlans(res.pricing_plans || []);
        setAddons(res.addons || []);

        const pick =
          (keepVersionId && res.versions.find((v) => v.version_id === keepVersionId)) ||
          res.versions.find((v) => v.status === 'DRAFT') ||
          res.versions.find((v) => v.status === 'PUBLISHED') ||
          res.versions[0] ||
          null;
        if (pick) {
          setActiveVersion(pick);
          if (pick.blocks?.length > 0) {
            setSelectedBlockId((prev) =>
              pick.blocks.some((b) => b.block_id === prev) ? prev : pick.blocks[0].block_id
            );
          }
        }
        if (res.pricing_plans?.length > 0 && !editPlan.descripcion) {
          setEditPlan(res.pricing_plans[1] || res.pricing_plans[0]);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspace();
  }, [repositories]);

  const selectedBlock = useMemo<CmsBlockDto | null>(() => {
    if (!activeVersion) return null;
    return activeVersion.blocks.find((b) => b.block_id === selectedBlockId) || activeVersion.blocks[0] || null;
  }, [activeVersion, selectedBlockId]);

  const updateBlocks = (nextBlocks: CmsBlockDto[]) => {
    if (!activeVersion || !canEdit) return;
    setActiveVersion({ ...activeVersion, blocks: nextBlocks });
  };

  const updateSelectedBlock = (patch: Partial<CmsBlockDto>) => {
    if (!activeVersion || !selectedBlock || !canEdit) return;
    updateBlocks(
      activeVersion.blocks.map((b) =>
        b.block_id === selectedBlock.block_id ? { ...b, ...patch } : b
      )
    );
  };

  const handleSaveDraft = async () => {
    if (!activeVersion || !canEdit) return;
    setSaving(true);
    try {
      const res = await repositories.cms.saveDraftVersion(activeVersion);
      if (res?.success && res.version) {
        toast.success(`Borrador ${res.version.version_id} guardado`);
        await loadWorkspace(res.version.version_id);
      } else {
        toast.error(res?.error || 'No se pudo guardar el borrador.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!activeVersion || !canEdit) return;
    setSaving(true);
    try {
      let targetId = activeVersion.version_id;
      if (activeVersion.status === 'DRAFT' || activeVersion.status === 'PUBLISHED') {
        const draftRes = await repositories.cms.saveDraftVersion(activeVersion);
        if (draftRes?.success && draftRes.version) {
          targetId = draftRes.version.version_id;
        }
      }
      const res = await repositories.cms.publishVersion(targetId);
      if (res?.success && res.version) {
        toast.success(`Versión v${res.version.version_number} PUBLICADA EN VIVO`, {
          description: 'Sincronizada al instante con landing-site/ y /pricing.',
        });
        await loadWorkspace(res.version.version_id);
      } else {
        toast.error(res?.error || 'Error publicando versión.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRollback = async (versionId: string) => {
    if (!canEdit) return;
    setSaving(true);
    try {
      const res = await repositories.cms.rollbackVersion(versionId);
      if (res?.success && res.version) {
        toast.success(`Rollback atómico completado → v${res.version.version_number} activa en vivo`);
        await loadWorkspace(res.version.version_id);
      } else {
        toast.error(res?.error || 'Error ejecutando rollback.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAddMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !mediaName.trim() || !mediaUrl.trim()) return;
    const res = await repositories.cms.saveMediaAsset({
      name: mediaName.trim(),
      url: mediaUrl.trim(),
      category: 'HERO',
    });
    if (res?.success) {
      toast.success('Recurso agregado a la Biblioteca Media');
      setMediaName('');
      setMediaUrl('');
      await loadWorkspace(activeVersion?.version_id);
    } else {
      toast.error(res?.error || 'URL inválida (requiere HTTPS o data:image).');
    }
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    try {
      const res = await repositories.cms.savePricingPlan(editPlan);
      if (res?.success) {
        toast.success(`Plan ${res.plan?.plan_codigo} actualizado en vivo en /pricing y onboarding`);
        await loadWorkspace(activeVersion?.version_id);
      } else {
        toast.error(res?.error || 'Error guardando plan comercial.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAddon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !addonCode.trim() || !addonName.trim()) return;
    const res = await repositories.cms.savePricingAddon({
      addon_code: addonCode.trim().toUpperCase(),
      nombre: addonName.trim(),
      descripcion: addonDesc.trim(),
      price_usd_monthly: Number(addonUsd || 0),
      price_mxn_monthly: Number(addonMxn || 0),
      activo: true,
    });
    if (res?.success) {
      toast.success(`Add-on ${res.addon?.addon_code} guardado`);
      setAddonCode('');
      setAddonName('');
      setAddonDesc('');
      await loadWorkspace(activeVersion?.version_id);
    } else {
      toast.error(res?.error || 'Error guardando add-on.');
    }
  };

  if (loading) {
    return <Card className="p-6 text-xs text-slate-500">Cargando Enterprise CMS &amp; Pricing Studio...</Card>;
  }

  return (
    <div className="space-y-4">
      {/* Barra superior del Studio */}
      <Card className="p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              Enterprise CMS Visual Studio &amp; Pricing Engine
            </h2>
            <p className="text-[11px] text-slate-500">
              Gobierno visual de `landing-site/`, `/pricing` y cuotas reales de suscripción sin despliegues de código.
            </p>
          </div>
          {!canEdit && (
            <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-mono text-[10px] font-bold">
              SOLO VISTA PREVIA ({session?.rol})
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {activeVersion && (
            <button
              type="button"
              onClick={() =>
                openRevisionLedgerDrawer({
                  entityType: 'CMS_VERSION',
                  entityId: activeVersion.version_id,
                  entityLabel: `CMS v${activeVersion.version_number} · ${activeVersion.status}`,
                  fallbackSnapshot: activeVersion as unknown as Record<string, unknown>,
                })
              }
              className="px-2.5 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[#0F4C81] font-mono text-[11px] font-extrabold cursor-pointer"
            >
              Rev/Diff CMS
            </button>
          )}
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200 font-bold">
            {(
              [
                { id: 'visual_cms', label: '🎨 Constructor Visual (3 Paneles)' },
                { id: 'pricing_catalog', label: '💰 Precios, Cuotas & Add-ons' },
                { id: 'history_rollback', label: `🕒 Historial & Rollback (${versions.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setStudioTab(t.id)}
                className={`px-3 py-1.5 rounded-md cursor-pointer ${
                  studioTab === t.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {activeVersion && (
            <button
              type="button"
              onClick={() => {
                if (onOpenPreviewRoute) onOpenPreviewRoute(activeVersion.version_id);
                else if (typeof window !== 'undefined') {
                  window.open(`/preview?v=${encodeURIComponent(activeVersion.version_id)}`, '_blank');
                }
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-bold cursor-pointer"
            >
              Vista Previa (/preview)
            </button>
          )}
          {canEdit && activeVersion && (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveDraft}
                className="px-3 py-1.5 rounded-lg border border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100 font-bold cursor-pointer disabled:opacity-50"
              >
                Guardar Borrador
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handlePublish}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Publicando...' : 'Publicar en Vivo'}
              </button>
            </>
          )}
        </div>
      </Card>

      {/* SUB-VISTA 1: CONSTRUCTOR VISUAL MODULAR DE 3 PANELES */}
      {studioTab === 'visual_cms' && activeVersion && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* PANEL IZQUIERDO: Árbol de Bloques Reordenables */}
          <Card className="xl:col-span-3 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-900">
                1. Bloques ({activeVersion.blocks.length})
              </span>
              <span className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold ${
                activeVersion.status === 'PUBLISHED'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}>
                v{activeVersion.version_number} · {activeVersion.status}
              </span>
            </div>

            {canEdit && (
              <div className="flex gap-1.5 items-center text-xs">
                <div className="flex-1">
                  <EnterpriseSelect
                    searchable={false}
                    value={addBlockType}
                    onChange={(v) => setAddBlockType(v as CmsBlockType)}
                    options={CMS_BLOCK_CATALOG.map((b) => ({ value: b.type, label: b.label }))}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextBlock = createDefaultBlockByType(addBlockType, activeVersion.blocks.length + 1);
                    updateBlocks([...activeVersion.blocks, nextBlock]);
                    setSelectedBlockId(nextBlock.block_id);
                  }}
                  className="px-2.5 py-2 rounded-lg bg-slate-900 text-white font-bold cursor-pointer shrink-0"
                >
                  + Añadir
                </button>
              </div>
            )}

            <div className="space-y-1.5 max-h-[540px] overflow-y-auto pr-0.5">
              {activeVersion.blocks.map((blk, idx) => {
                const isSel = blk.block_id === selectedBlock?.block_id;
                return (
                  <div
                    key={blk.block_id}
                    onClick={() => setSelectedBlockId(blk.block_id)}
                    className={`p-2 rounded-lg border text-xs cursor-pointer transition ${
                      isSel ? 'border-indigo-600 bg-indigo-50/70' : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-[10px] font-extrabold text-slate-700">
                        {idx + 1}. {blk.block_type}
                      </span>
                      {canEdit && (
                        <Switch
                          size="sm"
                          checked={blk.visible}
                          onChange={(next) =>
                            updateBlocks(
                              activeVersion.blocks.map((b) =>
                                b.block_id === blk.block_id ? { ...b, visible: next } : b
                              )
                            )
                          }
                        />
                      )}
                    </div>
                    <div className="font-semibold text-slate-900 truncate mt-0.5">{blk.title}</div>
                    {canEdit && (
                      <div className="flex items-center gap-1 pt-1.5 text-[10px]">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            updateBlocks(reorderCmsBlocks(activeVersion.blocks, idx, idx - 1));
                          }}
                          className="px-1.5 py-0.5 rounded border border-slate-200 bg-white disabled:opacity-30 cursor-pointer"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          disabled={idx === activeVersion.blocks.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            updateBlocks(reorderCmsBlocks(activeVersion.blocks, idx, idx + 1));
                          }}
                          className="px-1.5 py-0.5 rounded border border-slate-200 bg-white disabled:opacity-30 cursor-pointer"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateBlocks(duplicateCmsBlock(activeVersion.blocks, blk.block_id));
                          }}
                          className="px-1.5 py-0.5 rounded border border-slate-200 bg-white cursor-pointer"
                        >
                          Duplicar
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (activeVersion.blocks.length <= 1) return;
                            updateBlocks(activeVersion.blocks.filter((b) => b.block_id !== blk.block_id));
                          }}
                          className="ml-auto px-1.5 py-0.5 rounded border border-rose-200 text-rose-600 bg-white cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>

          {/* PANEL CENTRAL: Lienzo Interactivo WYSIWYG Responsivo */}
          <Card className="xl:col-span-6 p-3 space-y-3 bg-slate-100/80">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <span className="text-xs font-extrabold text-slate-800">
                2. Lienzo Interactivo (&lt;CmsLandingRenderer /&gt;)
              </span>
              <div className="inline-flex rounded-lg bg-white p-0.5 border border-slate-300 text-[11px] font-bold">
                {(
                  [
                    { id: 'DESKTOP', label: 'Desktop 1440px' },
                    { id: 'TABLET', label: 'Tablet 768px' },
                    { id: 'MOBILE', label: 'Móvil 390px' },
                  ] as const
                ).map((vp) => (
                  <button
                    key={vp.id}
                    type="button"
                    onClick={() => setViewport(vp.id)}
                    className={`px-2.5 py-1 rounded-md cursor-pointer ${
                      viewport === vp.id ? 'bg-slate-900 text-white' : 'text-slate-600'
                    }`}
                  >
                    {vp.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-[640px] overflow-y-auto p-2 bg-slate-200/60 rounded-xl">
              <div className={VIEWPORT_WIDTH[viewport]}>
                <CmsLandingRenderer
                  version={activeVersion}
                  pricingPlans={pricingPlans}
                  addons={addons}
                  interactiveSelection
                  selectedBlockId={selectedBlock?.block_id || null}
                  onSelectBlock={(id) => setSelectedBlockId(id)}
                />
              </div>
            </div>
          </Card>

          {/* PANEL DERECHO: Inspector de Propiedades + Tokens + Biblioteca Media */}
          <Card className="xl:col-span-3 p-3.5 space-y-4">
            <div className="text-xs font-extrabold text-slate-900">
              3. Inspector de Propiedades
            </div>

            {selectedBlock && (
              <div className={`space-y-2.5 text-xs ${!canEdit ? 'opacity-60 pointer-events-none' : ''}`}>
                <div className="font-mono text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2 py-1 rounded">
                  Bloque seleccionado: {selectedBlock.block_type}
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-0.5">Badge / Etiqueta</label>
                  <input
                    type="text"
                    value={selectedBlock.badge || ''}
                    onChange={(e) => updateSelectedBlock({ badge: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-0.5">Título Principal</label>
                  <input
                    type="text"
                    value={selectedBlock.title}
                    onChange={(e) => updateSelectedBlock({ title: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-0.5">Subtítulo / Descripción</label>
                  <textarea
                    rows={3}
                    value={selectedBlock.subtitle}
                    onChange={(e) => updateSelectedBlock({ subtitle: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="block font-bold text-slate-700 mb-0.5">CTA Primario</label>
                    <input
                      type="text"
                      value={selectedBlock.primary_cta_label || ''}
                      onChange={(e) => updateSelectedBlock({ primary_cta_label: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-0.5">Ruta CTA</label>
                    <input
                      type="text"
                      value={selectedBlock.primary_cta_href || ''}
                      onChange={(e) => updateSelectedBlock({ primary_cta_href: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1 font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-0.5">Imagen del Bloque (URL HTTPS)</label>
                  <input
                    type="url"
                    value={selectedBlock.image_url || ''}
                    onChange={(e) => updateSelectedBlock({ image_url: e.target.value })}
                    placeholder="https://..."
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1 font-mono"
                  />
                </div>
              </div>
            )}

            {/* Tokens de Marca Globales */}
            <div className={`pt-3 border-t border-slate-200 space-y-2 text-xs ${!canEdit ? 'opacity-60 pointer-events-none' : ''}`}>
              <div className="font-bold text-slate-900">Paleta de Tokens Visuales</div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-600">Primario</label>
                  <input
                    type="color"
                    value={activeVersion.theme_tokens.primary_color}
                    onChange={(e) =>
                      setActiveVersion({
                        ...activeVersion,
                        theme_tokens: { ...activeVersion.theme_tokens, primary_color: e.target.value },
                      })
                    }
                    className="w-full h-8 rounded border border-slate-300 cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600">Acento</label>
                  <input
                    type="color"
                    value={activeVersion.theme_tokens.accent_color}
                    onChange={(e) =>
                      setActiveVersion({
                        ...activeVersion,
                        theme_tokens: { ...activeVersion.theme_tokens, accent_color: e.target.value },
                      })
                    }
                    className="w-full h-8 rounded border border-slate-300 cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600">Fondo</label>
                  <input
                    type="color"
                    value={activeVersion.theme_tokens.surface_bg}
                    onChange={(e) =>
                      setActiveVersion({
                        ...activeVersion,
                        theme_tokens: { ...activeVersion.theme_tokens, surface_bg: e.target.value },
                      })
                    }
                    className="w-full h-8 rounded border border-slate-300 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Biblioteca Media */}
            <div className="pt-3 border-t border-slate-200 space-y-2 text-xs">
              <div className="font-bold text-slate-900">Biblioteca Media (`cms_media_assets`)</div>
              {canEdit && (
                <form onSubmit={handleAddMedia} className="space-y-1.5">
                  <input
                    type="text"
                    value={mediaName}
                    onChange={(e) => setMediaName(e.target.value)}
                    placeholder="Nombre del recurso"
                    className="w-full rounded border border-slate-300 px-2 py-1"
                  />
                  <div className="flex gap-1">
                    <input
                      type="url"
                      value={mediaUrl}
                      onChange={(e) => setMediaUrl(e.target.value)}
                      placeholder="https://..."
                      className="flex-1 rounded border border-slate-300 px-2 py-1 font-mono"
                    />
                    <button type="submit" className="px-2 py-1 rounded bg-slate-900 text-white font-bold cursor-pointer">
                      +
                    </button>
                  </div>
                </form>
              )}
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {mediaAssets.map((m) => (
                  <div key={m.asset_id} className="flex items-center justify-between gap-1.5 p-1.5 rounded border border-slate-200 bg-slate-50">
                    <span className="truncate font-semibold text-[11px] text-slate-700">{m.name}</span>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => updateSelectedBlock({ image_url: m.url })}
                        className="px-2 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold cursor-pointer shrink-0"
                      >
                        Aplicar
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* SUB-VISTA 2: MOTOR DINÁMICO DE PRECIOS, CUOTAS Y ADD-ONS */}
      {studioTab === 'pricing_catalog' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Card className="lg:col-span-5 p-4 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Editor de Plan Comercial &amp; Cuotas Técnicas (`saas_pricing_plans_catalog`)
                </h3>
                <p className="text-xs text-slate-500">
                  Los límites configurados aquí se aplican automáticamente a toda nueva suscripción Trial o Checkout.
                </p>
              </div>
              <form onSubmit={handleSavePlan} className={`space-y-2.5 text-xs ${!canEdit ? 'opacity-60 pointer-events-none' : ''}`}>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Código Plan *</label>
                    <input
                      type="text"
                      required
                      value={editPlan.plan_codigo || ''}
                      onChange={(e) => setEditPlan({ ...editPlan, plan_codigo: e.target.value.toUpperCase() })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Nombre Comercial *</label>
                    <input
                      type="text"
                      required
                      value={editPlan.nombre_comercial || ''}
                      onChange={(e) => setEditPlan({ ...editPlan, nombre_comercial: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Descripción</label>
                  <input
                    type="text"
                    value={editPlan.descripcion || ''}
                    onChange={(e) => setEditPlan({ ...editPlan, descripcion: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Precio Mensual USD</label>
                    <input
                      type="number"
                      min="0"
                      value={editPlan.price_usd_monthly ?? 0}
                      onChange={(e) => setEditPlan({ ...editPlan, price_usd_monthly: Number(e.target.value) })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Precio Mensual MXN</label>
                    <input
                      type="number"
                      min="0"
                      value={editPlan.price_mxn_monthly ?? 0}
                      onChange={(e) => setEditPlan({ ...editPlan, price_mxn_monthly: Number(e.target.value) })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Descuento Anual (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="60"
                      value={editPlan.annual_discount_pct ?? 20}
                      onChange={(e) => setEditPlan({ ...editPlan, annual_discount_pct: Number(e.target.value) })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Días de Prueba (`trial_days`)</label>
                    <input
                      type="number"
                      min="0"
                      max="90"
                      value={editPlan.trial_days ?? 14}
                      onChange={(e) => setEditPlan({ ...editPlan, trial_days: Number(e.target.value) })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-0.5">Máx. Plantas</label>
                    <input type="number" min="1" value={editPlan.max_sites ?? 1} onChange={(e) => setEditPlan({ ...editPlan, max_sites: Number(e.target.value) })} className="w-full rounded border border-slate-300 px-2 py-1 font-mono" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-0.5">Máx. Activos</label>
                    <input type="number" min="10" value={editPlan.max_assets ?? 150} onChange={(e) => setEditPlan({ ...editPlan, max_assets: Number(e.target.value) })} className="w-full rounded border border-slate-300 px-2 py-1 font-mono" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-0.5">Máx. Usuarios</label>
                    <input type="number" min="1" value={editPlan.max_users ?? 25} onChange={(e) => setEditPlan({ ...editPlan, max_users: Number(e.target.value) })} className="w-full rounded border border-slate-300 px-2 py-1 font-mono" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-0.5">Gateways RTLS</label>
                    <input type="number" min="0" value={editPlan.max_rtls_gateways ?? 5} onChange={(e) => setEditPlan({ ...editPlan, max_rtls_gateways: Number(e.target.value) })} className="w-full rounded border border-slate-300 px-2 py-1 font-mono" />
                  </div>
                  <div className="col-span-2">
                    <label className="block font-semibold text-slate-600 mb-0.5">Cuota Mensual Tokens IA</label>
                    <input type="number" min="1000" value={editPlan.ai_monthly_quota ?? 500000} onChange={(e) => setEditPlan({ ...editPlan, ai_monthly_quota: Number(e.target.value) })} className="w-full rounded border border-slate-300 px-2 py-1 font-mono" />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-2 rounded-lg bg-[var(--token-brand-primary)] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  Guardar Plan en Catálogo Vivo
                </button>
              </form>
            </Card>

            <Card className="lg:col-span-7 p-4 space-y-4">
              <div className="text-sm font-bold text-slate-900">
                Planes Activos en `/pricing` y `landing-site/` ({pricingPlans.length})
              </div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden text-xs">
                {pricingPlans.map((pl) => (
                  <div key={pl.plan_codigo} className="p-3 flex flex-wrap items-center justify-between gap-2 bg-white">
                    <div>
                      <div className="font-bold text-slate-900">
                        {pl.nombre_comercial}{' '}
                        <span className="font-mono text-[10px] text-slate-500">({pl.plan_codigo})</span>
                      </div>
                      <div className="font-mono text-[11px] text-emerald-700 font-bold">
                        ${pl.price_usd_monthly} USD / MX${pl.price_mxn_monthly.toLocaleString()} · -{pl.annual_discount_pct}% anual · {pl.trial_days}d trial
                      </div>
                      <div className="font-mono text-[10px] text-slate-500">
                        Cuotas: {pl.max_sites} sitios · {pl.max_assets} activos · {pl.max_users} usuarios · {pl.max_rtls_gateways} RTLS GW · {(pl.ai_monthly_quota / 1000).toLocaleString()}K tok IA
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditPlan(pl)}
                      className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-100 font-semibold cursor-pointer"
                    >
                      Editar Plan
                    </button>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-200 space-y-2.5">
                <div className="text-sm font-bold text-slate-900">Add-ons Vendibles ({addons.length})</div>
                {canEdit && (
                  <form onSubmit={handleSaveAddon} className="grid grid-cols-2 sm:grid-cols-12 gap-2 text-xs">
                    <input type="text" required value={addonCode} onChange={(e) => setAddonCode(e.target.value)} placeholder="ADDON_CODE" className="sm:col-span-3 rounded border border-slate-300 px-2 py-1.5 font-mono uppercase" />
                    <input type="text" required value={addonName} onChange={(e) => setAddonName(e.target.value)} placeholder="Nombre Add-on" className="sm:col-span-4 rounded border border-slate-300 px-2 py-1.5" />
                    <input type="number" value={addonUsd} onChange={(e) => setAddonUsd(e.target.value)} placeholder="USD" className="sm:col-span-2 rounded border border-slate-300 px-2 py-1.5 font-mono" />
                    <input type="number" value={addonMxn} onChange={(e) => setAddonMxn(e.target.value)} placeholder="MXN" className="sm:col-span-2 rounded border border-slate-300 px-2 py-1.5 font-mono" />
                    <button type="submit" className="sm:col-span-1 rounded bg-slate-900 text-white font-bold cursor-pointer">+</button>
                  </form>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  {addons.map((ad) => (
                    <div key={ad.addon_code} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50">
                      <div className="font-bold text-slate-900">{ad.nombre}</div>
                      <div className="font-mono text-[11px] text-indigo-700 font-bold">
                        +${ad.price_usd_monthly} USD / +MX${ad.price_mxn_monthly.toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* SUB-VISTA 3: HISTORIAL Y ROLLBACK ATÓMICO */}
      {studioTab === 'history_rollback' && (
        <Card className="overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800">
            Historial de Versiones CMS &amp; Rollback Atómico en 1 Clic ({versions.length} versiones)
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {versions.map((v) => (
              <div key={v.version_id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-white">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-extrabold text-slate-900">v{v.version_number}</span>
                    <span className="font-bold text-slate-800">{v.title}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold ${
                        v.status === 'PUBLISHED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : v.status === 'DRAFT'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {v.status}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                    {v.version_id} · {v.blocks.length} bloques · Editado por {v.updated_by} ({String(v.updated_at).slice(0, 16).replace('T', ' ')})
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveVersion(v);
                      setStudioTab('visual_cms');
                    }}
                    className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 font-semibold cursor-pointer"
                  >
                    Cargar en Editor
                  </button>
                  {canEdit && v.status !== 'PUBLISHED' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleRollback(v.version_id)}
                      className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      {v.status === 'ARCHIVED' ? 'Restaurar (Rollback)' : 'Publicar'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
};
