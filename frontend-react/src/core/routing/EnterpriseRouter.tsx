import React, { useCallback, useEffect, useState } from 'react';
import {
  CommercialOnboardingPortal,
  CommercialRoute,
} from '../../features/commercial/CommercialOnboardingPortal';
import { QrTriajeReportPortal } from '../../features/triaje/QrTriajeReportPortal';
import { CmsPreviewPage } from '../../features/cms/CmsPreviewPage';

const COMMERCIAL_ROUTES: CommercialRoute[] = ['/pricing', '/signup', '/checkout'];

function resolveInitialRoute(): string {
  if (typeof window === 'undefined') return '/';
  const path = window.location.pathname;
  if (path === '/preview') {
    return '/preview';
  }
  if (path === '/report' || new URLSearchParams(window.location.search).get('module') === 'report') {
    return '/report';
  }
  return COMMERCIAL_ROUTES.includes(path as CommercialRoute) ? path : '/';
}

export interface EnterpriseRouterProps {
  renderWorkspace: (handlers: {
    navigateToCommercialRoute: (route: CommercialRoute) => void;
    navigateToReportRoute: (reportUrl: string) => void;
  }) => React.ReactNode;
}

/**
 * ============================================================================
 * 🧭 ROUTER DE SEPARACIÓN DE SUPERFICIES (COMERCIAL vs /report vs TENANT PLANE)
 * ============================================================================
 * - Rutas públicas `/pricing`, `/signup`, `/checkout`: puerta comercial desacoplada.
 * - Ruta ligera `/report` (`?module=report&asset=ESD-XXXX&t=HMAC`): triaje móvil
 *   inter-áreas sin exponer auditorías, SOPs ni sidebar del Tenant Plane.
 * - Ruta `/`: workspace operativo (`EnterpriseAppShell`).
 */
export const EnterpriseRouter: React.FC<EnterpriseRouterProps> = ({ renderWorkspace }) => {
  const [route, setRoute] = useState<string>(resolveInitialRoute);

  useEffect(() => {
    const onPopState = () => setRoute(resolveInitialRoute());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextRoute: string) => {
    const pathnameOnly = nextRoute.split('?')[0] || '/';
    setRoute(pathnameOnly);
    if (typeof window !== 'undefined' && window.history?.pushState) {
      window.history.pushState({}, '', nextRoute);
    }
  }, []);

  if (route === '/preview') {
    return <CmsPreviewPage onBackToWorkspace={() => navigate('/')} />;
  }

  if (route === '/report') {
    return <QrTriajeReportPortal onBackToWorkspace={() => navigate('/')} />;
  }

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
        navigateToReportRoute: (reportUrl) => navigate(reportUrl),
      })}
    </>
  );
};
