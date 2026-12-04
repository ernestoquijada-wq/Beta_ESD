import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { BrandIcon, Card } from '../../../shared/ui/EnterpriseDesignSystem';
import { EsdAssetIcon, getEsdAssetCategoryMeta } from '../../../shared/ui/EsdAssetIcon';
import type { PlantShiftDto } from '../../../core/types/domain';
import type { DashboardStationSummary } from '../types';

export interface HotspotStationNode {
  order: number;
  code: string;
  id_activo: string;
  short_label: string;
  badge_title: string;
  headline: string;
  description: string;
  tags: string[];
  x_pct: number;
  y_pct: number;
  station: DashboardStationSummary;
}

export interface HotspotsLiveTabProps {
  stations: Array<DashboardStationSummary & { coord_x?: number | null; coord_y?: number | null }>;
  plantShifts?: PlantShiftDto[];
  plantBadge?: string;
  initialBackgroundUrl?: string;
  onOpenStation: (station: DashboardStationSummary) => void;
  onSaveCoordinates?: (assetId: string, coordX: number, coordY: number) => Promise<void> | void;
  onSaveHotspotTheme?: (bgUrl: string) => Promise<void> | void;
}

const DEFAULT_FLOOR_BG =
  'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=1600&q=80';

const FALLBACK_SHIFTS: PlantShiftDto[] = [
  { id_turno: 'DEF-T1', id_planta: 'GLOBAL', codigo_turno: 'T1', nombre_turno: 'Matutino', hora_inicio: '06:00', hora_fin: '14:00', dias_operacion: [1, 2, 3, 4, 5, 6], orden: 1, activo: true },
  { id_turno: 'DEF-T2', id_planta: 'GLOBAL', codigo_turno: 'T2', nombre_turno: 'Vespertino', hora_inicio: '14:00', hora_fin: '22:00', dias_operacion: [1, 2, 3, 4, 5, 6], orden: 2, activo: true },
  { id_turno: 'DEF-T3', id_planta: 'GLOBAL', codigo_turno: 'T3', nombre_turno: 'Nocturno', hora_inicio: '22:00', hora_fin: '06:00', cruza_medianoche: true, dias_operacion: [1, 2, 3, 4, 5], orden: 3, activo: true },
];

export const HotspotsLiveTab: React.FC<HotspotsLiveTabProps> = ({
  stations,
  plantShifts = [],
  plantBadge = 'AZTECA',
  initialBackgroundUrl,
  onOpenStation,
  onSaveCoordinates,
  onSaveHotspotTheme,
}) => {
  const effectiveShifts = useMemo(() => {
    const active = plantShifts.filter((s) => s.activo !== false);
    if (active.length === 0) return FALLBACK_SHIFTS;
    // Deduplicar por código de turno para el selector superior
    const seen = new Set<string>();
    const unique: PlantShiftDto[] = [];
    for (const sh of active.sort((a, b) => (a.orden ?? 99) - (b.orden ?? 99))) {
      if (!seen.has(sh.codigo_turno)) {
        seen.add(sh.codigo_turno);
        unique.push(sh);
      }
    }
    return unique;
  }, [plantShifts]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [activeShift, setActiveShift] = useState<string>(effectiveShifts[0]?.codigo_turno || 'T1');
  const currentShiftObj = useMemo(
    () => effectiveShifts.find((s) => s.codigo_turno === activeShift) || effectiveShifts[0],
    [effectiveShifts, activeShift]
  );
  const [sectionTab, setSectionTab] = useState<'estacion' | 'pilares' | 'indicadores'>('estacion');
  const [isAutoTour, setIsAutoTour] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [bgUrl, setBgUrl] = useState(initialBackgroundUrl || DEFAULT_FLOOR_BG);
  const [customOverrides, setCustomOverrides] = useState<
    Record<string, { badge_title?: string; headline?: string; x_pct?: number; y_pct?: number }>
  >({});

  useEffect(() => {
    if (initialBackgroundUrl) {
      setBgUrl(initialBackgroundUrl);
    }
  }, [initialBackgroundUrl]);

  const hotspotNodes = useMemo<HotspotStationNode[]>(() => {
    return stations.map((st, idx) => {
      const ov = customOverrides[st.id_activo] || {};
      const x =
        ov.x_pct ??
        (typeof st.coord_x === 'number' && st.coord_x > 0
          ? st.coord_x
          : Math.min(86, 16 + (idx % 4) * 21));
      const y =
        ov.y_pct ??
        (typeof st.coord_y === 'number' && st.coord_y > 0
          ? st.coord_y
          : Math.min(80, 28 + Math.floor(idx / 4) * 28));
      return {
        order: idx + 1,
        code: String(idx + 1).padStart(2, '0'),
        id_activo: st.id_activo,
        short_label: st.descripcion,
        badge_title: ov.badge_title || `${st.id_activo} · ${st.area}`,
        headline: ov.headline || `${st.descripcion} (${st.protocolo || 'ANSI/ESD S20.20'})`,
        description: `Planta: ${st.planta} · Área: ${st.area} · Estatus S20.20: ${st.estado_auditoria} · Última telemetría: ${st.ultima_lectura || 'Sin lectura'} · Próxima vigencia: ${st.proxima_auditoria || 'N/A'}`,
        tags: [
          st.id_activo,
          st.protocolo || 'ANSI/ESD S20.20',
          `Estatus: ${st.estado_auditoria}`,
          ...(st.ultima_lectura ? [`Lectura: ${st.ultima_lectura}`] : []),
        ],
        x_pct: x,
        y_pct: y,
        station: st,
      };
    });
  }, [stations, customOverrides]);

  const safeIdx = hotspotNodes.length > 0 ? activeIndex % hotspotNodes.length : 0;
  const current = hotspotNodes[safeIdx] || null;

  useEffect(() => {
    if (!isAutoTour || hotspotNodes.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % hotspotNodes.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [isAutoTour, hotspotNodes.length]);

  const kpis = useMemo(() => {
    const total = stations.length;
    const cumple = stations.filter((s) => s.estado_auditoria === 'CUMPLE').length;
    const falla = stations.filter(
      (s) => s.estado_auditoria === 'FALLA' || s.estado_auditoria === 'VENCIDO'
    ).length;
    const pct = total > 0 ? Math.round((cumple / total) * 100) : 0;
    return { total, cumple, falla, pct };
  }, [stations]);

  const handleViewportClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isEditing || !current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x_pct = Math.min(94, Math.max(6, Number((((e.clientX - rect.left) / rect.width) * 100).toFixed(1))));
    const y_pct = Math.min(88, Math.max(10, Number((((e.clientY - rect.top) / rect.height) * 100).toFixed(1))));
    setCustomOverrides((prev) => ({
      ...prev,
      [current.id_activo]: { ...(prev[current.id_activo] || {}), x_pct, y_pct },
    }));
    toast.info(`Punto #${current.order} reubicado a (${x_pct}%, ${y_pct}%)`);
  };

  const handlePersistEdits = async () => {
    if (current && onSaveCoordinates) {
      await onSaveCoordinates(current.id_activo, current.x_pct, current.y_pct);
    }
    if (onSaveHotspotTheme) {
      await onSaveHotspotTheme(bgUrl);
    }
    toast.success('Configuración de Piso en Vivo guardada en base de datos');
    setIsEditing(false);
  };

  return (
    <Card className="overflow-hidden border-slate-800 shadow-lg bg-[#053b44] text-white">
      {/* 1. BARRA SUPERIOR INDUSTRIAL AZUL CORPORATIVA */}
      <div className="bg-[#1e40af] px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/15">
        <div className="flex items-center gap-2.5 text-xs">
          <span className="px-2 py-0.5 rounded border border-white/40 font-mono font-extrabold tracking-wider uppercase text-[11px]">
            ESD CONTROL
          </span>
          <span className="text-white/40">|</span>
          <span className="font-semibold text-white/95">
            Piso de Producción {plantBadge} · Monitoreo Visual en Vivo
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="px-2 py-0.5 rounded bg-slate-950/35 border border-white/15 font-mono font-bold">
            ISO 13485
          </span>
          <span className="px-2 py-0.5 rounded bg-slate-950/35 border border-white/15 font-mono font-bold hidden sm:inline">
            IPC-A-610 CLASE 3
          </span>

          <div className="inline-flex items-center rounded-lg bg-slate-950/35 p-0.5 border border-white/15 ml-1">
            {effectiveShifts.map((shift) => (
              <button
                key={shift.id_turno}
                type="button"
                title={`${shift.nombre_turno} (${shift.hora_inicio} – ${shift.hora_fin})`}
                onClick={() => setActiveShift(shift.codigo_turno)}
                className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer transition ${
                  activeShift === shift.codigo_turno
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                {shift.codigo_turno}
              </button>
            ))}
          </div>
          {currentShiftObj && (
            <span
              className="hidden xl:inline px-2 py-0.5 rounded bg-slate-950/35 border border-white/15 font-mono text-[10px] text-cyan-200"
              title={
                currentShiftObj.responsable_nombre
                  ? `Responsable: ${currentShiftObj.responsable_nombre}${currentShiftObj.responsable_telefono ? ` · ${currentShiftObj.responsable_telefono}` : ''}${currentShiftObj.responsable_email ? ` · ${currentShiftObj.responsable_email}` : ''}`
                  : undefined
              }
            >
              {currentShiftObj.nombre_turno} · {currentShiftObj.hora_inicio}–{currentShiftObj.hora_fin}
              {currentShiftObj.responsable_nombre ? ` · 👤 ${currentShiftObj.responsable_nombre}` : ''}
            </span>
          )}

          <button
            type="button"
            onClick={() => setIsAutoTour((v) => !v)}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition ${
              isAutoTour
                ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                : 'bg-slate-950/35 border-white/20 text-white hover:bg-white/15'
            }`}
          >
            {isAutoTour ? '⏸ Pausar Tour' : '▶ AutoTour'}
          </button>

          <button
            type="button"
            onClick={() => setIsEditing((v) => !v)}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition ${
              isEditing
                ? 'bg-amber-400 border-amber-300 text-slate-950'
                : 'bg-slate-950/35 border-white/20 text-white hover:bg-white/15'
            }`}
          >
            {isEditing ? '✓ Editando' : '⚙ Editar Puntos'}
          </button>
        </div>
      </div>

      {/* PANEL DESPLEGABLE DE EDICIÓN */}
      {isEditing && current && (
        <div className="px-5 py-3.5 bg-slate-950/90 border-b border-white/10 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-extrabold text-cyan-300 uppercase tracking-wider block">
                Editor Interactivo de Hotspots (#{current.order} · {current.id_activo})
              </span>
              <span className="text-[11px] text-slate-300">
                Haz clic sobre la fotografía inferior para mover el marcador #{current.order} ({current.x_pct}%, {current.y_pct}%).
              </span>
            </div>
            <button
              type="button"
              onClick={handlePersistEdits}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold cursor-pointer"
            >
              Guardar Cambios en BD
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[10px] font-bold text-slate-300 mb-1">Insignia de Estación</label>
              <input
                type="text"
                value={current.badge_title}
                onChange={(e) =>
                  setCustomOverrides((prev) => ({
                    ...prev,
                    [current.id_activo]: { ...(prev[current.id_activo] || {}), badge_title: e.target.value },
                  }))
                }
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-300 mb-1">Encabezado Principal</label>
              <input
                type="text"
                value={current.headline}
                onChange={(e) =>
                  setCustomOverrides((prev) => ({
                    ...prev,
                    [current.id_activo]: { ...(prev[current.id_activo] || {}), headline: e.target.value },
                  }))
                }
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-300 mb-1">URL Fotografía de Piso</label>
              <input
                type="text"
                value={bgUrl}
                onChange={(e) => setBgUrl(e.target.value)}
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white font-mono text-xs"
              />
            </div>
          </div>
        </div>
      )}

      {/* 2. HERO QUALITY OPERATIONS + TARJETA SINCRONIZADA MASTER-DETAIL */}
      <div className="p-5 sm:p-6 space-y-5 bg-gradient-to-b from-[#06414b] to-[#05343c]">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-20 h-20 rounded-full border-2 border-dashed border-cyan-300/60 bg-cyan-950/60 flex items-center justify-center shrink-0">
            <div className="w-16 h-16 rounded-full bg-cyan-100 text-slate-900 flex flex-col items-center justify-center shadow">
              <BrandIcon name="cpu" size={20} className="text-sky-700" />
              <span className="text-[9px] font-mono font-extrabold text-rose-600 mt-0.5">QA · ESD</span>
            </div>
          </div>
          <div className="space-y-1.5">
            <h2 className="text-2xl font-black tracking-tight uppercase leading-none">QUALITY OPERATIONS</h2>
            <div>
              <span className="inline-block px-3 py-0.5 rounded-md bg-[#c8102e] text-white font-black text-base tracking-wide uppercase shadow-sm">
                {plantBadge}
              </span>
            </div>
            <p className="text-xs text-cyan-100/85 max-w-2xl">
              Aseguramiento de calidad en piso de producción, trazabilidad ANSI/ESD S20.20 y cultura Zero Defects en manufactura electrónica.
            </p>
          </div>
        </div>

        {/* TARJETA MAESTRA CON 3 PESTAÑAS INTERNAS */}
        <div className="rounded-xl bg-slate-950/60 border border-cyan-400/20 overflow-hidden shadow-lg">
          <div className="grid grid-cols-3 border-b border-white/10 bg-black/25 text-xs font-bold">
            <button
              type="button"
              onClick={() => setSectionTab('estacion')}
              className={`py-2.5 px-3 text-center transition border-b-2 cursor-pointer ${
                sectionTab === 'estacion'
                  ? 'text-white bg-rose-950/40 border-rose-500 font-extrabold'
                  : 'text-slate-400 hover:text-white border-transparent'
              }`}
            >
              Estación en Piso (1–{hotspotNodes.length})
            </button>
            <button
              type="button"
              onClick={() => setSectionTab('pilares')}
              className={`py-2.5 px-3 text-center transition border-b-2 cursor-pointer ${
                sectionTab === 'pilares'
                  ? 'text-white bg-rose-950/40 border-rose-500 font-extrabold'
                  : 'text-slate-400 hover:text-white border-transparent'
              }`}
            >
              Checklist 5 Pilares QA
            </button>
            <button
              type="button"
              onClick={() => setSectionTab('indicadores')}
              className={`py-2.5 px-3 text-center transition border-b-2 cursor-pointer ${
                sectionTab === 'indicadores'
                  ? 'text-white bg-rose-950/40 border-rose-500 font-extrabold'
                  : 'text-slate-400 hover:text-white border-transparent'
              }`}
            >
              Indicadores de Turno ({activeShift})
            </button>
          </div>

          {sectionTab === 'estacion' && current && (
            <div className="p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-3 py-1 rounded bg-[#c8102e] text-white font-mono text-xs font-extrabold tracking-wider uppercase inline-flex items-center gap-1.5">
                    <EsdAssetIcon tipoActivo={current.station.tipo_activo} descripcion={current.station.descripcion} size={14} />
                    <span>{current.badge_title}</span>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-cyan-950/80 border border-cyan-400/30 text-cyan-200 text-[10px] font-bold">
                    {getEsdAssetCategoryMeta(current.station.tipo_activo, current.station.descripcion).label}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAutoTour(false);
                      setActiveIndex((prev) => (prev - 1 + hotspotNodes.length) % hotspotNodes.length);
                    }}
                    className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/15 text-white text-xs font-bold cursor-pointer"
                  >
                    ◀
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAutoTour(false);
                      setActiveIndex((prev) => (prev + 1) % hotspotNodes.length);
                    }}
                    className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/15 text-white text-xs font-bold cursor-pointer"
                  >
                    ▶
                  </button>
                </div>
              </div>

              <h3 className="text-lg font-extrabold text-white">{current.headline}</h3>
              <p className="text-xs text-slate-300 leading-relaxed max-w-3xl">{current.description}</p>

              <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {current.tags.map((tg, i) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 rounded-md bg-cyan-950/80 border border-cyan-400/30 text-cyan-100 text-[11px] font-bold"
                    >
                      {tg}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenStation(current.station)}
                  className="px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-extrabold cursor-pointer"
                >
                  Abrir Expediente ESD →
                </button>
              </div>
            </div>
          )}

          {sectionTab === 'pilares' && (
            <div className="p-4 space-y-2">
              {hotspotNodes.map((node, idx) => {
                const isOk = node.station.estado_auditoria === 'CUMPLE';
                return (
                  <button
                    key={node.id_activo}
                    type="button"
                    onClick={() => {
                      setActiveIndex(idx);
                      setSectionTab('estacion');
                    }}
                    className={`w-full text-left p-3 rounded-lg border flex items-center justify-between gap-3 transition cursor-pointer ${
                      safeIdx === idx
                        ? 'bg-cyan-950/70 border-cyan-400/50 text-white'
                        : 'bg-black/25 border-white/10 text-slate-300 hover:bg-black/40'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-full font-mono text-xs font-extrabold flex items-center justify-center shrink-0 text-white ${
                          safeIdx === idx ? 'bg-cyan-600' : 'bg-[#c8102e]'
                        }`}
                      >
                        {node.order}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-white truncate">{node.badge_title}</p>
                        <p className="text-[11px] text-slate-400 truncate">{node.headline}</p>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border shrink-0 ${
                        isOk
                          ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                          : 'bg-rose-500/20 border-rose-400/40 text-rose-300'
                      }`}
                    >
                      {isOk ? `VERIFICADO ${activeShift}` : node.station.estado_auditoria}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {sectionTab === 'indicadores' && (
            <div className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-lg bg-black/30 border border-white/10">
                <span className="text-[10px] font-mono uppercase text-slate-400 block">
                  TURNO ACTIVO {activeShift} · CUMPLIMIENTO
                </span>
                <p className="text-2xl font-black text-emerald-400 tabular-nums mt-1">{kpis.pct}%</p>
                <span className="text-[11px] text-slate-300">Meta Zero Defects (ISO 13485)</span>
              </div>
              <div className="p-3.5 rounded-lg bg-black/30 border border-white/10">
                <span className="text-[10px] font-mono uppercase text-slate-400 block">
                  ESTACIONES EN NORMA
                </span>
                <p className="text-2xl font-black text-cyan-300 tabular-nums mt-1">
                  {kpis.cumple} / {kpis.total}
                </p>
                <span className="text-[11px] text-slate-300">Monitoreo ANSI/ESD S20.20</span>
              </div>
              <div className="p-3.5 rounded-lg bg-black/30 border border-white/10">
                <span className="text-[10px] font-mono uppercase text-slate-400 block">
                  INCIDENTES ANDON / CAPA
                </span>
                <p className={`text-2xl font-black tabular-nums mt-1 ${kpis.falla > 0 ? 'text-rose-400' : 'text-white'}`}>
                  {kpis.falla}
                </p>
                <span className="text-[11px] text-slate-300">Respuesta inmediata QE / QT</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. VISOR DE PISO DE PRODUCCIÓN CON MARCADORES PULSANTES + DOCK INFERIOR */}
      <div
        onClick={handleViewportClick}
        className={`relative w-full h-[420px] sm:h-[460px] bg-slate-950 overflow-hidden select-none border-t border-white/15 ${
          isEditing ? 'cursor-crosshair' : ''
        }`}
        style={{
          backgroundImage: `radial-gradient(circle at 20% 20%, rgba(14,116,144,0.35), rgba(2,6,23,0.95)), url("${bgUrl}")`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/40 via-cyan-950/25 to-slate-950/80 pointer-events-none" />

        <div className="absolute top-3.5 right-3.5 z-10 px-3 py-1.5 rounded-full bg-slate-950/85 border border-white/15 text-white text-xs font-bold flex items-center gap-2 shadow-lg">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span>
            Piso de Producción {plantBadge} · Selecciona un punto (1–{hotspotNodes.length})
          </span>
        </div>

        {/* Marcadores Interactivos Numerados */}
        {hotspotNodes.map((spot, idx) => {
          const isSelected = safeIdx === idx;
          const tone =
            spot.station.estado_auditoria === 'CUMPLE'
              ? 'bg-emerald-600 border-emerald-200'
              : spot.station.estado_auditoria === 'POR_VENCER'
                ? 'bg-amber-500 border-amber-200 text-slate-950'
                : 'bg-rose-600 border-rose-200';
          return (
            <button
              key={spot.id_activo}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsAutoTour(false);
                setActiveIndex(idx);
              }}
              style={{ left: `${spot.x_pct}%`, top: `${spot.y_pct}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-20 group cursor-pointer focus:outline-none"
            >
              {isSelected && (
                <span className="absolute inset-0 -m-2 rounded-full border-2 border-cyan-300 animate-ping opacity-70 pointer-events-none" />
              )}
              <span
                className={`relative w-10 h-10 rounded-full border-2 font-mono text-sm font-black flex items-center justify-center shadow-xl transition-transform ${
                  isSelected ? 'scale-125 bg-cyan-500 border-white text-slate-950' : `${tone} text-white hover:scale-110`
                }`}
              >
                {spot.order}
              </span>
              <span className="mt-1.5 block px-2 py-0.5 rounded bg-slate-950/90 border border-white/15 text-[10px] font-bold text-white whitespace-nowrap shadow">
                {spot.id_activo} · {spot.short_label}
              </span>
            </button>
          );
        })}

        {/* Dock Inferior Sincronizado */}
        {hotspotNodes.length > 0 && (
          <div className="absolute bottom-3 left-3 right-3 z-20 flex items-center gap-2 overflow-x-auto pb-1">
            {hotspotNodes.map((spot, idx) => (
              <button
                key={`dock-${spot.id_activo}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsAutoTour(false);
                  setActiveIndex(idx);
                }}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap transition cursor-pointer flex items-center gap-2 ${
                  safeIdx === idx
                    ? 'bg-cyan-500 text-slate-950 border-white shadow-lg'
                    : 'bg-slate-950/85 text-slate-200 border-white/15 hover:bg-slate-900'
                }`}
              >
                <span className="font-mono font-black">{spot.code}</span>
                <span>{spot.short_label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
};
