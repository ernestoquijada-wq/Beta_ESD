import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useEnterpriseContext } from '../../core/context/EnterpriseProviders';
import { BrandIcon, Card, Switch } from '../../shared/ui/EnterpriseDesignSystem';
import { EnterpriseSelect } from '../../shared/ui/EnterpriseSelect';
import {
  connectGoogleWorkspaceAccount,
  disconnectGoogleWorkspaceAccount,
  getGoogleWorkspaceSessionInfo,
  openGoogleDriveFolderPicker,
} from '../../shared/utils/googleWorkspacePublisher';
import {
  getActiveReportTemplateConfig,
  setActiveReportTemplateConfig,
  type ReportTemplateConfig,
} from '../../shared/utils/multiFormatReportExporter';

/**
 * Panel exclusivo para Administradores dentro de Configuración y SSO → SSO Entra ID & BYOS.
 * Administra la integración Google Workspace OAuth 2.0 (Direct-to-Drive), Google Picker dinámico,
 * candado de dominio corporativo (hd) y carpeta/Unidad Compartida destino para reportes.
 */
export const GoogleWorkspaceSsoConfigCard: React.FC = () => {
  const { repositories, brandingTheme, revalidateWorkspace } = useEnterpriseContext();

  const persisted = (brandingTheme?.ui as Record<string, unknown> | undefined)?.report_template_config as
    | Partial<ReportTemplateConfig>
    | undefined;

  const [config, setConfig] = useState<ReportTemplateConfig>(() => ({
    ...getActiveReportTemplateConfig(),
    ...(persisted || {}),
  }));
  const [saving, setSaving] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [sessionTick, setSessionTick] = useState(0);
  const [showChecklist, setShowChecklist] = useState(false);

  useEffect(() => {
    if (persisted) {
      const merged = setActiveReportTemplateConfig(persisted);
      setConfig(merged);
    }
  }, [persisted]);

  const googleSession = useMemo(
    () => getGoogleWorkspaceSessionInfo(config),
    [config, sessionTick]
  );

  const originUrl =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5174';

  const handleSave = async () => {
    setSaving(true);
    try {
      const latestBase = getActiveReportTemplateConfig();
      const merged = setActiveReportTemplateConfig({
        ...latestBase,
        googleWorkspaceAuthMode: config.googleWorkspaceAuthMode,
        googleOAuthClientId: config.googleOAuthClientId?.trim() || null,
        googleHostedDomain: config.googleHostedDomain?.trim().replace(/^@+/, '') || null,
        googlePickerApiKey: config.googlePickerApiKey?.trim() || null,
        googleAppId: config.googleAppId?.trim() || null,
        googleDriveApiVersion: config.googleDriveApiVersion?.trim() || 'v3',
        googleTargetFolderId: config.googleTargetFolderId || null,
        googleTargetFolderName: config.googleTargetFolderName || null,
        googleAutoCreateFolder: config.googleAutoCreateFolder !== false,
      });
      setConfig(merged);
      setSessionTick((t) => t + 1);

      const res = await repositories.admin.saveBranding({
        ui: { report_template_config: merged },
      });
      if (res?.success) {
        toast.success('Integración Google Workspace guardada en SSO', {
          description:
            'Los usuarios ya pueden generar reportes nativos directo en Google Sheets, Docs y Slides.',
        });
        await revalidateWorkspace({ forceRefresh: true });
      } else {
        toast.warning('Configuración de Google Workspace guardada localmente');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConnectGoogle = async () => {
    setActiveReportTemplateConfig({
      ...getActiveReportTemplateConfig(),
      ...config,
    });
    setGoogleBusy(true);
    try {
      const info = await connectGoogleWorkspaceAccount(config, true);
      setSessionTick((t) => t + 1);
      toast.success('Cuenta Google Workspace autorizada', {
        description: info.email
          ? `Conectado como ${info.email} (Drive ${info.driveApiVersion}).`
          : `Permisos activos para Google Drive ${info.driveApiVersion}.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === 'NO_GOOGLE_CLIENT_ID') {
        toast.warning('Ingresa primero tu Google OAuth 2.0 Client ID corporativo');
      } else {
        toast.error('No se pudo conectar con Google Workspace', { description: msg });
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    await disconnectGoogleWorkspaceAccount();
    setSessionTick((t) => t + 1);
    toast.info('Sesión de Google Workspace desconectada');
  };

  const handlePickDriveFolder = async () => {
    setActiveReportTemplateConfig({
      ...getActiveReportTemplateConfig(),
      ...config,
    });
    setGoogleBusy(true);
    try {
      const picked = await openGoogleDriveFolderPicker(config);
      setSessionTick((t) => t + 1);
      if (picked) {
        setConfig((prev) => ({
          ...prev,
          googleTargetFolderId: picked.folderId,
          googleTargetFolderName: picked.folderName,
        }));
        toast.success(`Destino seleccionado: ${picked.folderName}`, {
          description: 'Pulsa "Guardar Integración Google" para aplicarlo a toda la organización.',
        });
      }
    } catch (err) {
      toast.error('No se pudo abrir Google Picker', {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <Card className="p-5 border-t-[3px] border-t-[#0F4C81] space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <BrandIcon name="globe" size={18} duotone badged />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-extrabold text-slate-900">
                Integración Google Workspace (OAuth 2.0 · Direct-to-Drive &amp; Google Picker)
              </h3>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                  googleSession.connected
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : googleSession.clientIdSource !== 'NONE'
                      ? 'bg-sky-50 text-[#0F4C81] border border-sky-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {googleSession.connected
                  ? `● Conectado (${googleSession.email || 'Google Drive'})`
                  : googleSession.clientIdSource === 'CORPORATE_BYO'
                    ? 'OAuth Corporativo Configurado'
                    : googleSession.clientIdSource === 'PLATFORM'
                      ? 'OAuth Plataforma Activo'
                      : 'No conectado'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Configuración exclusiva de TI/Administración. Permite a los usuarios exportar reportes directo a su Google Drive o Unidad Compartida corporativa en Google Sheets, Docs y Slides sin pasar por servidores intermedios.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0F4C81] hover:bg-[#0B3B64] text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
        >
          <BrandIcon name="check" size={13} />
          <span>{saving ? 'Guardando...' : 'Guardar Integración Google'}</span>
        </button>
      </div>

      {/* Estado de sesión de prueba del Administrador */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
        <div className="min-w-0">
          <div className="font-bold text-slate-800">
            {googleSession.connected
              ? `Sesión verificada: ${googleSession.email || 'Cuenta Google activa'}`
              : 'Prueba de autorización OAuth 2.0 en este navegador'}
          </div>
          <div className="text-[11px] text-slate-500">
            GIS OAuth 2.0 &amp; Google Picker dinámicos · Drive API <code>{googleSession.driveApiVersion}</code>
            {googleSession.hostedDomain ? ` · Restringido a @${googleSession.hostedDomain}` : ''}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={googleBusy}
            onClick={() => void handleConnectGoogle()}
            className="px-3 py-1.5 rounded-lg bg-[#0F4C81] hover:bg-[#0B3B64] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
          >
            {googleBusy ? 'Autorizando...' : googleSession.connected ? 'Cambiar cuenta' : 'Probar Conexión Google'}
          </button>
          {googleSession.connected && (
            <button
              type="button"
              onClick={() => void handleDisconnectGoogle()}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold cursor-pointer"
            >
              Desconectar
            </button>
          )}
        </div>
      </div>

      {/* Parámetros corporativos de identidad y privacidad */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 text-xs">
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">
            Modelo de Privacidad OAuth
          </label>
          <EnterpriseSelect
            value={config.googleWorkspaceAuthMode || 'PLATFORM_DEFAULT'}
            onChange={(v) =>
              setConfig({
                ...config,
                googleWorkspaceAuthMode: v as 'PLATFORM_DEFAULT' | 'CORPORATE_BYO',
              })
            }
            options={[
              { value: 'PLATFORM_DEFAULT', label: 'Estándar Plataforma (OAuth global)' },
              { value: 'CORPORATE_BYO', label: 'Corporativo BYO Google Workspace (Interno / DLP)' },
            ]}
            searchable={false}
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-[11px] font-bold text-slate-600 mb-1">
            Google OAuth 2.0 Client ID (Aplicación Web · sin Client Secret)
          </label>
          <input
            type="text"
            value={config.googleOAuthClientId || ''}
            onChange={(e) => setConfig({ ...config, googleOAuthClientId: e.target.value || null })}
            placeholder="1234567890-abcdef.apps.googleusercontent.com"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">
            Dominio Corporativo permitido (hd · bloquea Gmail personal)
          </label>
          <input
            type="text"
            value={config.googleHostedDomain || ''}
            onChange={(e) => setConfig({ ...config, googleHostedDomain: e.target.value || null })}
            placeholder="ej. tuempresa.com"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">
            Versión Drive API (dinámica / parametrizada)
          </label>
          <input
            type="text"
            value={config.googleDriveApiVersion || 'v3'}
            onChange={(e) => setConfig({ ...config, googleDriveApiVersion: e.target.value || 'v3' })}
            placeholder="v3"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">
            Google Cloud App ID / Project Number (opcional)
          </label>
          <input
            type="text"
            value={config.googleAppId || ''}
            onChange={(e) => setConfig({ ...config, googleAppId: e.target.value || null })}
            placeholder="ej. 987654321012"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono"
          />
        </div>

        <div className="md:col-span-2 xl:col-span-3">
          <label className="block text-[11px] font-bold text-slate-600 mb-1">
            Google Picker API Key (para seleccionar carpetas y Unidades Compartidas corporativas)
          </label>
          <input
            type="text"
            value={config.googlePickerApiKey || ''}
            onChange={(e) => setConfig({ ...config, googlePickerApiKey: e.target.value || null })}
            placeholder="AIzaSy... (restringida por HTTP Referrer a tu dominio)"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono"
          />
        </div>
      </div>

      {/* Carpeta o Unidad Compartida destino */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="font-bold text-slate-800">
              Carpeta / Unidad Compartida destino en Google Drive
            </div>
            <div className="text-[11px] text-slate-500">
              {config.googleTargetFolderName
                ? `Destino organizacional fijado: ${config.googleTargetFolderName}`
                : config.googleAutoCreateFolder !== false
                  ? 'Automático: crea y reutiliza la carpeta "Reportes ESD Control" en la nube del usuario'
                  : 'Raíz de Mi Unidad del usuario'}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={googleBusy}
              onClick={() => void handlePickDriveFolder()}
              className="px-3 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[#0F4C81] text-[11px] font-bold cursor-pointer disabled:opacity-50"
            >
              Elegir con Google Picker
            </button>
            {config.googleTargetFolderId && (
              <button
                type="button"
                onClick={() =>
                  setConfig({
                    ...config,
                    googleTargetFolderId: null,
                    googleTargetFolderName: null,
                  })
                }
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[11px] font-bold cursor-pointer"
              >
                Restablecer
              </button>
            )}
          </div>
        </div>

        {!config.googleTargetFolderId && (
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 text-[11px]">
            <span className="font-semibold text-slate-700">
              Crear/usar carpeta automática &quot;Reportes ESD Control&quot; en el Drive del usuario
            </span>
            <Switch
              size="sm"
              checked={config.googleAutoCreateFolder !== false}
              onChange={(next) => setConfig({ ...config, googleAutoCreateFolder: next })}
            />
          </div>
        )}
      </div>

      {/* Checklist técnico plegable solo para TI */}
      <div className="pt-1">
        <button
          type="button"
          onClick={() => setShowChecklist((v) => !v)}
          className="text-[11px] font-bold text-[#0F4C81] hover:underline cursor-pointer inline-flex items-center gap-1"
        >
          <BrandIcon name={showChecklist ? 'chevronDown' : 'chevronRight'} size={12} />
          <span>Guía técnica para TI (Google Cloud Console · 3 pasos)</span>
        </button>
        {showChecklist && (
          <div className="mt-2 rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-600 space-y-1">
            <div>1. En Google Cloud Console habilita <strong>Google Drive API</strong> y <strong>Google Picker API</strong>.</div>
            <div>
              2. En <em>Credenciales → ID de cliente OAuth 2.0 (Aplicación Web)</em> agrega como Origen autorizado de JavaScript:{' '}
              <code className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono text-[#0F4C81]">
                {originUrl}
              </code>.
            </div>
            <div>
              3. Configura la pantalla de consentimiento OAuth como <strong>Interna</strong> para garantizar que los reportes solo se guarden dentro de tu organización Google Workspace (alcance mínimo <code>drive.file</code>).
            </div>
          </div>
        )}
      </div>
    </Card>
  );
};
