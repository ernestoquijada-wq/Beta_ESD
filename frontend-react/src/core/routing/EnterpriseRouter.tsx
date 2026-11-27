import React, { useCallback, useEffect, useState } from 'react';
import {
  CommercialOnboardingPortal,
  CommercialRoute,
} from '../../features/commercial/CommercialOnboardingPortal';

const COMMERCIAL_ROUTES: CommercialRoute[] = ['/pricing', '/signup', '/checkout'];

function resolveInitialRoute(): string {
  if (typeof window === 'undefined') return '/';
  const path = window.location.pathname;
  return COMMERCIAL_ROUTES.includes(path as CommercialRoute) ? path : '/';
}

export interface EnterpriseRouterProps {
  renderWorkspace: (handlers: {
    navigateToCommercialRoute: (route: CommercialRoute) => void;
  }) => React.ReactNode;
}

/**
 * ============================================================================
 * 🧭 ROUTER DE SEPARACIÓN DE SUPERFICIES (COMERCIAL vs TENANT PLANE)
 * ============================================================================
 * - Rutas públicas `/pricing`, `/signup`, `/checkout`: montan la puerta comercial
 *   desacoplada (`CommercialOnboardingPortal`), sin sidebar ni ruido operativo.
 * - Ruta `/`: monta el workspace operativo (`EnterpriseAppShell`).
 */
export const EnterpriseRouter: React.FC<EnterpriseRouterProps> = ({ renderWorkspace }) => {
  const [route, setRoute] = useState<string>(resolveInitialRoute);

  useEffect(() => {
    const onPopState = () => setRoute(resolveInitialRoute());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextRoute: string) => {
    setRoute(nextRoute);
    if (typeof window !== 'undefined' && window.history?.pushState) {
      window.history.pushState({}, '', nextRoute);
    }
  }, []);

  if (COMMERCIAL_ROUTES.includes(route as CommercialRoute)) {
    return (
      <CommercialOnboardingPortal
        currentRoute={route as CommercialRoute}
        onNavigateRoute={(next) => navigate(next)}
        onCompleteToWorkspace={() => navigate('/')}
      />
    );
  }

  return (
    <>
      {renderWorkspace({
        navigateToCommercialRoute: (commercialRoute) => navigate(commercialRoute),
      })}
    </>
  );
};
