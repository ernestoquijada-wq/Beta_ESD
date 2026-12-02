import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  BrandIcon,
  Card,
  KpiGrid,
  MetricCard,
} from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect, type EnterpriseSelectOption } from '../../shared/ui/EnterpriseSelect';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import type {
  RtlsAssetTagDto,
  RtlsGatewayDto,
  RtlsGatewayRole,
  RtlsLiveSnapshotDto,
  RtlsSimulationActionPayload,
  RtlsTechnology,
  RtlsTrackingStatus,
  RtlsVendorProfile,
  WorkspaceAreaCatalogItem,
  WorkspacePlantCatalogItem,
} from '../../core/types/domain';
import {
  RTLS_VENDOR_CATALOG,
  getVendorMetadata,
} from '../../../../src/domain/services/RtlsTelemetryService';
import { RtlsPlugAndPlayConnectDrawer } from './components/RtlsPlugAndPlayConnectDrawer';
import { RtlsCompatibleHardwareGuideDrawer } from './components/RtlsCompatibleHardwareGuideDrawer';

export interface RtlsHardwareConfigPanelProps {
  plants?: WorkspacePlantCatalogItem[];
  areas?: WorkspaceAreaCatalogItem[];
  assets?: Array<{
    id_activo: string;
    descripcion: string;
    id_planta?: string;
    id_area?: string;
    tipo_activo?: string;
  }>;
  onRtlsChanged?: () => Promise<void> | void;
}

const VENDOR_OPTIONS: EnterpriseSelectOption[] = RTLS_VENDOR_CATALOG.map((v) => ({
  value: v.vendor,
  label: v.label,
  description: v.description,
  badge: v.defaultTech === 'RFID_UHF' ? 'RFID' : v.defaultTech,
  badgeTone: v.defaultTech === 'RFID_UHF' ? 'blue' : v.defaultTech === 'BLE' ? 'emerald' : 'slate',
}));

const TECH_OPTIONS: EnterpriseSelectOption[] = [
  { value: 'RFID_UHF', label: 'RFID UHF (Pasivo EPC-96)', description: 'Portales de acceso EPA sin batería en tag', badge: 'RFID', badgeTone: 'blue' },
  { value: 'BLE', label: 'Bluetooth Low Energy (BLE)', description: 'Beacons activos por zona con reporte de batería', badge: 'BLE', badgeTone: 'emerald' },
  { value: 'UWB', label: 'Ultra-Wideband (UWB)', description: 'Localización de alta precisión (< 30 cm)', badge: 'UWB', badgeTone: 'slate' },
];

const ROLE_OPTIONS: EnterpriseSelectOption[] = [
  { value: 'PORTAL_ACCESO_EPA', label: 'Portal de Acceso EPA (Cruce Entrada/Salida)', description: 'Dispara alerta de geocerca al cruzar salida no autorizada', badge: 'PORTAL', badgeTone: 'rose' },
  { value: 'ZONA_READER', label: 'Lector de Techo / Zona (BLE / RFID)', description: 'Detecta presencia continua dentro del cuadrante', badge: 'ZONA', badgeTone: 'blue' },
  { value: 'ANCLA_UWB', label: 'Ancla UWB de Triangulación', description: 'Calcula coordenadas X/Y precisas en piso', badge: 'ANCLA', badgeTone: 'emerald' },
];

const STATUS_BADGE: Record<RtlsTrackingStatus, { label: string; className: string }> = {
  EN_ZONA: { label: 'EN ZONA EPA', className: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  ALERTA_GEOCERCA: { label: '🚨 ALERTA GEOCERCA', className: 'bg-rose-100 text-rose-800 border-rose-300 animate-pulse' },
  BATERIA_BAJA: { label: '🪫 BATERÍA BAJA (<15%)', className: 'bg-amber-50 text-amber-800 border-amber-200' },
  SIN_SENAL: { label: '📡 SIN SEÑAL', className: 'bg-slate-200 text-slate-700 border-slate-300' },
};

const TECH_BADGE: Record<RtlsTechnology, string> = {
  RFID_UHF: 'bg-violet-50 text-violet-800 border-violet-200',
  BLE: 'bg-sky-50 text-sky-800 border-sky-200',
  UWB: 'bg-indigo-50 text-indigo-800 border-indigo-200',
};

export const RtlsHardwareConfigPanel: React.FC<RtlsHardwareConfigPanelProps> = ({
  plants = [],
  areas = [],
  assets = [],
  onRtlsChanged,
}) => {
  const { repositories, workspaceCatalogs } = useEnterpriseContext();
  const effectivePlants = plants.length > 0 ? plants : workspaceCatalogs.plantas || [];
  const effectiveAreas = areas.length > 0 ? areas : workspaceCatalogs.areas || [];

  const [snapshot, setSnapshot] = useState<RtlsLiveSnapshotDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<'simulator' | 'tags' | 'gateways' | 'events'>('simulator');

  // Formulario Gateway
  const [gwNombre, setGwNombre] = useState('');
  const [gwVendor, setGwVendor] = useState<RtlsVendorProfile>('ZEBRA_FX');
  const [gwTech, setGwTech] = useState<RtlsTechnology>('RFID_UHF');
  const [gwRole, setGwRole] = useState<RtlsGatewayRole>('PORTAL_ACCESO_EPA');
  const [gwPlanta, setGwPlanta] = useState(effectivePlants[0]?.id_planta || 'PLT-AZT-01');
  const [gwArea, setGwArea] = useState(effectiveAreas[0]?.id_area || '');
  const [gwX, setGwX] = useState('85');
  const [gwY, setGwY] = useState('22');
  const [issuedGatewayKey, setIssuedGatewayKey] = useState<string | null>(null);
  const [savingGw, setSavingGw] = useState(false);

  // Modales Plug & Play y Guía de Hardware Compatible
  const [connectDrawerGateway, setConnectDrawerGateway] = useState<RtlsGatewayDto | null>(null);
  const [hardwareGuideOpen, setHardwareGuideOpen] = useState(false);

  // Formulario Tag
  const [tagAssetId, setTagAssetId] = useState(assets[0]?.id_activo || 'ESD-0005');
  const [tagMac, setTagMac] = useState('');
  const [tagTech, setTagTech] = useState<RtlsTechnology>('RFID_UHF');
  const [tagZoneId, setTagZoneId] = useState(effectiveAreas[0]?.id_area || '');
  const [tagAllowExit, setTagAllowExit] = useState<'NO' | 'SI'>('NO');
  const [savingTag, setSavingTag] = useState(false);

  // Simulador
  const [simAssetId, setSimAssetId] = useState('ESD-0005');
  const [simulating, setSimulating] = useState(false);

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    try {
      const res = await repositories.rtls.getLiveSnapshot();
      if (res?.success) {
        setSnapshot(res);
        if (res.tags.length > 0 && !res.tags.some((t) => t.id_activo === simAssetId)) {
          setSimAssetId(res.tags[0].id_activo);
        }
      }
    } catch (err: unknown) {
      toast.error('No se pudo cargar el estado RTLS', {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setLoading(false);
    }
  }, [repositories, simAssetId]);

  useEffect(() => {
    loadSnapshot();
  }, [loadSnapshot]);

  const plantOptions = useMemo<EnterpriseSelectOption[]>(
    () =>
      effectivePlants.map((p) => ({
        value: p.id_planta,
        label: p.nombre_planta || p.id_planta,
        meta: p.id_planta,
      })),
    [effectivePlants]
  );

  const areaOptions = useMemo<EnterpriseSelectOption[]>(
    () => [
      { value: '', label: 'Acceso General / Sin área fija', badge: 'ALL', badgeTone: 'slate' },
      ...effectiveAreas.map((a) => ({
        value: a.id_area,
        label: a.nombre_area || a.id_area,
        meta: a.id_area,
      })),
    ],
    [effectiveAreas]
  );

  const assetOptions = useMemo<EnterpriseSelectOption[]>(() => {
    if (assets.length > 0) {
      return assets.map((a) => ({
        value: a.id_activo,
        label: `${a.id_activo} · ${a.descripcion}`,
        meta: a.tipo_activo || 'ESD',
      }));
    }
    return (snapshot?.tags || []).map((t) => ({
      value: t.id_activo,
      label: `${t.id_activo} · ${t.descripcion_activo || t.id_activo}`,
      meta: t.tecnologia,
    }));
  }, [assets, snapshot?.tags]);

  const taggedAssetOptions = useMemo<EnterpriseSelectOption[]>(
    () =>
      (snapshot?.tags || []).map((t) => ({
        value: t.id_activo,
        label: `${t.id_activo} · ${t.descripcion_activo || t.id_activo}`,
        description: `${t.tag_mac_epc} · Zona: ${t.geofence_zone_name || 'Sin restricción'}`,
        badge: t.tecnologia,
        badgeTone: t.alerta_geofence ? 'rose' : 'blue',
      })),
    [snapshot?.tags]
  );

  const handleCreateGateway = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gwNombre.trim()) return;
    setSavingGw(true);
    setIssuedGatewayKey(null);
    try {
      const res = await repositories.rtls.saveGateway({
        nombre: gwNombre.trim(),
        fabricante: gwVendor,
        tecnologia: gwTech,
        rol_fisico: gwRole,
        id_planta: gwPlanta || effectivePlants[0]?.id_planta || 'PLT-AZT-01',
        id_area: gwArea || null,
        x_pct: Number(gwX) || 50,
        y_pct: Number(gwY) || 50,
      });
      if (res?.success && res.gateway) {
        const freshKey = res.issued_api_key || null;
        setIssuedGatewayKey(freshKey);
        setConnectDrawerGateway(res.gateway);
        toast.success(`Gateway ${res.gateway.id_gateway} registrado · Abre las instrucciones Plug & Play`);
        setGwNombre('');
        await loadSnapshot();
        await onRtlsChanged?.();
      } else {
        throw new Error(res?.error || 'No se pudo registrar el gateway.');
      }
    } catch (err: unknown) {
      toast.error('Error al guardar Gateway RTLS', {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSavingGw(false);
    }
  };

  const handleSaveTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tagAssetId || !tagMac.trim()) {
      toast.error('Selecciona el activo e ingresa el código MAC BLE / EPC RFID / EUI UWB.');
      return;
    }
    setSavingTag(true);
    try {
      const res = await repositories.rtls.saveAssetTag({
        id_activo: tagAssetId,
        tag_mac_epc: tagMac.trim().toUpperCase(),
        tecnologia: tagTech,
        geofence_zone_id: tagZoneId || null,
        permite_salida_zona: tagAllowExit === 'SI',
      });
      if (res?.success) {
        toast.success(`Tag ${tagMac.toUpperCase()} vinculado a ${tagAssetId}`);
        setTagMac('');
        await loadSnapshot();
        await onRtlsChanged?.();
      } else {
        throw new Error(res?.error || 'No se pudo vincular el tag.');
      }
    } catch (err: unknown) {
      toast.error('Error al vincular Tag RTLS', {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSavingTag(false);
    }
  };

  const runSimulation = async (scenario: RtlsSimulationActionPayload['scenario']) => {
    if (!simAssetId) {
      toast.warning('Vincula primero al menos un tag RTLS para ejecutar el simulador.');
      return;
    }
    setSimulating(true);
    try {
      const res = await repositories.rtls.simulateTelemetry({
        scenario,
        id_activo: simAssetId,
      });
      if (res?.success) {
        const msg = res.event?.mensaje || `Escenario ${scenario} ejecutado sobre ${simAssetId}`;
        if (scenario === 'PORTAL_EXIT_BREACH') {
          toast.error(msg);
        } else if (scenario === 'LOW_BATTERY' || scenario === 'SIGNAL_LOST') {
          toast.warning(msg);
        } else {
          toast.success(msg);
        }
        await loadSnapshot();
        await onRtlsChanged?.();
      } else {
        throw new Error(res?.error || 'No se pudo simular la telemetría.');
      }
    } catch (err: unknown) {
      toast.error('Error en Simulador RTLS', {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSimulating(false);
    }
  };

  const handleAcknowledge = async (tag: RtlsAssetTagDto) => {
    const res = await repositories.rtls.acknowledgeAlert(tag.id_tag);
    if (res?.success) {
      toast.success(`Alerta de geocerca atendida · ${tag.id_activo} devuelto a EN_ZONA`);
      await loadSnapshot();
      await onRtlsChanged?.();
    }
  };

  const summary = snapshot?.summary || {
    online_gateways: 0,
    total_gateways: 0,
    tracked_assets: 0,
    geofence_alerts: 0,
    low_battery_tags: 0,
    signal_lost_tags: 0,
  };

  return (
    <div className="space-y-4">
      <KpiGrid count={4}>
        <MetricCard
          label="Gateways / Portales"
          value={`${summary.online_gateways}/${summary.total_gateways}`}
          subtitle="RFID UHF · BLE · UWB en línea"
          icon="network"
          statusColor="blue"
        />
        <MetricCard
          label="Activos Etiquetados"
          value={summary.tracked_assets}
          subtitle="Con rastreo en vivo"
          icon="tag"
          statusColor="emerald"
        />
        <MetricCard
          label="Alertas Geocerca"
          value={summary.geofence_alerts}
          subtitle="Salidas no autorizadas EPA"
          icon="alert"
          statusColor={summary.geofence_alerts > 0 ? 'rose' : 'emerald'}
        />
        <MetricCard
          label="Batería / Sin Señal"
          value={`${summary.low_battery_tags} / ${summary.signal_lost_tags}`}
          subtitle="Tags <15% o silencio >15m"
          icon="zap"
          statusColor={summary.low_battery_tags + summary.signal_lost_tags > 0 ? 'amber' : 'slate'}
        />
      </KpiGrid>

      {/* Sub-navegación RTLS */}
      <Card className="p-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'simulator', label: 'Simulador RTLS en Vivo' },
              { id: 'tags', label: `Tags Vinculados (${snapshot?.tags.length || 0})` },
              { id: 'gateways', label: `Gateways & Portales (${snapshot?.gateways.length || 0})` },
              { id: 'events', label: `Stream Telemetría (${snapshot?.recent_events.length || 0})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                subTab === t.id
                  ? 'bg-[var(--token-brand-primary)] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 px-1">
          <button
            type="button"
            onClick={() => setHardwareGuideOpen(true)}
            className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-extrabold cursor-pointer transition-colors"
          >
            💡 ¿No tienes hardware? Ver Kits Compatibles
          </button>
          <button
            type="button"
            onClick={loadSnapshot}
            className="px-2.5 py-1.5 rounded-lg border border-[var(--token-border-strong)] bg-white text-[var(--token-text-primary)] text-xs font-semibold cursor-pointer"
          >
            ↻ Actualizar
          </button>
        </div>
      </Card>

      {loading && !snapshot ? (
        <Card className="p-6 text-center text-xs text-[var(--token-text-muted)]">
          Sincronizando infraestructura RTLS (RFID UHF / BLE / UWB)...
        </Card>
      ) : (
        <>
          {/* TAB 1: SIMULADOR DE TELEMETRÍA EN VIVO */}
          {subTab === 'simulator' && (
            <div className="space-y-4">
              <Card className="p-4 space-y-3 border-indigo-200 bg-indigo-50/30">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-indigo-950">
                      Simulador de Movimiento y Cruce de Portal RFID (Sin Hardware Físico)
                    </h3>
                    <p className="text-[11px] text-[var(--token-text-secondary)]">
                      Dispara ráfagas reales sobre el motor de geocercas y webhooks (`rtls.geofence_breach`) y observa el movimiento instantáneo en el **Plano CAD 2D/3D → Capa RTLS en Vivo**.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Activo Etiquetado Objetivo
                    </label>
                    <EnterpriseSelect
                      searchable
                      value={simAssetId}
                      onChange={(v) => setSimAssetId(v)}
                      options={taggedAssetOptions}
                      placeholder="Selecciona un activo etiquetado..."
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={simulating}
                      onClick={() => runSimulation('MOVE_INSIDE_ZONE')}
                      className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      📍 Mover en Zona
                    </button>
                    <button
                      type="button"
                      disabled={simulating}
                      onClick={() => runSimulation('PORTAL_EXIT_BREACH')}
                      className="px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      🚨 Cruzar Portal RFID (Alerta)
                    </button>
                    <button
                      type="button"
                      disabled={simulating}
                      onClick={() => runSimulation('LOW_BATTERY')}
                      className="px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      🪫 Batería &lt;15%
                    </button>
                    <button
                      type="button"
                      disabled={simulating}
                      onClick={() => runSimulation('SIGNAL_LOST')}
                      className="px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      📡 Sin Señal
                    </button>
                    <button
                      type="button"
                      disabled={simulating}
                      onClick={() => runSimulation('RETURN_TO_ZONE')}
                      className="px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      ✅ Retornar a EPA
                    </button>
                  </div>
                </div>
              </Card>

              {/* Estado en vivo de los tags */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {(snapshot?.tags || []).map((tag) => (
                  <Card
                    key={tag.id_tag}
                    className={`p-3.5 space-y-2 ${
                      tag.alerta_geofence ? 'border-rose-300 bg-rose-50/40' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-extrabold text-[var(--token-brand-primary)]">
                            {tag.id_activo}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${TECH_BADGE[tag.tecnologia]}`}>
                            {tag.tecnologia}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-[var(--token-text-primary)] mt-0.5">
                          {tag.descripcion_activo}
                        </p>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold shrink-0 ${STATUS_BADGE[tag.tracking_status].className}`}>
                        {STATUS_BADGE[tag.tracking_status].label}
                      </span>
                    </div>

                    <div className="text-[11px] font-mono text-[var(--token-text-secondary)] space-y-0.5">
                      <div>Tag: {tag.tag_mac_epc}</div>
                      <div>
                        Posición: ({tag.live_x ?? '-'}%, {tag.live_y ?? '-'}%) · RSSI:{' '}
                        {tag.ultimo_rssi_dbm ?? '-'} dBm
                      </div>
                      <div>
                        Batería: {tag.bateria_pct !== null ? `${tag.bateria_pct}%` : 'Pasivo (RFID)'} ·
                        Geocerca: {tag.permite_salida_zona ? 'Libre' : tag.geofence_zone_name}
                      </div>
                    </div>

                    {tag.alerta_geofence && (
                      <button
                        type="button"
                        onClick={() => handleAcknowledge(tag)}
                        className="w-full py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Atender Alerta y Confirmar Retorno a EPA
                      </button>
                    )}
                  </Card>
                ))}
              </div>
            </div>
          )}

          {/* TAB 2: VINCULACIÓN DE TAGS */}
          {subTab === 'tags' && (
            <div className="space-y-4">
              <Card className="p-4 space-y-3">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--token-text-primary)]">
                  Vincular Tag BLE / RFID UHF / UWB a Activo ESD
                </h3>
                <form onSubmit={handleSaveTag} className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Activo ESD *</label>
                    <EnterpriseSelect
                      searchable
                      value={tagAssetId}
                      onChange={setTagAssetId}
                      options={assetOptions}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Código MAC / EPC-96 / EUI-64 *
                    </label>
                    <input
                      type="text"
                      required
                      value={tagMac}
                      onChange={(e) => setTagMac(e.target.value)}
                      placeholder="Ej. EPC:3034257BF7194E4000001A99"
                      className="w-full rounded-lg border border-[var(--token-border-strong)] bg-white px-3 py-2 font-mono text-xs uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Tecnología</label>
                    <EnterpriseSelect
                      value={tagTech}
                      onChange={(v) => setTagTech(v as RtlsTechnology)}
                      options={TECH_OPTIONS}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Zona EPA de Geocerca</label>
                    <EnterpriseSelect
                      searchable
                      value={tagZoneId}
                      onChange={setTagZoneId}
                      options={areaOptions}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      ¿Permitir salida de zona EPA?
                    </label>
                    <EnterpriseSelect
                      value={tagAllowExit}
                      onChange={(v) => setTagAllowExit(v as 'NO' | 'SI')}
                      options={[
                        { value: 'NO', label: 'NO — Alertar al cruzar portal RFID', badge: 'BLOQUEO', badgeTone: 'rose' },
                        { value: 'SI', label: 'SÍ — Tránsito libre entre áreas', badge: 'LIBRE', badgeTone: 'emerald' },
                      ]}
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      disabled={savingTag}
                      className="w-full py-2 rounded-lg bg-[var(--token-brand-primary)] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {savingTag ? 'Vinculando...' : '+ Vincular Tag al Activo'}
                    </button>
                  </div>
                </form>
              </Card>

              <Card className="divide-y divide-[var(--token-border-subtle)] overflow-hidden">
                {(snapshot?.tags || []).map((t) => (
                  <div key={t.id_tag} className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-extrabold text-[var(--token-brand-primary)]">{t.id_activo}</span>
                        <span className="font-bold text-[var(--token-text-primary)]">{t.descripcion_activo}</span>
                        <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${TECH_BADGE[t.tecnologia]}`}>
                          {t.tecnologia}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${STATUS_BADGE[t.tracking_status].className}`}>
                          {STATUS_BADGE[t.tracking_status].label}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-[var(--token-text-muted)]">
                        {t.tag_mac_epc} · Geocerca: {t.geofence_zone_name} · Salida:{' '}
                        {t.permite_salida_zona ? 'Permitida' : 'Restringida'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await repositories.rtls.deleteAssetTag(t.id_tag);
                        toast.success(`Tag ${t.tag_mac_epc} desvinculado`);
                        await loadSnapshot();
                        await onRtlsChanged?.();
                      }}
                      className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold cursor-pointer"
                    >
                      Desvincular
                    </button>
                  </div>
                ))}
              </Card>
            </div>
          )}

          {/* TAB 3: GATEWAYS Y PORTALES */}
          {subTab === 'gateways' && (
            <div className="space-y-4">
              <Card className="p-4 space-y-3">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--token-text-primary)]">
                  Registrar Lector BLE / Portal RFID UHF / Ancla UWB
                </h3>
                <form onSubmit={handleCreateGateway} className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Nombre del Gateway *</label>
                    <input
                      type="text"
                      required
                      value={gwNombre}
                      onChange={(e) => setGwNombre(e.target.value)}
                      placeholder="Ej. Portal RFID Puerta Embarques"
                      className="w-full rounded-lg border border-[var(--token-border-strong)] bg-white px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Fabricante / Formato de Antena
                    </label>
                    <EnterpriseSelect
                      searchable
                      value={gwVendor}
                      onChange={(v) => {
                        const nextVendor = v as RtlsVendorProfile;
                        setGwVendor(nextVendor);
                        const meta = getVendorMetadata(nextVendor);
                        setGwTech(meta.defaultTech);
                        setGwRole(meta.defaultRole);
                      }}
                      options={VENDOR_OPTIONS}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Tecnología</label>
                    <EnterpriseSelect
                      value={gwTech}
                      onChange={(v) => setGwTech(v as RtlsTechnology)}
                      options={TECH_OPTIONS}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Rol Físico</label>
                    <EnterpriseSelect
                      value={gwRole}
                      onChange={(v) => setGwRole(v as RtlsGatewayRole)}
                      options={ROLE_OPTIONS}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Planta</label>
                    <EnterpriseSelect
                      value={gwPlanta}
                      onChange={setGwPlanta}
                      options={plantOptions}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Zona EPA Vinculada</label>
                    <EnterpriseSelect
                      searchable
                      value={gwArea}
                      onChange={setGwArea}
                      options={areaOptions}
                    />
                  </div>
                  <div className="md:col-span-3 grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">Ubicación X (%)</label>
                      <input
                        type="number"
                        min={2}
                        max={98}
                        value={gwX}
                        onChange={(e) => setGwX(e.target.value)}
                        className="w-full rounded-lg border border-[var(--token-border-strong)] px-2.5 py-2 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">Ubicación Y (%)</label>
                      <input
                        type="number"
                        min={2}
                        max={98}
                        value={gwY}
                        onChange={(e) => setGwY(e.target.value)}
                        className="w-full rounded-lg border border-[var(--token-border-strong)] px-2.5 py-2 font-mono text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        disabled={savingGw}
                        className="w-full py-2 rounded-lg bg-[var(--token-brand-primary)] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {savingGw ? 'Registrando...' : '+ Alta y Mostrar Instrucciones Plug & Play'}
                      </button>
                    </div>
                  </div>
                </form>

                {issuedGatewayKey && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs space-y-1">
                    <div className="font-extrabold text-emerald-900">
                      🔑 Llave X-Gateway-Key emitida (guárdala ahora, solo se muestra una vez):
                    </div>
                    <code className="block rounded bg-white border border-emerald-200 px-2.5 py-1.5 font-mono text-[11px] text-emerald-900 select-all">
                      {issuedGatewayKey}
                    </code>
                  </div>
                )}
              </Card>

              <Card className="divide-y divide-[var(--token-border-subtle)] overflow-hidden">
                {(snapshot?.gateways || []).map((gw) => {
                  const vMeta = getVendorMetadata(gw.fabricante);
                  return (
                    <div key={gw.id_gateway} className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-500" />
                          <span className="font-bold text-[var(--token-text-primary)]">{gw.nombre}</span>
                          <span className="font-mono text-[11px] text-[var(--token-brand-primary)]">{gw.id_gateway}</span>
                          <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 text-[10px] font-bold">
                            {vMeta.shortLabel}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${TECH_BADGE[gw.tecnologia]}`}>
                            {gw.tecnologia}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                            {gw.rol_fisico}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-[var(--token-text-muted)]">
                          Coords: ({gw.x_pct}%, {gw.y_pct}%) · Área: {gw.nombre_area || 'Acceso General'} · Key:{' '}
                          {gw.api_key_masked || 'gw_••••'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setIssuedGatewayKey(null);
                            setConnectDrawerGateway(gw);
                          }}
                          className="px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-[11px] font-bold cursor-pointer"
                        >
                          🔌 Conectar Antena
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await repositories.rtls.deleteGateway(gw.id_gateway);
                            toast.success(`Gateway ${gw.id_gateway} eliminado`);
                            await loadSnapshot();
                            await onRtlsChanged?.();
                          }}
                          className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold cursor-pointer"
                        >
                          Eliminar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </Card>
            </div>
          )}

          {/* TAB 4: STREAM DE TELEMETRÍA */}
          {subTab === 'events' && (
            <Card className="divide-y divide-[var(--token-border-subtle)] overflow-hidden">
              {(snapshot?.recent_events || []).length === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--token-text-muted)]">
                  Sin eventos RTLS registrados todavía. Usa el Simulador para probar lecturas en vivo.
                </div>
              ) : (
                (snapshot?.recent_events || []).map((ev) => (
                  <div key={ev.id_event} className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            ev.event_type === 'PORTAL_EXIT_ALERT' || ev.event_type === 'GEOFENCE_BREACH'
                              ? 'bg-rose-50 text-rose-800 border-rose-200'
                              : ev.event_type === 'LOW_BATTERY' || ev.event_type === 'SIGNAL_LOST'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          }`}
                        >
                          {ev.event_type}
                        </span>
                        <span className="font-mono font-bold text-[var(--token-brand-primary)]">{ev.id_activo}</span>
                        <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${TECH_BADGE[ev.tecnologia]}`}>
                          {ev.tecnologia}
                        </span>
                        <span className="text-[11px] text-[var(--token-text-muted)]">{ev.gateway_nombre}</span>
                      </div>
                      <p className="text-[11px] text-[var(--token-text-secondary)]">{ev.mensaje}</p>
                    </div>
                    <div className="text-right font-mono text-[10px] text-[var(--token-text-muted)] shrink-0">
                      <div>
                        ({ev.live_x ?? '-'}%, {ev.live_y ?? '-'}%)
                      </div>
                      <div>{String(ev.recorded_at_utc || '').slice(11, 19)} UTC</div>
                    </div>
                  </div>
                ))
              )}
            </Card>
          )}
        </>
      )}

      {/* Modal de Instrucciones Plug & Play por Fabricante */}
      <RtlsPlugAndPlayConnectDrawer
        gateway={connectDrawerGateway}
        issuedApiKey={issuedGatewayKey}
        onClose={() => setConnectDrawerGateway(null)}
        onTestVendorConnection={async (gw) => {
          const res = await repositories.rtls.testGatewayVendorConnection({
            id_gateway: gw.id_gateway,
            fabricante: gw.fabricante,
          });
          await loadSnapshot();
          await onRtlsChanged?.();
          return res;
        }}
        onRotateGatewayKey={async (gw) => {
          const randomKey = `gw_${Math.random().toString(16).slice(2, 10)}${Date.now().toString(16)}`;
          const res = await repositories.rtls.saveGateway({
            id_gateway: gw.id_gateway,
            id_planta: gw.id_planta,
            id_area: gw.id_area,
            nombre: gw.nombre,
            fabricante: gw.fabricante,
            tecnologia: gw.tecnologia,
            rol_fisico: gw.rol_fisico,
            x_pct: gw.x_pct,
            y_pct: gw.y_pct,
            raw_api_key: randomKey,
          });
          if (res?.success) {
            await loadSnapshot();
            return res.issued_api_key || randomKey;
          }
          return null;
        }}
      />

      {/* Guía Visual de Kits de Hardware Compatibles */}
      <RtlsCompatibleHardwareGuideDrawer
        open={hardwareGuideOpen}
        onClose={() => setHardwareGuideOpen(false)}
      />
    </div>
  );
};
