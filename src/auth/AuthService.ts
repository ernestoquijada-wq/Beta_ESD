import type { ModuleId, PlaneScope, UserPrincipal } from '../domain/contracts/sharedDomain';
import { ENV_CONFIG } from '../core/config/env.config';

/**
 * ============================================================================
 * CAPA DE AUTENTICACIÓN ENTERPRISE SSO (Fail-Closed + Plane & Site Governance)
 * ============================================================================
 */
export class AuthService {
  private currentPrincipal: UserPrincipal | null = null;
  private jwtToken: string | null = null;

  public setSessionFromBackend(sessionPayload: Partial<UserPrincipal>): UserPrincipal {
    if (!sessionPayload.email || !sessionPayload.id_cliente || !sessionPayload.rol) {
      throw new Error('Sesión corporativa incompleta: faltan claims de identidad/tenant.');
    }
    const plane = sessionPayload.plane || 'TENANT';
    const plantScope = sessionPayload.id_planta || (plane === 'CONTROL' ? 'GLOBAL' : '');
    if (!plantScope) {
      throw new Error('Sesión de planta incompleta: id_planta obligatorio en plano TENANT.');
    }

    const token = sessionPayload.jwtToken ?? this.jwtToken ?? undefined;
    if (token) {
      this.jwtToken = token;
    }

    this.currentPrincipal = {
      email: sessionPayload.email,
      rol: sessionPayload.rol,
      plane,
      org_id: sessionPayload.org_id,
      id_cliente: sessionPayload.id_cliente,
      id_planta: plantScope,
      modulos_permitidos: sessionPayload.modulos_permitidos || [],
      jwtToken: token,
      ssoProvider: sessionPayload.ssoProvider || ENV_CONFIG.ssoProvider
    };
    return this.currentPrincipal;
  }

  public setOidcJwtToken(token: string): void {
    this.jwtToken = token;
    if (this.currentPrincipal) {
      this.currentPrincipal = { ...this.currentPrincipal, jwtToken: token };
    }
  }

  public async getAccessToken(): Promise<string | null> {
    return this.jwtToken;
  }

  public getPrincipal(): UserPrincipal | null {
    return this.currentPrincipal;
  }

  public clearSession(): void {
    this.currentPrincipal = null;
    this.jwtToken = null;
  }

  /**
   * Guardián de Rutas (Protected Routes) Fail-Closed basado en Plano, RBAC y Claims SSO
   */
  public canAccessModule(
    moduleId: ModuleId | string,
    sessionOverride?: UserPrincipal,
    requiredPlane: PlaneScope = 'TENANT'
  ): boolean {
    const principal = sessionOverride || this.currentPrincipal;
    if (!principal || !Array.isArray(principal.modulos_permitidos)) return false;
    const plane = principal.plane || 'TENANT';
    if (requiredPlane === 'CONTROL' && plane !== 'CONTROL') return false;
    return principal.modulos_permitidos.includes(moduleId);
  }
}
