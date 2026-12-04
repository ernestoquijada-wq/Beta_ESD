import type { ReportTemplateConfig, TabularReportContext } from './multiFormatReportExporter';

export type GoogleWorkspaceTarget = 'GOOGLE_SHEETS' | 'GOOGLE_DOCS' | 'GOOGLE_SLIDES';

export interface GoogleWorkspaceSessionInfo {
  connected: boolean;
  email: string | null;
  name: string | null;
  picture?: string | null;
  expiresAt: number | null;
  clientIdSource: 'CORPORATE_BYO' | 'PLATFORM' | 'NONE';
  hostedDomain: string | null;
  driveApiVersion: string;
}

export interface GoogleWorkspacePublishResult {
  published: boolean;
  needsClientIdSetup?: boolean;
  url?: string;
  fileId?: string;
  folderName?: string;
  accountEmail?: string | null;
  message: string;
}

export interface GooglePickerFolderResult {
  folderId: string;
  folderName: string;
}

const GIS_CLIENT_URL = 'https://accounts.google.com/gsi/client';
const GAPI_CLIENT_URL = 'https://apis.google.com/js/api.js';
const GOOGLE_OAUTH_SCOPES = 'https://www.googleapis.com/auth/drive.file openid email profile';
const DEFAULT_DRIVE_API_VERSION = 'v3';
const DEFAULT_REPORT_FOLDER_NAME = 'Reportes ESD Control';
const SESSION_META_STORAGE_KEY = 'esd_google_workspace_session_meta_v1';

interface CachedGoogleSession {
  accessToken: string;
  expiresAt: number;
  clientId: string;
  hostedDomain: string | null;
  email: string | null;
  name: string | null;
  picture?: string | null;
}

let cachedSession: CachedGoogleSession | null = null;
let gisLoadPromise: Promise<void> | null = null;
let gapiLoadPromise: Promise<void> | null = null;

function getPlatformGoogleClientId(): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    return String(env?.VITE_GOOGLE_OAUTH_CLIENT_ID || '').trim();
  } catch {
    return '';
  }
}

function getPlatformGooglePickerApiKey(): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    return String(env?.VITE_GOOGLE_PICKER_API_KEY || '').trim();
  } catch {
    return '';
  }
}

export function resolveGoogleClientConfig(cfg: ReportTemplateConfig): {
  clientId: string;
  source: 'CORPORATE_BYO' | 'PLATFORM' | 'NONE';
  hostedDomain: string | null;
  pickerApiKey: string;
  appId: string;
  driveApiVersion: string;
} {
  const corporateId = String(cfg.googleOAuthClientId || '').trim();
  const platformId = getPlatformGoogleClientId();
  const useCorporate =
    cfg.googleWorkspaceAuthMode === 'CORPORATE_BYO'
      ? Boolean(corporateId)
      : Boolean(corporateId && !platformId);

  const clientId = useCorporate ? corporateId : platformId || corporateId;
  const source: 'CORPORATE_BYO' | 'PLATFORM' | 'NONE' = clientId
    ? useCorporate || (!platformId && Boolean(corporateId))
      ? 'CORPORATE_BYO'
      : 'PLATFORM'
    : 'NONE';

  const rawVersion = String(cfg.googleDriveApiVersion || DEFAULT_DRIVE_API_VERSION).trim();
  const driveApiVersion = /^v\d+$/i.test(rawVersion) ? rawVersion.toLowerCase() : DEFAULT_DRIVE_API_VERSION;

  const rawDomain = String(cfg.googleHostedDomain || '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase();

  return {
    clientId,
    source,
    hostedDomain: rawDomain || null,
    pickerApiKey: String(cfg.googlePickerApiKey || '').trim() || getPlatformGooglePickerApiKey(),
    appId: String(cfg.googleAppId || '').trim(),
    driveApiVersion,
  };
}

function persistSessionMeta(meta: { email: string | null; name: string | null } | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!meta) {
      window.sessionStorage.removeItem(SESSION_META_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(SESSION_META_STORAGE_KEY, JSON.stringify(meta));
    }
  } catch {
    // Ignore storage errors
  }
}

function readStoredSessionMeta(): { email: string | null; name: string | null } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_META_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as { email: string | null; name: string | null };
  } catch {
    return null;
  }
}

export function getGoogleWorkspaceSessionInfo(cfg: ReportTemplateConfig): GoogleWorkspaceSessionInfo {
  const resolved = resolveGoogleClientConfig(cfg);
  const now = Date.now();
  const isTokenValid = Boolean(
    cachedSession &&
      cachedSession.clientId === resolved.clientId &&
      cachedSession.expiresAt > now + 30_000
  );

  if (isTokenValid && cachedSession) {
    return {
      connected: true,
      email: cachedSession.email,
      name: cachedSession.name,
      picture: cachedSession.picture,
      expiresAt: cachedSession.expiresAt,
      clientIdSource: resolved.source,
      hostedDomain: resolved.hostedDomain,
      driveApiVersion: resolved.driveApiVersion,
    };
  }

  const stored = readStoredSessionMeta();
  return {
    connected: false,
    email: stored?.email || null,
    name: stored?.name || null,
    expiresAt: null,
    clientIdSource: resolved.source,
    hostedDomain: resolved.hostedDomain,
    driveApiVersion: resolved.driveApiVersion,
  };
}

export function isGoogleWorkspaceClientConfigured(cfg: ReportTemplateConfig): boolean {
  return Boolean(resolveGoogleClientConfig(cfg).clientId);
}

function loadExternalScript(src: string, markerAttr: string): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Workspace OAuth solo está disponible en el navegador.'));
  }
  return new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[${markerAttr}="true"]`);
    if (existing) {
      if (existing.dataset.loaded === 'true') {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error(`No se pudo cargar ${src}`)), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.defer = true;
    script.setAttribute(markerAttr, 'true');
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve();
    };
    script.onerror = () => {
      script.remove();
      reject(new Error(`No se pudo cargar ${src}. Verifica conectividad HTTPS y bloqueadores.`));
    };
    document.head.appendChild(script);
  });
}

async function ensureGisLoaded(): Promise<void> {
  const w = window as unknown as { google?: { accounts?: { oauth2?: unknown } } };
  if (w.google?.accounts?.oauth2) return;
  if (!gisLoadPromise) {
    gisLoadPromise = loadExternalScript(GIS_CLIENT_URL, 'data-google-gis').catch((err) => {
      gisLoadPromise = null;
      throw err;
    });
  }
  await gisLoadPromise;
}

async function ensureGooglePickerLoaded(): Promise<void> {
  const w = window as unknown as {
    gapi?: { load: (name: string, opts: { callback: () => void; onerror: () => void }) => void };
    google?: { picker?: unknown };
  };
  if (w.google?.picker) return;
  if (!gapiLoadPromise) {
    gapiLoadPromise = loadExternalScript(GAPI_CLIENT_URL, 'data-google-gapi').catch((err) => {
      gapiLoadPromise = null;
      throw err;
    });
  }
  await gapiLoadPromise;

  await new Promise<void>((resolve, reject) => {
    const gapi = (window as unknown as {
      gapi?: { load: (name: string, opts: { callback: () => void; onerror: () => void }) => void };
    }).gapi;
    if (!gapi?.load) {
      reject(new Error('Google API Loader (gapi) no se inicializó correctamente.'));
      return;
    }
    gapi.load('picker', {
      callback: () => resolve(),
      onerror: () => reject(new Error('No se pudo cargar el módulo dinámico de Google Picker.')),
    });
  });
}

async function fetchGoogleUserProfile(
  accessToken: string
): Promise<{ email: string | null; name: string | null; picture?: string | null }> {
  try {
    const resp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!resp.ok) return { email: null, name: null };
    const data = (await resp.json()) as { email?: string; name?: string; picture?: string };
    return {
      email: data.email || null,
      name: data.name || null,
      picture: data.picture || null,
    };
  } catch {
    return { email: null, name: null };
  }
}

export async function requestGoogleOAuthToken(
  cfg: ReportTemplateConfig,
  options?: { forceAccountSelect?: boolean }
): Promise<CachedGoogleSession> {
  const resolved = resolveGoogleClientConfig(cfg);
  if (!resolved.clientId) {
    throw new Error('NO_GOOGLE_CLIENT_ID');
  }

  if (
    !options?.forceAccountSelect &&
    cachedSession &&
    cachedSession.clientId === resolved.clientId &&
    cachedSession.hostedDomain === resolved.hostedDomain &&
    cachedSession.expiresAt > Date.now() + 60_000
  ) {
    return cachedSession;
  }

  await ensureGisLoaded();

  type GisTokenClientConfig = {
    client_id: string;
    scope: string;
    hd?: string;
    hint?: string;
    callback: (resp: { access_token?: string; expires_in?: number; error?: string; error_description?: string }) => void;
    error_callback?: (err: { type?: string; message?: string }) => void;
  };
  const w = window as unknown as {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (cfg: GisTokenClientConfig) => {
            requestAccessToken: (opts?: { prompt?: string }) => void;
          };
        };
      };
    };
  };
  const oauth2 = w.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Identity Services no pudo inicializarse en este navegador.');
  }

  const stored = readStoredSessionMeta();
  const tokenResponse = await new Promise<{ accessToken: string; expiresIn: number }>((resolve, reject) => {
    const tokenConfig: GisTokenClientConfig = {
      client_id: resolved.clientId,
      scope: GOOGLE_OAUTH_SCOPES,
      ...(resolved.hostedDomain ? { hd: resolved.hostedDomain } : {}),
      ...(!options?.forceAccountSelect && stored?.email ? { hint: stored.email } : {}),
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(
            new Error(
              resp.error_description ||
                resp.error ||
                'Autorización de Google cancelada por el usuario.'
            )
          );
          return;
        }
        resolve({
          accessToken: resp.access_token,
          expiresIn: Math.max(300, Number(resp.expires_in || 3500)),
        });
      },
      error_callback: (err) => {
        reject(new Error(err?.message || err?.type || 'Se cerró la ventana de inicio de sesión de Google.'));
      },
    };

    const client = oauth2.initTokenClient(tokenConfig);
    client.requestAccessToken({
      prompt: options?.forceAccountSelect ? 'select_account consent' : '',
    });
  });

  const profile = await fetchGoogleUserProfile(tokenResponse.accessToken);
  if (
    resolved.hostedDomain &&
    profile.email &&
    !profile.email.toLowerCase().endsWith(`@${resolved.hostedDomain}`)
  ) {
    await disconnectGoogleWorkspaceAccount();
    throw new Error(
      `Política de privacidad corporativa: la cuenta "${profile.email}" no pertenece al dominio autorizado @${resolved.hostedDomain}.`
    );
  }

  cachedSession = {
    accessToken: tokenResponse.accessToken,
    expiresAt: Date.now() + tokenResponse.expiresIn * 1000,
    clientId: resolved.clientId,
    hostedDomain: resolved.hostedDomain,
    email: profile.email,
    name: profile.name,
    picture: profile.picture,
  };
  persistSessionMeta({ email: profile.email, name: profile.name });
  return cachedSession;
}

export async function connectGoogleWorkspaceAccount(
  cfg: ReportTemplateConfig,
  forceAccountSelect = true
): Promise<GoogleWorkspaceSessionInfo> {
  await requestGoogleOAuthToken(cfg, { forceAccountSelect });
  return getGoogleWorkspaceSessionInfo(cfg);
}

export async function disconnectGoogleWorkspaceAccount(): Promise<void> {
  const token = cachedSession?.accessToken;
  cachedSession = null;
  persistSessionMeta(null);
  if (!token || typeof window === 'undefined') return;
  try {
    const w = window as unknown as {
      google?: { accounts?: { oauth2?: { revoke: (t: string, cb?: () => void) => void } } };
    };
    w.google?.accounts?.oauth2?.revoke(token, () => {});
  } catch {
    // Ignore revoke error
  }
}

/**
 * Abre el Google Picker dinámico (versión evergreen vía gapi.load('picker'))
 * con soporte para carpetas en Mi Unidad y Unidades Compartidas corporativas.
 */
export async function openGoogleDriveFolderPicker(
  cfg: ReportTemplateConfig
): Promise<GooglePickerFolderResult | null> {
  const resolved = resolveGoogleClientConfig(cfg);
  if (!resolved.clientId) {
    throw new Error('Configura primero un Google OAuth Client ID para abrir Google Picker.');
  }
  if (!resolved.pickerApiKey) {
    throw new Error(
      'Ingresa una Google Picker API Key (restringida a tu dominio HTTP) para navegar carpetas y Unidades Compartidas con Google Picker.'
    );
  }

  const session = await requestGoogleOAuthToken(cfg);
  await ensureGooglePickerLoaded();

  type PickerView = {
    setIncludeFolders: (v: boolean) => PickerView;
    setSelectFolderEnabled: (v: boolean) => PickerView;
    setMimeTypes: (m: string) => PickerView;
  };
  type PickerBuilder = {
    setOAuthToken: (t: string) => PickerBuilder;
    setDeveloperKey: (k: string) => PickerBuilder;
    setAppId: (id: string) => PickerBuilder;
    setTitle: (title: string) => PickerBuilder;
    enableFeature: (f: unknown) => PickerBuilder;
    addView: (v: PickerView) => PickerBuilder;
    setCallback: (cb: (data: { action?: string; docs?: Array<{ id?: string; name?: string }> }) => void) => PickerBuilder;
    build: () => { setVisible: (v: boolean) => void };
  };
  const googlePicker = (window as unknown as {
    google?: {
      picker?: {
        ViewId: { FOLDERS: unknown };
        Feature: { SUPPORT_DRIVES: unknown };
        Action: { PICKED: string; CANCEL: string };
        DocsView: new (viewId: unknown) => PickerView;
        PickerBuilder: new () => PickerBuilder;
      };
    };
  }).google?.picker;

  if (!googlePicker) {
    throw new Error('El módulo de Google Picker no está disponible en window.google.picker.');
  }

  return new Promise<GooglePickerFolderResult | null>((resolve) => {
    const foldersView = new googlePicker.DocsView(googlePicker.ViewId.FOLDERS)
      .setIncludeFolders(true)
      .setSelectFolderEnabled(true)
      .setMimeTypes('application/vnd.google-apps.folder');

    const builder = new googlePicker.PickerBuilder()
      .setTitle('Seleccionar carpeta o Unidad Compartida destino (Reportes ESD)')
      .setOAuthToken(session.accessToken)
      .setDeveloperKey(resolved.pickerApiKey)
      .enableFeature(googlePicker.Feature.SUPPORT_DRIVES)
      .addView(foldersView)
      .setCallback((data) => {
        if (data.action === googlePicker.Action.PICKED && data.docs?.[0]?.id) {
          resolve({
            folderId: data.docs[0].id,
            folderName: data.docs[0].name || 'Carpeta seleccionada en Drive',
          });
        } else if (data.action === googlePicker.Action.CANCEL) {
          resolve(null);
        }
      });

    if (resolved.appId) {
      builder.setAppId(resolved.appId);
    }

    builder.build().setVisible(true);
  });
}

async function ensureDefaultReportsFolder(
  accessToken: string,
  driveApiVersion: string,
  folderName = DEFAULT_REPORT_FOLDER_NAME
): Promise<{ id: string; name: string } | null> {
  try {
    const escapedName = folderName.replace(/'/g, "\\'");
    const query = encodeURIComponent(
      `mimeType='application/vnd.google-apps.folder' and name='${escapedName}' and trashed=false`
    );
    const searchResp = await fetch(
      `https://www.googleapis.com/drive/${driveApiVersion}/files?q=${query}&fields=files(id,name)&supportsAllDrives=true&includeItemsFromAllDrives=true&pageSize=1`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (searchResp.ok) {
      const found = (await searchResp.json()) as { files?: Array<{ id: string; name: string }> };
      if (found.files?.[0]?.id) {
        return found.files[0];
      }
    }

    const createResp = await fetch(
      `https://www.googleapis.com/drive/${driveApiVersion}/files?fields=id,name&supportsAllDrives=true`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json; charset=UTF-8',
        },
        body: JSON.stringify({
          name: folderName,
          mimeType: 'application/vnd.google-apps.folder',
        }),
      }
    );
    if (!createResp.ok) return null;
    const created = (await createResp.json()) as { id?: string; name?: string };
    return created.id ? { id: created.id, name: created.name || folderName } : null;
  } catch {
    return null;
  }
}

function buildMultipartDriveBody(
  metadata: Record<string, unknown>,
  mediaContentType: string,
  mediaBytes: Uint8Array
): { body: Blob; boundary: string } {
  const boundary = `esd_gws_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const metaPart =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${mediaContentType}\r\n\r\n`;
  const closingPart = `\r\n--${boundary}--`;
  const body = new Blob([metaPart, mediaBytes as BlobPart, closingPart], {
    type: `multipart/related; boundary=${boundary}`,
  });
  return { body, boundary };
}

/**
 * Publicador nativo directo a Google Drive API (versión parametrizada, default v3)
 * con soporte de Unidades Compartidas (supportsAllDrives=true) y conversión nativa
 * a Google Sheets, Google Docs y Google Slides sin descargas locales ni Apps Script.
 */
export async function publishToGoogleWorkspaceNative(params: {
  target: GoogleWorkspaceTarget;
  ctx: TabularReportContext;
  cfg: ReportTemplateConfig;
  xlsxBytes: () => Uint8Array;
  pptxBytes: () => Uint8Array;
  htmlContent: () => string;
}): Promise<GoogleWorkspacePublishResult> {
  const { target, ctx, cfg } = params;
  const resolved = resolveGoogleClientConfig(cfg);

  if (!resolved.clientId) {
    return {
      published: false,
      needsClientIdSetup: true,
      message:
        'Configura tu Google OAuth Client ID (plataforma o corporativo) para autorizar tu cuenta y generar reportes nativos directo en Google Drive.',
    };
  }

  const session = await requestGoogleOAuthToken(cfg);
  const stamp = new Date().toISOString().slice(0, 10);
  const fileTitle = `${ctx.title} — ${stamp}`;
  const encoder = new TextEncoder();

  const spec =
    target === 'GOOGLE_SHEETS'
      ? {
          googleMime: 'application/vnd.google-apps.spreadsheet',
          sourceMime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          bytes: params.xlsxBytes(),
          fallbackBaseUrl: 'https://docs.google.com/spreadsheets/d/',
          label: 'Google Sheets',
        }
      : target === 'GOOGLE_DOCS'
        ? {
            googleMime: 'application/vnd.google-apps.document',
            sourceMime: 'text/html; charset=UTF-8',
            bytes: encoder.encode(params.htmlContent()),
            fallbackBaseUrl: 'https://docs.google.com/document/d/',
            label: 'Google Docs',
          }
        : {
            googleMime: 'application/vnd.google-apps.presentation',
            sourceMime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
            bytes: params.pptxBytes(),
            fallbackBaseUrl: 'https://docs.google.com/presentation/d/',
            label: 'Google Slides',
          };

  let parentFolderId = cfg.googleTargetFolderId?.trim() || null;
  let parentFolderName = cfg.googleTargetFolderName?.trim() || null;

  if (!parentFolderId && cfg.googleAutoCreateFolder !== false) {
    const autoFolder = await ensureDefaultReportsFolder(
      session.accessToken,
      resolved.driveApiVersion,
      DEFAULT_REPORT_FOLDER_NAME
    );
    if (autoFolder) {
      parentFolderId = autoFolder.id;
      parentFolderName = autoFolder.name;
    }
  }

  const metadata: Record<string, unknown> = {
    name: fileTitle,
    mimeType: spec.googleMime,
    ...(parentFolderId ? { parents: [parentFolderId] } : {}),
  };

  const { body, boundary } = buildMultipartDriveBody(metadata, spec.sourceMime, spec.bytes);

  const response = await fetch(
    `https://www.googleapis.com/upload/drive/${resolved.driveApiVersion}/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );

  if (!response.ok) {
    if (response.status === 401) {
      cachedSession = null;
    }
    const errText = await response.text().catch(() => '');
    throw new Error(
      `Google Drive API (${resolved.driveApiVersion}) respondió ${response.status}: ${errText.slice(0, 180)}`
    );
  }

  const data = (await response.json()) as { id?: string; webViewLink?: string };
  const url = data.webViewLink || (data.id ? `${spec.fallbackBaseUrl}${data.id}/edit` : undefined);
  if (url && typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  const folderSuffix = parentFolderName ? ` en "${parentFolderName}"` : '';
  const acctSuffix = session.email ? ` (${session.email})` : '';

  return {
    published: true,
    url,
    fileId: data.id,
    folderName: parentFolderName || undefined,
    accountEmail: session.email,
    message: `${spec.label} generado automáticamente${folderSuffix}${acctSuffix} con toda la información.`,
  };
}
