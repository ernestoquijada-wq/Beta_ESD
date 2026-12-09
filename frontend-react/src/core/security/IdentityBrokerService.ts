import {
  CorporateJwtClaims,
  CorporateRole,
  CorporateUserSession,
  IdentityProviderType,
  ModuleId,
  PlaneScope
} from '../types/domain';
import { getViteEnv } from '../config/viteEnv';

/**
 * ============================================================================
 * 🔐 IDENTITY BROKER SERVICE (AWS COGNITO / AUTH0 OIDC + SAML 2.0)
 * ============================================================================
 * Gestiona:
 * 1. Home Realm Discovery (HRD) automático por dominio de correo (@electrotech-ems.com -> Entra ID).
 * 2. Flujo OAuth 2.0 / OIDC con PKCE hacia Microsoft Entra ID o Google Workspace.
 * 3. Decodificación de Custom Claims inyectados por el Pre-Token Hook:
 *    - custom:tenant_id (Aislamiento RLS en PostgreSQL)
 *    - custom:rol_asignado (RBAC)
 *    - custom:id_planta (Alcance Operativo)
 */
export class IdentityBrokerService {
  private jwtToken: string | null = null;
  private jwtClaims: CorporateJwtClaims | null = null;
  private static readonly STORAGE_KEY = 'ESD_CORPORATE_JWT_SESSION';

  constructor() {
    this.restoreSessionFromStorage();
  }

  /**
   * 1. Home Realm Discovery: determina a qué IdP corporativo redirigir según el correo
   */
  public discoverHomeRealm(
    email: string,
    pkce?: { codeChallenge?: string; state?: string; nonce?: string }
  ): {
    domain: string;
    idp: IdentityProviderType;
    protocol: 'OIDC_PKCE' | 'SAML_2_0';
    state: string;
    nonce: string;
    authorizeEndpoint: string;
  } {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const domain = cleanEmail.includes('@') ? cleanEmail.split('@')[1] : 'corporativo.com';
    const isGoogleWorkspace =
      domain === 'gmail.com' || domain === 'google.com' || domain.endsWith('.google.com');

    const idp: IdentityProviderType = isGoogleWorkspace
      ? 'GOOGLE_WORKSPACE_OIDC'
      : 'MICROSOFT_ENTRA_OIDC';

    const brokerIssuer = getViteEnv(
      'VITE_IDENTITY_BROKER_ISSUER',
      'https://identity.esd-control.enterprise/oauth2'
    );
    const clientId = getViteEnv('VITE_OIDC_CLIENT_ID', 'esd-control-react-spa-client');
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://app.esd-control.enterprise';
    const redirectUri = encodeURIComponent(
      getViteEnv('VITE_OIDC_REDIRECT_URI', origin + '/auth/callback')
    );
    const state = pkce?.state || globalThis.crypto?.randomUUID?.() || String(Date.now());
    const nonce = pkce?.nonce || globalThis.crypto?.randomUUID?.() || String(Date.now());
    const pkceParams = pkce?.codeChallenge
      ? `&code_challenge=${encodeURIComponent(pkce.codeChallenge)}&code_challenge_method=S256`
      : '';

    return {
      domain,
      idp,
      protocol: 'OIDC_PKCE',
      state,
      nonce,
      authorizeEndpoint: `${brokerIssuer}/authorize?response_type=code&client_id=${clientId}&redirect_uri=${redirectUri}&identity_provider=${idp}&login_hint=${encodeURIComponent(cleanEmail)}&scope=openid+profile+email&state=${encodeURIComponent(state)}&nonce=${encodeURIComponent(nonce)}${pkceParams}`
    };
  }

  /**
   * 2. Decodificador Base64URL de JWT (RFC 7519) para extraer Custom Claims en React
   */
  public parseJwtClaims(rawToken: string): CorporateJwtClaims | null {
    if (!rawToken || typeof rawToken !== 'string') return null;
    try {
      const parts = rawToken.split('.');
      if (parts.length < 2) return null;
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
      const jsonStr = decodeURIComponent(
        atob(padded)
          .split('')
          .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      return JSON.parse(jsonStr) as CorporateJwtClaims;
    } catch {
      return null;
    }
  }

  /**
   * 3. Hidrata el estado de seguridad a partir de la sesión del Identity Broker Cloud-Native
   */
  public hydrateFromSession(session: CorporateUserSession): void {
    if (!session || !session.jwt_token) return;
    this.jwtToken = session.jwt_token;
    this.jwtClaims = session.jwt_claims || this.parseJwtClaims(session.jwt_token);
    try {
      sessionStorage.setItem(
        IdentityBrokerService.STORAGE_KEY,
        JSON.stringify({
          jwtToken: this.jwtToken,
          jwtClaims: this.jwtClaims
        })
      );
    } catch {}
  }

  private restoreSessionFromStorage(): void {
    try {
      const raw = sessionStorage.getItem(IdentityBrokerService.STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed?.jwtToken) {
        const claims = this.parseJwtClaims(parsed.jwtToken);
        const nowSec = Math.floor(Date.now() / 1000);
        if (claims && (!claims.exp || claims.exp > nowSec)) {
          this.jwtToken = parsed.jwtToken;
          this.jwtClaims = claims;
        }
      }
    } catch {}
  }

  public getAccessToken(): string | null {
    return this.jwtToken;
  }

  public getClaims(): CorporateJwtClaims | null {
    return this.jwtClaims;
  }

  public getTenantId(): string {
    const claimTenant = this.jwtClaims?.['custom:tenant_id'];
    if (claimTenant) return claimTenant;
    const isCloud = getViteEnv('VITE_API_PROVIDER', 'AWS_POSTGRES_REST') === 'AWS_POSTGRES_REST';
    if (isCloud) {
      throw new Error('Acceso denegado (Fail-Closed): JWT OIDC sin claim custom:tenant_id.');
    }
    return getViteEnv('VITE_DEFAULT_TENANT_ID', '');
  }

  public getOrgId(): string | null {
    return this.jwtClaims?.['custom:org_id'] || null;
  }

  public getPlaneScope(): PlaneScope {
    if (this.jwtClaims?.['custom:plane']) {
      return this.jwtClaims['custom:plane'];
    }
    const role = this.getRole();
    if (
      role === 'SAAS_OWNER' ||
      role === 'SAAS_SALES_B2B' ||
      role === 'SAAS_MARKETING_GROWTH' ||
      role === 'SAAS_SUPPORT_L1' ||
      role === 'SAAS_SUPPORT_L2' ||
      role === 'SAAS_PRODUCT_ANALYST' ||
      role === 'SAAS_CS_ANALYST' ||
      role === 'SAAS_SUPPORT'
    ) {
      return 'CONTROL';
    }
    return 'TENANT';
  }

  public isControlPlaneUser(): boolean {
    return this.getPlaneScope() === 'CONTROL';
  }

  public getRole(): CorporateRole {
    return this.jwtClaims?.['custom:rol_asignado'] || 'AUDITOR';
  }

  public getPlantScope(): string {
    if (!this.jwtClaims) return '';
    return this.jwtClaims['custom:id_planta'] || '';
  }

  public getAllowedSites(): string[] {
    if (!this.jwtClaims) return [];
    const sites = this.jwtClaims['custom:allowed_sites'];
    if (Array.isArray(sites) && sites.length > 0) return sites;
    const single = this.getPlantScope();
    if (!single) return [];
    return single === 'GLOBAL' ? ['*'] : [single];
  }

  public canAccessSite(siteId?: string): boolean {
    if (!this.jwtClaims) return false;
    const allowed = this.getAllowedSites();
    if (allowed.length === 0) return false;
    if (!siteId || siteId === 'GLOBAL') return allowed.includes('*');
    return allowed.includes('*') || allowed.includes(siteId);
  }

  public canAccessModule(moduleId: ModuleId, requiredPlane: PlaneScope = 'TENANT'): boolean {
    if (!this.jwtClaims) return false;
    const activePlane = this.getPlaneScope();
    if (requiredPlane === 'CONTROL' || moduleId === 'control_plane') {
      return activePlane === 'CONTROL';
    }
    const role = this.getRole();
    const explicitModules = this.jwtClaims['custom:modulos_permitidos'];
    if (Array.isArray(explicitModules)) {
      if (explicitModules.includes(moduleId)) return true;
      if (moduleId === 'sops' && (explicitModules.includes('calidad') || explicitModules.includes('capa'))) {
        return true;
      }
      if (moduleId === 'soporte' && explicitModules.includes('dashboard')) {
        return true;
      }
      return false;
    }
    if (role === 'ADMIN' || role === 'CLIENT_ADMIN') return true;
    return false;
  }

  public clearSession(): void {
    this.jwtToken = null;
    this.jwtClaims = null;
    try {
      sessionStorage.removeItem(IdentityBrokerService.STORAGE_KEY);
    } catch {}
  }
}
