import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { BrandIcon, Card } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import type { TriajeFindingDto, TriajeFindingReason } from '../../core/types/domain';
import { TRIAJE_REASON_CATALOG } from '../../../../src/domain/services/TriajeQrService';
import { QrSmartOnboardingGateCard } from './components/QrSmartOnboardingGateCard';

export interface QrTriajeReportPortalProps {
  onBackToWorkspace?: () => void;
}

interface PublicTriajeContext {
  success: boolean;
  asset?: {
    id_activo: string;
    descripcion: string;
    tipo_activo: string;
    area_propietaria: string;
    planta_propietaria: string;
    estado_actual: string;
  };
  policy?: {
    require_sso_for_qr_report: boolean;
    rate_limit_max_per_10m: number;
  };
  hmac_valid?: boolean;
  has_sso_session?: boolean;
  can_submit?: boolean;
  access_error?: string | null;
  error?: string;
}

function resolveApiBase(): string {
  const envObj = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const fromEnv = envObj?.VITE_AWS_API_BASE_URL || envObj?.VITE_API_BASE_URL;
  return (fromEnv || 'http://localhost:4000/v1').replace(/\/+$/, '');
}

function readStoredJwtToken(): string | null {
  try {
    const raw =
      window.sessionStorage.getItem('ESD_CORPORATE_JWT_SESSION') ||
      window.sessionStorage.getItem('ESD_SAAS_ENTERPRISE_SESSION_JWT');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { jwtToken?: string; token?: string };
    return parsed?.jwtToken || parsed?.token || null;
  } catch {
    return null;
  }
}

export const QrTriajeReportPortal: React.FC<QrTriajeReportPortalProps> = ({
  onBackToWorkspace,
}) => {
  const params =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const initialAsset = (params.get('asset') || '').trim().toUpperCase();
  const initialToken = (params.get('t') || '').trim();

  const [assetCode, setAssetCode] = useState(initialAsset || 'ESD-0005');
  const [hmacToken, setHmacToken] = useState(initialToken);
  const [context, setContext] = useState<PublicTriajeContext | null>(null);
  const [loadingContext, setLoadingContext] = useState(false);

  const [motivo, setMotivo] = useState<TriajeFindingReason>('EXTRAVIADO_FUERA_DE_ZONA');
  const [ubicacion, setUbicacion] = useState('');
  const [reportadoPor, setReportadoPor] = useState('');
  const [areaReportante, setAreaReportante] = useState('');
  const [notas, setNotas] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedFinding, setSubmittedFinding] = useState<TriajeFindingDto | null>(null);

  const loadAssetContext = async (code: string, token: string) => {
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) return;
    setLoadingContext(true);
    try {
      const apiBase = resolveApiBase();
      const jwt = readStoredJwtToken();
      const headers: Record<string, string> = {};
      if (jwt) headers.Authorization = `Bearer ${jwt}`;
      const url = `${apiBase}/triaje/context?asset=${encodeURIComponent(cleanCode)}&t=${encodeURIComponent(token.trim())}`;
      const res = await fetch(url, { headers });
      const data = (await res.json()) as PublicTriajeContext;
      setContext(data);
    } catch (err: unknown) {
      setContext({
        success: false,
        error: err instanceof Error ? err.message : 'No se pudo conectar al servicio de Triaje QR.',
      });
    } finally {
      setLoadingContext(false);
    }
  };

  useEffect(() => {
    if (assetCode) {
      loadAssetContext(assetCode, hmacToken);
    }
  }, []);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setPhotoDataUrl(String(reader.result || ''));
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ubicacion.trim() || !reportadoPor.trim()) {
      toast.error('Completa tu nombre y la ubicación física donde encontraste el equipo.');
      return;
    }

    setSubmitting(true);
    try {
      const apiBase = resolveApiBase();
      const jwt = readStoredJwtToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (jwt) headers.Authorization = `Bearer ${jwt}`;

      const res = await fetch(`${apiBase}/triaje/report`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          id_activo: assetCode.trim().toUpperCase(),
          hmac_token: hmacToken.trim(),
          motivo,
          ubicacion_encontrada: ubicacion.trim(),
          reportado_por_nombre: reportadoPor.trim(),
          reportado_por_area: areaReportante.trim() || 'Área Externa',
          notas: notas.trim(),
          evidencia_foto_url: photoDataUrl,
        }),
      });
      const data = (await res.json()) as {
        success: boolean;
        finding?: TriajeFindingDto;
        error?: string;
        code?: string;
      };
      if (data.success && data.finding) {
        setSubmittedFinding(data.finding);
        toast.success(`Hallazgo ${data.finding.id_hallazgo} enviado al supervisor del área propietaria`);
      } else {
        throw new Error(data.error || 'No se pudo registrar el hallazgo.');
      }
    } catch (err: unknown) {
      toast.error('No se pudo enviar el reporte', {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--token-surface-canvas)] text-[var(--token-text-primary)] py-6 px-4">
      <div className="max-w-lg mx-auto space-y-4">
        {/* Cabecera mínima sin datos confidenciales */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--token-brand-primary)] text-white flex items-center justify-center shadow-xs">
              <BrandIcon name="qr" size={18} />
            </div>
            <div>
              <h1 className="text-base font-extrabold leading-tight">
                Reporte Rápido de Hallazgo ESD
              </h1>
              <p className="text-[11px] text-[var(--token-text-muted)]">
                Reporte Rápido QR · Equipo Fuera de Lugar o Daño Visible
              </p>
            </div>
          </div>
          {onBackToWorkspace && (
            <button
              type="button"
              onClick={onBackToWorkspace}
              className="px-2.5 py-1.5 rounded-lg border border-[var(--token-border-strong)] bg-[var(--token-surface-card)] text-[11px] font-semibold text-[var(--token-text-secondary)] cursor-pointer"
            >
              Ir al Workspace
            </button>
          )}
        </div>

        {/* Buscador rápido si alguien entró a /report sin query */}
        <Card className="p-3.5 space-y-2.5">
          <div className="flex gap-2">
            <input
              type="text"
              value={assetCode}
              onChange={(e) => setAssetCode(e.target.value.toUpperCase())}
              placeholder="Código QR / Folio (ej. ESD-0005)"
              className="flex-1 rounded-lg border border-[var(--token-border-strong)] bg-[var(--token-surface-card)] px-3 py-2 text-xs font-mono font-bold uppercase"
            />
            <button
              type="button"
              onClick={() => loadAssetContext(assetCode, hmacToken)}
              disabled={loadingContext}
              className="px-3 py-2 rounded-lg bg-[var(--token-brand-primary)] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {loadingContext ? '...' : 'Validar QR'}
            </button>
          </div>

          {context?.success && context.asset && (
            <div className="rounded-xl border border-[var(--token-border-subtle)] bg-[var(--token-surface-subtle)] p-3 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs font-extrabold text-[var(--token-brand-primary)]">
                  {context.asset.id_activo}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    context.can_submit
                      ? context.has_sso_session
                        ? 'bg-sky-50 text-sky-800 border-sky-200'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border-rose-200'
                  }`}
                >
                  {context.can_submit
                    ? context.has_sso_session
                      ? 'Acceso SSO Corporativo'
                      : 'QR Firmado HMAC · Sin Login'
                    : context.access_error === 'SSO_REQUIRED_BY_TENANT_POLICY'
                      ? 'Exige Sesión SSO Corporativa'
                      : 'Firma HMAC QR Inválida'}
                </span>
              </div>
              <p className="text-xs font-bold text-[var(--token-text-primary)]">
                {context.asset.descripcion}
              </p>
              <p className="text-[11px] text-[var(--token-text-secondary)]">
                Área propietaria: <strong>{context.asset.area_propietaria}</strong> ·{' '}
                {context.asset.planta_propietaria}
              </p>
            </div>
          )}

          {context && !context.success && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {context.error || 'No se encontró la estación indicada.'}
            </div>
          )}
        </Card>

        <QrSmartOnboardingGateCard
          apiBase={resolveApiBase()}
          assetCode={assetCode}
          inviteToken={params.get('invite') || undefined}
        />

        {/* Confirmación tras envío */}
        {submittedFinding ? (
          <Card className="p-5 space-y-3 border-emerald-200 bg-emerald-50/40">
            <div className="flex items-center gap-2 text-emerald-800">
              <BrandIcon name="checkCircle" size={20} />
              <h2 className="text-sm font-extrabold">
                Hallazgo Registrado · {submittedFinding.id_hallazgo}
              </h2>
            </div>
            <p className="text-xs text-[var(--token-text-secondary)] leading-relaxed">
              El activo <strong>{submittedFinding.id_activo}</strong> cambió a estado{' '}
              <span className="font-mono font-bold text-amber-800">EN_TRANSITO / HALLAZGO_EXTERNO</span>{' '}
              y se notificó automáticamente al supervisor de{' '}
              <strong>{submittedFinding.area_propietaria}</strong>.
            </p>
            <div className="rounded-lg bg-white border border-emerald-200 p-3 text-[11px] space-y-1">
              <div>
                <strong>Motivo:</strong> {submittedFinding.motivo.replace(/_/g, ' ')}
              </div>
              <div>
                <strong>Ubicación reportada:</strong> {submittedFinding.ubicacion_encontrada}
              </div>
              <div>
                <strong>Canal verificado:</strong> {submittedFinding.origen_acceso}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setSubmittedFinding(null);
                setUbicacion('');
                setNotas('');
                setPhotoDataUrl(null);
              }}
              className="w-full py-2 rounded-lg bg-[var(--token-brand-primary)] text-white text-xs font-bold cursor-pointer"
            >
              Reportar otro hallazgo
            </button>
          </Card>
        ) : (
          <Card className="p-4">
            {context?.success && !context.can_submit ? (
              <div className="space-y-3 text-center py-4">
                <BrandIcon name="lock" size={24} className="mx-auto text-rose-600" />
                <p className="text-xs font-bold text-[var(--token-text-primary)]">
                  {context.access_error === 'SSO_REQUIRED_BY_TENANT_POLICY'
                    ? 'Esta planta exige inicio de sesión corporativo (SSO)'
                    : 'Se requiere escanear la etiqueta QR firmada (HMAC) oficial'}
                </p>
                <p className="text-[11px] text-[var(--token-text-muted)]">
                  {context.access_error === 'SSO_REQUIRED_BY_TENANT_POLICY'
                    ? 'El administrador InfoSec restringió el reporte anónimo por QR. Inicia sesión corporativa para continuar.'
                    : 'Para evitar reportes falsos o spam, escanea el código QR impreso en el equipo o ingresa el token HMAC.'}
                </p>
                {context.access_error === 'INVALID_OR_MISSING_QR_HMAC' && (
                  <div className="flex gap-2 pt-2">
                    <input
                      type="text"
                      value={hmacToken}
                      onChange={(e) => setHmacToken(e.target.value)}
                      placeholder="Token HMAC del QR (20 caracteres)"
                      className="flex-1 rounded-lg border border-[var(--token-border-strong)] px-3 py-1.5 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => loadAssetContext(assetCode, hmacToken)}
                      className="px-3 py-1.5 rounded-lg bg-[var(--token-brand-primary)] text-white text-xs font-bold cursor-pointer"
                    >
                      Verificar
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-[var(--token-text-secondary)] mb-1">
                    1. Motivo del Hallazgo *
                  </label>
                  <EnterpriseSelect
                    value={motivo}
                    onChange={(v) => setMotivo(v as TriajeFindingReason)}
                    options={TRIAJE_REASON_CATALOG.map((r) => ({
                      value: r.value,
                      label: r.label,
                      description: r.description,
                      badge: r.badge,
                      badgeTone: r.value === 'EXTRAVIADO_FUERA_DE_ZONA' ? 'amber' : 'rose',
                    }))}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[var(--token-text-secondary)] mb-1">
                    2. Ubicación física donde se encontró *
                  </label>
                  <input
                    type="text"
                    required
                    value={ubicacion}
                    onChange={(e) => setUbicacion(e.target.value)}
                    placeholder="Ej. Pasillo Embarques Puerta 4 / Línea Ensamble B"
                    className="w-full rounded-lg border border-[var(--token-border-strong)] bg-[var(--token-surface-card)] px-3 py-2 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--token-text-secondary)] mb-1">
                      3. Tu nombre / No. empleado *
                    </label>
                    <input
                      type="text"
                      required
                      value={reportadoPor}
                      onChange={(e) => setReportadoPor(e.target.value)}
                      placeholder="Ej. Carlos Mendoza (#4021)"
                      className="w-full rounded-lg border border-[var(--token-border-strong)] bg-[var(--token-surface-card)] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--token-text-secondary)] mb-1">
                      Tu área / turno (opcional)
                    </label>
                    <input
                      type="text"
                      value={areaReportante}
                      onChange={(e) => setAreaReportante(e.target.value)}
                      placeholder="Ej. Logística T2"
                      className="w-full rounded-lg border border-[var(--token-border-strong)] bg-[var(--token-surface-card)] px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[var(--token-text-secondary)] mb-1">
                    Notas adicionales (opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={notas}
                    onChange={(e) => setNotas(e.target.value)}
                    placeholder="Ej. Cable de tierra desconectado o equipo sin etiqueta de calibración..."
                    className="w-full rounded-lg border border-[var(--token-border-strong)] bg-[var(--token-surface-card)] px-3 py-2 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-[var(--token-text-secondary)]">
                    Evidencia fotográfica opcional (cámara o galería)
                  </label>
                  <label className="block rounded-xl border border-dashed border-[var(--token-border-strong)] p-3 text-center hover:bg-[var(--token-surface-subtle)] cursor-pointer text-xs font-semibold text-[var(--token-text-secondary)]">
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                    <span>{photoDataUrl ? '📷 Cambiar fotografía adjunta' : '📷 Tomar o adjuntar fotografía'}</span>
                  </label>
                  {photoDataUrl && (
                    <div className="relative w-24 h-24 rounded-lg overflow-hidden border border-[var(--token-border-subtle)]">
                      <img src={photoDataUrl} alt="Evidencia hallazgo" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setPhotoDataUrl(null)}
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting || !context?.success}
                  className="w-full py-2.5 rounded-xl bg-[var(--token-brand-primary)] hover:opacity-95 text-white text-xs font-extrabold shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Notificando al supervisor...' : 'Enviar Reporte de Hallazgo al Área Dueña'}
                </button>
              </form>
            )}
          </Card>
        )}

        <p className="text-center text-[10px] text-[var(--token-text-muted)]">
          Vista pública aislada (solo escritura con protección anti-spam) · No expone auditorías ni SOPs confidenciales.
        </p>
      </div>
    </div>
  );
};
