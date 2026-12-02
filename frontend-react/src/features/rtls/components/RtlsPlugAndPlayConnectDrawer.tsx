import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { BrandIcon, Card, DrawerDialog } from '../../../shared/ui/EnterpriseDesignSystem';
import type {
  RtlsGatewayDto,
  RtlsVendorTestResultDto,
} from '../../../core/types/domain';
import {
  buildSampleVendorPayload,
  getVendorMetadata,
} from '../../../../../src/domain/services/RtlsTelemetryService';

export interface RtlsPlugAndPlayConnectDrawerProps {
  gateway: RtlsGatewayDto | null;
  issuedApiKey?: string | null;
  onClose: () => void;
  onTestVendorConnection: (gateway: RtlsGatewayDto) => Promise<RtlsVendorTestResultDto | null>;
  onRotateGatewayKey?: (gateway: RtlsGatewayDto) => Promise<string | null>;
}

function resolveTelemetryEndpoint(gatewayId: string): string {
  const fromEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL;
  const base = (fromEnv || 'http://localhost:4000/v1').replace(/\/+$/, '');
  return `${base}/telemetry/rtls?gateway_id=${encodeURIComponent(gatewayId)}`;
}

export const RtlsPlugAndPlayConnectDrawer: React.FC<RtlsPlugAndPlayConnectDrawerProps> = ({
  gateway,
  issuedApiKey = null,
  onClose,
  onTestVendorConnection,
  onRotateGatewayKey,
}) => {
  const [testing, setTesting] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [visibleKey, setVisibleKey] = useState<string | null>(issuedApiKey);
  const [testResult, setTestResult] = useState<RtlsVendorTestResultDto | null>(null);
  const [showSampleJson, setShowSampleJson] = useState(false);

  useEffect(() => {
    setVisibleKey(issuedApiKey);
    setTestResult(null);
    setShowSampleJson(false);
  }, [gateway?.id_gateway, issuedApiKey]);

  const vendorMeta = getVendorMetadata(gateway?.fabricante);
  const webhookUrl = gateway ? resolveTelemetryEndpoint(gateway.id_gateway) : '';
  const samplePayload = gateway
    ? buildSampleVendorPayload(vendorMeta.vendor, gateway.id_gateway)
    : null;

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copiada al portapapeles`);
    } catch {
      toast.info(value);
    }
  };

  const handleTest = async () => {
    if (!gateway) return;
    setTesting(true);
    try {
      const res = await onTestVendorConnection(gateway);
      if (res) {
        setTestResult(res);
        if (res.success) {
          toast.success(res.message || `Traductor ${res.vendor_used} verificado`);
        } else {
          toast.error(res.error || 'No se pudo completar la prueba.');
        }
      }
    } finally {
      setTesting(false);
    }
  };

  const handleRotate = async () => {
    if (!gateway || !onRotateGatewayKey) return;
    setRotating(true);
    try {
      const freshKey = await onRotateGatewayKey(gateway);
      if (freshKey) {
        setVisibleKey(freshKey);
        toast.success('Nueva llave X-Gateway-Key emitida (la anterior fue revocada)');
      }
    } finally {
      setRotating(false);
    }
  };

  return (
    <DrawerDialog
      open={Boolean(gateway)}
      onClose={onClose}
      title={
        <span className="inline-flex items-center gap-2">
          <BrandIcon name="network" size={16} className="text-[var(--token-brand-primary)]" />
          <span>🔌 Conexión Plug &amp; Play · {gateway?.nombre || ''}</span>
        </span>
      }
      subtitle={
        gateway
          ? `${vendorMeta.label} · ${gateway.id_gateway} · ${gateway.tecnologia}`
          : undefined
      }
    >
      {gateway && (
        <div className="space-y-4">
          {/* Resumen de marca detectada */}
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-extrabold text-indigo-950">
                Adaptador Activo: {vendorMeta.label}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-white border border-indigo-200 font-mono text-[10px] font-bold text-indigo-800">
                {vendorMeta.vendor}
              </span>
            </div>
            <p className="text-[11px] text-indigo-900">{vendorMeta.description}</p>
            <p className="text-[11px] font-mono text-indigo-700 pt-0.5">
              Ruta en hardware: {vendorMeta.consolePathHint}
            </p>
          </div>

          {/* PASO 1: URL del Webhook */}
          <Card className="p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[var(--token-text-primary)]">
                Paso 1 · Copia la URL del Webhook IoT (`POST`)
              </span>
              <button
                type="button"
                onClick={() => copyText(webhookUrl, 'URL del Webhook')}
                className="px-2.5 py-1 rounded-lg bg-[var(--token-brand-primary)] text-white text-[11px] font-bold cursor-pointer hover:opacity-95"
              >
                Copiar URL
              </button>
            </div>
            <code className="block rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] px-3 py-2 font-mono text-[11px] text-[var(--token-text-primary)] break-all select-all">
              POST {webhookUrl}
            </code>
          </Card>

          {/* PASO 2: Llave secreta X-Gateway-Key */}
          <Card className="p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[var(--token-text-primary)]">
                Paso 2 · Copia la Llave Secreta (`X-Gateway-Key`)
              </span>
              <div className="flex items-center gap-1.5">
                {visibleKey && (
                  <button
                    type="button"
                    onClick={() => copyText(visibleKey, 'Llave X-Gateway-Key')}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Copiar X-Gateway-Key
                  </button>
                )}
                {onRotateGatewayKey && (
                  <button
                    type="button"
                    disabled={rotating}
                    onClick={handleRotate}
                    className="px-2.5 py-1 rounded-lg border border-[var(--token-border-strong)] bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
                  >
                    {rotating ? 'Rotando...' : visibleKey ? 'Rotar llave' : 'Emitir nueva llave'}
                  </button>
                )}
              </div>
            </div>

            {visibleKey ? (
              <div className="space-y-1">
                <code className="block rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 font-mono text-[11px] font-bold text-emerald-950 break-all select-all">
                  X-Gateway-Key: {visibleKey}
                </code>
                <p className="text-[10px] text-emerald-800">
                  Guarda esta llave en la consola del lector: en PostgreSQL solo se almacena su hash SHA-256.
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                <code className="block rounded-lg border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] px-3 py-2 font-mono text-[11px] text-[var(--token-text-secondary)]">
                  X-Gateway-Key: {gateway.api_key_masked || 'gw_••••••••'} (enmascarada por seguridad)
                </code>
                <p className="text-[10px] text-[var(--token-text-muted)]">
                  Si perdiste la llave original, pulsa <strong>Emitir nueva llave</strong> para rotarla al instante.
                </p>
              </div>
            )}
          </Card>

          {/* PASO 3: Instrucciones exactas por marca + Prueba en vivo */}
          <Card className="p-3.5 space-y-3">
            <div className="space-y-1.5">
              <span className="text-xs font-extrabold text-[var(--token-text-primary)] block">
                Paso 3 · Configura tu antena {vendorMeta.shortLabel} (sin programar)
              </span>
              <ol className="list-decimal pl-4 space-y-1.5 text-xs text-[var(--token-text-secondary)]">
                {vendorMeta.setupSteps.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ol>
            </div>

            <div className="pt-2 border-t border-[var(--token-border-subtle)] flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowSampleJson((v) => !v)}
                className="text-[11px] font-bold text-[var(--token-brand-primary)] hover:underline cursor-pointer"
              >
                {showSampleJson ? 'Ocultar JSON real de ejemplo' : `Ver JSON real de ${vendorMeta.shortLabel}`}
              </button>

              <button
                type="button"
                disabled={testing}
                onClick={handleTest}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer shadow-xs disabled:opacity-50"
              >
                <BrandIcon name="sparkles" size={14} />
                <span>
                  {testing
                    ? 'Validando traductor...'
                    : `Probar Conexión con Payload Real de ${vendorMeta.shortLabel}`}
                </span>
              </button>
            </div>

            {showSampleJson && samplePayload && (
              <pre className="rounded-lg border border-slate-200 bg-slate-950 text-cyan-200 p-3 text-[10px] font-mono overflow-x-auto">
                {JSON.stringify(samplePayload, null, 2)}
              </pre>
            )}

            {testResult && (
              <div
                className={`rounded-xl border p-3 text-xs space-y-2 ${
                  testResult.success
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                    : 'border-rose-200 bg-rose-50 text-rose-900'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-extrabold">
                  <span>
                    {testResult.success
                      ? `✅ Traductor ${testResult.vendor_used} verificado`
                      : '❌ Error en prueba de conexión'}
                  </span>
                  <span className="font-mono text-[10px]">
                    {testResult.translated_events?.length || 0} traducido(s) ·{' '}
                    {testResult.processed_events || 0} ingestado(s)
                  </span>
                </div>
                <p className="text-[11px]">{testResult.message || testResult.error}</p>
                {testResult.translated_events && testResult.translated_events.length > 0 && (
                  <pre className="rounded-lg bg-white/90 border border-emerald-200 p-2 text-[10px] font-mono text-slate-800 overflow-x-auto">
                    {JSON.stringify(testResult.translated_events[0], null, 2)}
                  </pre>
                )}
              </div>
            )}
          </Card>
        </div>
      )}
    </DrawerDialog>
  );
};
