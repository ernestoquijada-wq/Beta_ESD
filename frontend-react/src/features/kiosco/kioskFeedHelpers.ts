import type {
  CapaTicketDto,
  DashboardAuditRecordDto,
  DashboardStationDto,
} from '../../core/types/domain';

export type KioskVerificationResult = 'CUMPLE' | 'FALLA';
export type KioskFeedFilter = 'ALL' | 'CUMPLE' | 'FALLA';

export interface KioskVerificationFeedItem {
  id: string;
  assetId: string;
  stationName: string;
  area: string;
  tipoActivo?: string;
  result: KioskVerificationResult;
  resultLabel: 'Cumple' | 'Falla';
  reading: string;
  timestamp: string;
  exactTimeLabel: string;
  inspectorBadge: string;
}

export interface KioskFailureAlertItem {
  key: string;
  ticketId?: string;
  assetId: string;
  stationName: string;
  area: string;
  badge: string;
  readingOrNote: string;
  createdAt?: string;
  severity: 'CRITICAL' | 'WARNING';
}

export interface StationStatusPresentation {
  label: string;
  pillClass: string;
}

const EMP_CODE_PATTERN = /\b(EMP-[A-Z0-9-]+|NFC-[A-Z0-9-]+)\b/i;

export function extractInspectorIdentifier(audit: DashboardAuditRecordDto): string {
  const explicit = String(audit.operator_employee_number || '').trim();
  if (explicit) return explicit.toUpperCase();

  const rawAuditor = String(audit.auditor || '').trim();
  const matched = rawAuditor.match(EMP_CODE_PATTERN);
  if (matched) return matched[1].toUpperCase();

  if (rawAuditor) return rawAuditor;
  return 'Inspector';
}

export function formatExactAuditTime(iso?: string): string {
  const clean = String(iso || '').trim();
  if (!clean) return 'Reciente';
  const parsed = new Date(clean);
  if (Number.isNaN(parsed.getTime())) {
    return clean.slice(0, 16).replace('T', ' ');
  }
  const hh = String(parsed.getHours()).padStart(2, '0');
  const mm = String(parsed.getMinutes()).padStart(2, '0');
  const now = new Date();
  const sameDay =
    parsed.getFullYear() === now.getFullYear() &&
    parsed.getMonth() === now.getMonth() &&
    parsed.getDate() === now.getDate();

  if (sameDay) return `${hh}:${mm}`;
  const dd = String(parsed.getDate()).padStart(2, '0');
  const mo = String(parsed.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mo} ${hh}:${mm}`;
}

function normalizeAuditResult(raw?: string): KioskVerificationResult {
  const upper = String(raw || '').trim().toUpperCase();
  if (upper === 'CUMPLE' || upper === 'PASS' || upper === 'CONFORME') {
    return 'CUMPLE';
  }
  return 'FALLA';
}

function resolveAuditReading(
  audit: DashboardAuditRecordDto,
  station?: DashboardStationDto
): string {
  if (audit.lectura_resumen && audit.lectura_resumen.trim()) {
    return audit.lectura_resumen.trim();
  }
  const firstAnswer = audit.respuestas?.find((r) => r.valor_medido && r.valor_medido !== 'N/A');
  if (firstAnswer?.valor_medido !== undefined) return String(firstAnswer.valor_medido);
  if (station?.ultima_lectura) return station.ultima_lectura;
  return 'Sin lectura';
}

/**
 * Construye el feed dinámico en tiempo real de las últimas N verificaciones
 * (por defecto 10), combinando auditorías sincronizadas y registros recién
 * capturados en Kiosco/QR, ordenados del más reciente al más antiguo.
 */
export function buildRecentVerificationFeed(
  recentAudits: readonly DashboardAuditRecordDto[],
  stations: readonly DashboardStationDto[],
  optimisticAudits: readonly DashboardAuditRecordDto[] = [],
  limit: number = 10
): KioskVerificationFeedItem[] {
  const stationById = new Map(stations.map((s) => [s.id_activo, s]));
  const hasScopedStations = stationById.size > 0;
  const deduped = new Map<string, DashboardAuditRecordDto>();

  for (const audit of [...optimisticAudits, ...recentAudits]) {
    if (!audit?.id_activo) continue;
    if (hasScopedStations && !stationById.has(audit.id_activo)) continue;
    const dedupeKey = audit.id_auditoria || `${audit.id_activo}-${audit.fecha}`;
    if (!deduped.has(dedupeKey)) {
      deduped.set(dedupeKey, audit);
    }
  }

  return Array.from(deduped.values())
    .sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')))
    .slice(0, Math.max(1, limit))
    .map((audit) => {
      const station = stationById.get(audit.id_activo);
      const result = normalizeAuditResult(audit.dictamen);
      return {
        id: audit.id_auditoria || `${audit.id_activo}-${audit.fecha}`,
        assetId: audit.id_activo,
        stationName: station?.descripcion || audit.id_activo,
        area: station?.nombre_area || station?.id_area || 'Zona EPA',
        tipoActivo: station?.tipo_activo,
        result,
        resultLabel: result === 'CUMPLE' ? 'Cumple' : 'Falla',
        reading: resolveAuditReading(audit, station),
        timestamp: audit.fecha,
        exactTimeLabel: formatExactAuditTime(audit.fecha),
        inspectorBadge: extractInspectorIdentifier(audit),
      };
    });
}

export function filterVerificationFeed(
  items: readonly KioskVerificationFeedItem[],
  filter: KioskFeedFilter
): KioskVerificationFeedItem[] {
  if (filter === 'ALL') return [...items];
  return items.filter((item) => item.result === filter);
}

/**
 * Construye la lista completa de alertas de fallas y acciones correctivas
 * pendientes con terminología clara para piso (sin jerga "CAPA ABIERTO").
 */
export function buildKioskFailureAlerts(
  capaTickets: readonly CapaTicketDto[],
  stations: readonly DashboardStationDto[]
): KioskFailureAlertItem[] {
  const stationById = new Map(stations.map((s) => [s.id_activo, s]));
  const items: KioskFailureAlertItem[] = [];
  const seenAssets = new Set<string>();

  const openTickets = [...capaTickets]
    .filter((t) => t.estado !== 'CERRADO')
    .sort((a, b) => String(b.fecha_creacion || '').localeCompare(String(a.fecha_creacion || '')));

  for (const ticket of openTickets) {
    const st = stationById.get(ticket.id_activo);
    seenAssets.add(ticket.id_activo);
    items.push({
      key: `accion-${ticket.id_ticket}`,
      ticketId: ticket.id_ticket,
      assetId: ticket.id_activo,
      stationName: st?.descripcion || ticket.id_activo,
      area: st?.nombre_area || st?.id_area || ticket.id_area || 'Zona EPA',
      badge: ticket.estado === 'EN_VERIFICACION' ? 'En Verificación' : 'Acción Abierta',
      readingOrNote:
        ticket.lectura_resumen ||
        ticket.sintoma_notas ||
        st?.ultima_lectura ||
        'Hallazgo pendiente de verificación y cierre',
      createdAt: ticket.fecha_creacion,
      severity: 'CRITICAL',
    });
  }

  for (const st of stations) {
    if (seenAssets.has(st.id_activo)) continue;
    if (st.estado_kpi === 'FALLA' || st.estado_kpi === 'VENCIDO') {
      items.push({
        key: `st-${st.id_activo}`,
        assetId: st.id_activo,
        stationName: st.descripcion,
        area: st.nombre_area || st.id_area || 'Zona EPA',
        badge: st.estado_kpi === 'FALLA' ? 'Falla Activa' : 'Vigencia Vencida',
        readingOrNote: st.ultima_lectura || 'Requiere verificación inmediata en estación',
        createdAt: st.ultima_auditoria || undefined,
        severity: st.estado_kpi === 'FALLA' ? 'CRITICAL' : 'WARNING',
      });
    }
  }

  return items;
}

function formatOpenActionsSuffix(count: number): string {
  if (count <= 0) return '';
  return count === 1 ? ' · 1 Acción Abierta' : ` · ${count} Acciones Abiertas`;
}

/**
 * Etiqueta legible y clase visual para cada tarjeta de Estación en Piso.
 */
export function formatStationStatusPresentation(
  rawKpi?: string,
  openActionsCount: number = 0
): StationStatusPresentation {
  const kpi = String(rawKpi || '').trim().toUpperCase();
  const suffix = formatOpenActionsSuffix(openActionsCount);

  if (kpi === 'FALLA') {
    return {
      label: `Falla${suffix}`,
      pillClass: 'bg-rose-50 border-rose-200 text-rose-800',
    };
  }
  if (kpi === 'VENCIDO') {
    return {
      label: `Vencida${suffix}`,
      pillClass: 'bg-rose-50 border-rose-200 text-rose-800',
    };
  }
  if (kpi === 'POR_VENCER') {
    return {
      label: `Próxima a Vencer${suffix}`,
      pillClass:
        openActionsCount > 0
          ? 'bg-rose-50 border-rose-200 text-rose-800'
          : 'bg-amber-50 border-amber-200 text-amber-900',
    };
  }
  if (kpi === 'CUMPLE') {
    return {
      label: `Cumple${suffix}`,
      pillClass:
        openActionsCount > 0
          ? 'bg-amber-50 border-amber-200 text-amber-900'
          : 'bg-emerald-50 border-emerald-200 text-emerald-800',
    };
  }
  return {
    label: openActionsCount > 0 ? `Pendiente${suffix}` : 'Pendiente',
    pillClass: 'bg-slate-100 border-slate-200 text-slate-700',
  };
}
