import React from 'react';
import { BrandIcon, Card, DrawerDialog } from '../../../shared/ui/EnterpriseDesignSystem';

export interface RtlsCompatibleHardwareGuideDrawerProps {
  open: boolean;
  onClose: () => void;
}

const HARDWARE_KITS = [
  {
    id: 'rfid-uhf',
    badge: 'IDEAL PUERTAS Y ACCESOS EPA',
    badgeClass: 'bg-violet-50 text-violet-800 border-violet-200',
    title: 'Kit Portal RFID UHF (Control de Entradas y Salidas)',
    brands: 'Zebra FX9600 / FX7500 · Impinj Speedway / R700',
    precision: 'Detección exacta de cruce de portal (1–6 m)',
    battery: 'Tags pasivos EPC-96 — SIN batería (vida útil > 10 años)',
    cost: 'Bajo por activo (< $0.40 USD/etiqueta) · Medio por puerta',
    bestFor:
      'Carritos conductivos, racks SMT, herramientas móviles y cajas ESD donde necesitas alerta instantánea si cruzan una puerta sin autorización.',
  },
  {
    id: 'ble-zone',
    badge: 'IDEAL ZONAS / REUTILIZA WI-FI',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    title: 'Kit Gateways BLE por Cuadrante (Presencia Continua)',
    brands: 'Cisco Meraki / Aruba APs · Minew G1 / MG3 · Kontakt.io',
    precision: 'Presencia por zona / cuadrante (1.5–3 m)',
    battery: 'Beacons BLE activos (2–5 años, reporte de batería %)',
    cost: 'Muy bajo si ya tienes Access Points Meraki/Aruba en planta',
    bestFor:
      'Ionizadores de banco, monitores continuos y estaciones que cambian de línea; visibilidad constante en el Plano CAD y alertas de batería baja (<15%).',
  },
  {
    id: 'uwb-submeter',
    badge: 'PRECISIÓN SUB-MÉTRICA (<30 cm)',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    title: 'Kit Anclas UWB (Coordenada Exacta en Plano 2D/3D)',
    brands: 'Qorvo / Sewio / Pozyx · Gateways JSON Nativo',
    precision: 'Triangulación exacta en tiempo real (10–30 cm)',
    battery: 'Tags recargables o de alta capacidad (6–24 meses)',
    cost: 'Inversión Enterprise para líneas SMT de ultra alta densidad',
    bestFor:
      'Plantas aeroespaciales, médicas o automotrices que requieren trazabilidad centimétrica de equipos críticos y trayectorias en vivo.',
  },
] as const;

export const RtlsCompatibleHardwareGuideDrawer: React.FC<RtlsCompatibleHardwareGuideDrawerProps> = ({
  open,
  onClose,
}) => {
  return (
    <DrawerDialog
      open={open}
      onClose={onClose}
      title={
        <span className="inline-flex items-center gap-2">
          <BrandIcon name="sparkles" size={16} className="text-[var(--token-brand-primary)]" />
          <span>💡 Guía de Kits de Hardware RTLS Compatibles</span>
        </span>
      }
      subtitle="Comparativa consultiva Plug & Play: sin programación ni middleware extra"
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950 space-y-1">
          <p className="font-extrabold">
            Arquitectura agnóstica lista para conectar directo a la plataforma
          </p>
          <p className="text-[11px] text-emerald-900">
            Todos los kits envían JSON directo por HTTP POST hacia{' '}
            <code className="font-mono font-bold">/v1/telemetry/rtls</code> con{' '}
            <code className="font-mono font-bold">X-Gateway-Key</code>. Nuestros adaptadores traducen automáticamente Zebra, Impinj, Cisco Meraki/Aruba y Minew/Kontakt.
          </p>
        </div>

        {/* Tarjetas por Kit */}
        <div className="space-y-3">
          {HARDWARE_KITS.map((kit) => (
            <Card key={kit.id} className="p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold text-[var(--token-text-primary)]">
                  {kit.title}
                </h4>
                <span className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold ${kit.badgeClass}`}>
                  {kit.badge}
                </span>
              </div>
              <p className="text-[11px] text-[var(--token-text-secondary)]">{kit.bestFor}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 text-[11px] text-[var(--token-text-secondary)]">
                <div>
                  <strong>Marcas soportadas:</strong> {kit.brands}
                </div>
                <div>
                  <strong>Precisión:</strong> {kit.precision}
                </div>
                <div>
                  <strong>Energía / Tag:</strong> {kit.battery}
                </div>
                <div>
                  <strong>Perfil de inversión:</strong> {kit.cost}
                </div>
              </div>
            </Card>
          ))}
        </div>

        {/* Tabla comparativa ejecutiva */}
        <Card className="p-3.5 overflow-x-auto">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--token-text-secondary)] mb-2">
            Resumen Comparativo Rápido
          </h4>
          <table className="w-full text-left text-[11px] border-collapse">
            <thead>
              <tr className="border-b border-[var(--token-border-subtle)] text-[var(--token-text-muted)]">
                <th className="py-1.5 pr-2">Tecnología</th>
                <th className="py-1.5 pr-2">Uso Principal</th>
                <th className="py-1.5 pr-2">Precisión</th>
                <th className="py-1.5">Batería Tag</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--token-border-subtle)] text-[var(--token-text-primary)]">
              <tr>
                <td className="py-1.5 pr-2 font-bold text-violet-800">RFID UHF</td>
                <td className="py-1.5 pr-2">Portales y puertas EPA</td>
                <td className="py-1.5 pr-2">Cruce exacto</td>
                <td className="py-1.5 font-semibold text-emerald-700">Sin batería (Pasivo)</td>
              </tr>
              <tr>
                <td className="py-1.5 pr-2 font-bold text-sky-800">BLE</td>
                <td className="py-1.5 pr-2">Zonas / cuadrantes</td>
                <td className="py-1.5 pr-2">1.5 – 3 m</td>
                <td className="py-1.5">2 – 5 años (reporta %)</td>
              </tr>
              <tr>
                <td className="py-1.5 pr-2 font-bold text-indigo-800">UWB</td>
                <td className="py-1.5 pr-2">Líneas SMT alta densidad</td>
                <td className="py-1.5 pr-2">&lt; 30 cm</td>
                <td className="py-1.5">Recargable / 6–24 meses</td>
              </tr>
            </tbody>
          </table>
        </Card>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white text-xs font-bold cursor-pointer"
          >
            Entendido
          </button>
        </div>
      </div>
    </DrawerDialog>
  );
};
