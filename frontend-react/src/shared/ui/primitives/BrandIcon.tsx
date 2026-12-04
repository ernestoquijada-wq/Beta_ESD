import React from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  Award,
  BarChart3,
  Bot,
  Box,
  Building2,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Cog,
  Cpu,
  Crosshair,
  Crown,
  Database,
  Download,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Filter,
  Fingerprint,
  Flame,
  Gauge,
  Globe,
  HardHat,
  History,
  Layers,
  LayoutGrid,
  List,
  ListChecks,
  Lock,
  MapPin,
  Network,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Ruler,
  Search,
  Server,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Ticket,
  ToggleLeft,
  ToggleRight,
  Trash2,
  Upload,
  UserCheck,
  Users,
  Wrench,
  X,
  XCircle,
  Zap,
  type LucideProps,
} from 'lucide-react';

const ICON_MAP: Record<string, React.ComponentType<LucideProps>> = {
  // Semantic names
  activity: Activity,
  alert: AlertTriangle,
  archive: Archive,
  award: Award,
  barChart: BarChart3,
  bot: Bot,
  building: Building2,
  check: Check,
  checkCircle: CheckCircle2,
  chevronDown: ChevronDown,
  chevronRight: ChevronRight,
  clipboardCheck: ClipboardCheck,
  clock: Clock,
  cog: Cog,
  cpu: Cpu,
  crown: Crown,
  database: Database,
  download: Download,
  fileCheck: FileCheck2,
  fileExcel: FileSpreadsheet,
  filePdf: FileText,
  filter: Filter,
  fingerprint: Fingerprint,
  flame: Flame,
  gauge: Gauge,
  globe: Globe,
  hardhat: HardHat,
  history: History,
  layers: Layers,
  layoutGrid: LayoutGrid,
  list: List,
  lock: Lock,
  mapPin: MapPin,
  network: Network,
  play: Play,
  plus: Plus,
  qr: QrCode,
  refresh: RefreshCw,
  ruler: Ruler,
  search: Search,
  server: Server,
  settings: Settings2,
  shieldAlert: ShieldAlert,
  shieldCheck: ShieldCheck,
  sliders: SlidersHorizontal,
  sparkles: Sparkles,
  tag: Tag,
  ticket: Ticket,
  trash: Trash2,
  upload: Upload,
  userCheck: UserCheck,
  users: Users,
  wrench: Wrench,
  x: X,
  xCircle: XCircle,
  zap: Zap,

  // Legacy FontAwesome classes mapped cleanly to Lucide icons
  'fa-shield-halved': ShieldCheck,
  'fa-shield-check': ShieldCheck,
  'fa-user-shield': ShieldCheck,
  'fa-check-circle': CheckCircle2,
  'fa-circle-check': CheckCircle2,
  'fa-check': Check,
  'fa-triangle-exclamation': AlertTriangle,
  'fa-exclamation-triangle': AlertTriangle,
  'fa-clock': Clock,
  'fa-clock-rotate-left': History,
  'fa-history': History,
  'fa-microchip': Cpu,
  'fa-server': Server,
  'fa-wrench': Wrench,
  'fa-screwdriver-wrench': Wrench,
  'fa-ticket': Ticket,
  'fa-clipboard-check': ClipboardCheck,
  'fa-clipboard-list': ClipboardCheck,
  'fa-clipboard-user': UserCheck,
  'fa-file-export': Upload,
  'fa-file-pdf': FileText,
  'fa-file-excel': FileSpreadsheet,
  'fa-file-lines': FileText,
  'fa-file-signature': FileCheck2,
  'fa-cog': Cog,
  'fa-sliders': SlidersHorizontal,
  'fa-search': Search,
  'fa-magnifying-glass': Search,
  'fa-chart-column': BarChart3,
  'fa-chart-bar': BarChart3,
  'fa-fire': Flame,
  'fa-bolt': Zap,
  'fa-award': Award,
  'fa-crown': Crown,
  'fa-robot': Bot,
  'fa-fingerprint': Fingerprint,
  'fa-industry': Building2,
  'fa-building': Building2,
  'fa-earth-americas': Globe,
  'fa-globe': Globe,
  'fa-layers': Layers,
  'fa-layer-group': Layers,
  'fa-th-large': LayoutGrid,
  'fa-bars': List,
  'fa-list': List,
  'fa-times': X,
  'fa-xmark': X,
  'fa-chevron-right': ChevronRight,
  'fa-chevron-down': ChevronDown,
  'fa-sync': RefreshCw,
  'fa-rotate': RefreshCw,
  'fa-database': Database,
  'fa-tags': Tag,
  'fa-qrcode': QrCode,
  'fa-map-location-dot': MapPin,
  'fa-ruler-combined': Ruler,
  'fa-gauge-high': Gauge,
  'fa-wave-square': Activity,
  'fa-users': Users,
  'fa-hard-hat': HardHat,
  'fa-play': Play,
  'fa-plus': Plus,
  'fa-trash-can': Trash2,
  'fa-ban': XCircle,
  'fa-box-archive': Archive,
  'fa-network-wired': Network,
  'fa-wand-magic-sparkles': Sparkles,
  'fa-lock': Lock,
  'fa-filter': Filter,
  'fa-shield-exclamation': ShieldAlert,
  'fa-location-crosshairs': Crosshair,
  'fa-check-double': CheckCheck,
  'fa-toggle-on': ToggleRight,
  'fa-toggle-off': ToggleLeft,
  'fa-cube': Box,
  'fa-list-check': ListChecks,
};

function normalizeIconKey(raw: string): string {
  const tokens = raw.trim().split(/\s+/).filter(Boolean);
  const faToken = tokens.find((t) => t.startsWith('fa-') && t !== 'fa-spin');
  return faToken || tokens[0] || 'activity';
}

export interface DuotoneColorSpec {
  stroke: string;
  fill: string;
  bg: string;
}

const DUOTONE_BY_KEY: Record<string, DuotoneColorSpec> = {
  gauge: { stroke: '#0078d4', fill: '#93c5fd', bg: '#eff6ff' },
  qr: { stroke: '#059669', fill: '#6ee7b7', bg: '#ecfdf5' },
  checkCircle: { stroke: '#059669', fill: '#6ee7b7', bg: '#ecfdf5' },
  wrench: { stroke: '#d97706', fill: '#fcd34d', bg: '#fffbeb' },
  alert: { stroke: '#dc2626', fill: '#fca5a5', bg: '#fef2f2' },
  cpu: { stroke: '#0f4c81', fill: '#93c5fd', bg: '#f0f7ff' },
  building: { stroke: '#0f4c81', fill: '#93c5fd', bg: '#f0f7ff' },
  clipboardCheck: { stroke: '#7c3aed', fill: '#c4b5fd', bg: '#f5f3ff' },
  ruler: { stroke: '#7c3aed', fill: '#c4b5fd', bg: '#f5f3ff' },
  filePdf: { stroke: '#0891b2', fill: '#67e8f9', bg: '#ecfeff' },
  fileText: { stroke: '#0891b2', fill: '#67e8f9', bg: '#ecfeff' },
  database: { stroke: '#2563eb', fill: '#93c5fd', bg: '#eff6ff' },
  barChart: { stroke: '#2563eb', fill: '#93c5fd', bg: '#eff6ff' },
  layers: { stroke: '#4f46e5', fill: '#a5b4fc', bg: '#eef2ff' },
  sparkles: { stroke: '#4f46e5', fill: '#a5b4fc', bg: '#eef2ff' },
  users: { stroke: '#0d9488', fill: '#5eead4', bg: '#f0fdfa' },
  activity: { stroke: '#0d9488', fill: '#5eead4', bg: '#f0fdfa' },
  fileCheck: { stroke: '#0f766e', fill: '#5eead4', bg: '#f0fdfa' },
  shield: { stroke: '#0284c7', fill: '#7dd3fc', bg: '#f0f9ff' },
  lock: { stroke: '#0284c7', fill: '#7dd3fc', bg: '#f0f9ff' },
  settings: { stroke: '#6d28d9', fill: '#c4b5fd', bg: '#f5f3ff' },
  globe: { stroke: '#6d28d9', fill: '#c4b5fd', bg: '#f5f3ff' },
};

export function resolveDuotonePalette(iconKey: string): DuotoneColorSpec {
  const clean = normalizeIconKey(iconKey);
  return DUOTONE_BY_KEY[clean] || { stroke: '#0f4c81', fill: '#93c5fd', bg: '#eff6ff' };
}

export interface BrandIconProps {
  name?: string;
  size?: number;
  className?: string;
  strokeWidth?: number;
  duotone?: boolean;
  badged?: boolean;
}

export const BrandIcon: React.FC<BrandIconProps> = ({
  name = 'activity',
  size = 14,
  className = '',
  strokeWidth = 1.9,
  duotone = false,
  badged = false,
}) => {
  const key = normalizeIconKey(name);
  const IconComponent = ICON_MAP[key] || Activity;
  const isSpinning = name.includes('fa-spin');
  const palette = duotone ? resolveDuotonePalette(key) : null;

  const iconEl = (
    <IconComponent
      size={size}
      strokeWidth={strokeWidth}
      color={palette ? palette.stroke : undefined}
      fill={palette ? palette.fill : 'none'}
      fillOpacity={palette ? 0.26 : undefined}
      aria-hidden="true"
      className={`${isSpinning ? 'animate-spin ' : ''}${className}`.trim()}
    />
  );

  if (badged && palette) {
    return (
      <span
        className="inline-flex items-center justify-center rounded-md shrink-0"
        style={{
          backgroundColor: palette.bg,
          width: `${size + 10}px`,
          height: `${size + 10}px`,
        }}
      >
        {iconEl}
      </span>
    );
  }

  return iconEl;
};
