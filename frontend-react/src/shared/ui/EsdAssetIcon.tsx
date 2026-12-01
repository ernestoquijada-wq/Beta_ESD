import React from 'react';
import {
  ESD_ASSET_CATEGORIES,
  getEsdAssetCategoryMeta,
  normalizeEsdAssetCategory,
  type EsdAssetCategoryMeta,
} from './esdAssetCategories';

export { ESD_ASSET_CATEGORIES, getEsdAssetCategoryMeta, normalizeEsdAssetCategory, type EsdAssetCategoryMeta };

export interface EsdAssetIconProps {
  tipoActivo?: string | null;
  descripcion?: string | null;
  size?: number;
  className?: string;
}

export const EsdAssetIcon: React.FC<EsdAssetIconProps> = ({
  tipoActivo,
  descripcion,
  size = 15,
  className = '',
}) => {
  const category = normalizeEsdAssetCategory(tipoActivo, descripcion);
  const commonProps = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    'aria-hidden': true,
  };

  switch (category) {
    case 'PULSERA':
      return (
        <svg {...commonProps}>
          <circle cx="9.5" cy="11" r="5" />
          <circle cx="9.5" cy="11" r="2" />
          <path d="M14.5 11h2.5l1.5 2.5-1.5 2.5 1.5 2.5H21" />
          <path d="M19 18.5h3" />
        </svg>
      );
    case 'TAPETE':
      return (
        <svg {...commonProps}>
          <rect x="3" y="5" width="18" height="12" rx="2" />
          <path d="M3 11h18" />
          <path d="M9 5v12" />
          <path d="M15 5v12" />
          <circle cx="18" cy="14" r="1.2" fill="currentColor" />
          <path d="M18 17v3m-2 0h4" />
        </svg>
      );
    case 'IONIZADOR':
      return (
        <svg {...commonProps}>
          <rect x="4" y="4" width="16" height="9" rx="2" />
          <circle cx="9" cy="8.5" r="2" />
          <circle cx="15" cy="8.5" r="2" />
          <path d="M7 16v4m-2-2h4" />
          <path d="M15 18h4" />
        </svg>
      );
    case 'CARRITO':
      return (
        <svg {...commonProps}>
          <path d="M3 5h2l2 10h11l2-7H7" />
          <path d="M7 11h12" />
          <circle cx="9" cy="19" r="1.75" />
          <circle cx="17" cy="19" r="1.75" />
        </svg>
      );
    case 'CAUTIN':
      return (
        <svg {...commonProps}>
          <path d="M18 3l3 3-9.5 9.5-3.5.5.5-3.5L18 3z" />
          <path d="M14.5 6.5l3 3" />
          <path d="M6 18l-3 3" />
          <path d="M13 19h7m-5 2.5h3" />
        </svg>
      );
    case 'MESA_EPA':
      return (
        <svg {...commonProps}>
          <rect x="3" y="6" width="18" height="4" rx="1" />
          <path d="M5 10v9" />
          <path d="M19 10v9" />
          <path d="M12 10v5m-2.5 0h5m-3.5 2.5h2" />
        </svg>
      );
    case 'PISO_CONDUCTIVO':
      return (
        <svg {...commonProps}>
          <path d="M12 3l9 5-9 5-9-5 9-5z" />
          <path d="M3 13l9 5 9-5" />
          <path d="M7.5 10.5l9 5" />
          <path d="M16.5 10.5l-9 5" />
        </svg>
      );
    case 'LUPA':
      return (
        <svg {...commonProps}>
          <circle cx="10.5" cy="9.5" r="5.5" />
          <path d="M14.8 13.8L20 19" />
          <path d="M8.5 9.5h4" />
          <path d="M10.5 7.5v4" />
          <path d="M4 20h10" />
        </svg>
      );
    case 'STENCIL':
      return (
        <svg {...commonProps}>
          <rect x="3" y="4" width="18" height="16" rx="1.5" />
          <rect x="6.5" y="7.5" width="11" height="9" rx="0.5" />
          <path d="M9 10h2.5M13.5 10H15M9 12.5h1.5M12.5 12.5H15M9 15h3" />
        </svg>
      );
    default:
      return (
        <svg {...commonProps}>
          <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z" />
          <path d="M12 8v5m-2.5 0h5m-3.5 2.5h2" />
        </svg>
      );
  }
};
