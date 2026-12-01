import type { EsdAssetCategory } from '../../core/types/domain';

export interface EsdAssetCategoryMeta {
  id: EsdAssetCategory;
  label: string;
  shortLabel: string;
  accentBg: string;
  accentText: string;
}

export const ESD_ASSET_CATEGORIES: EsdAssetCategoryMeta[] = [
  { id: 'PULSERA', label: 'Pulsera / Muñequera ESD', shortLabel: 'Pulsera', accentBg: 'bg-sky-50 border-sky-200', accentText: 'text-sky-700' },
  { id: 'TAPETE', label: 'Tapete / Superficie Disipativa', shortLabel: 'Tapete', accentBg: 'bg-indigo-50 border-indigo-200', accentText: 'text-indigo-700' },
  { id: 'IONIZADOR', label: 'Ionizador de Aire', shortLabel: 'Ionizador', accentBg: 'bg-cyan-50 border-cyan-200', accentText: 'text-cyan-700' },
  { id: 'CARRITO', label: 'Carrito Conductivo', shortLabel: 'Carrito', accentBg: 'bg-amber-50 border-amber-200', accentText: 'text-amber-700' },
  { id: 'CAUTIN', label: 'Cautín / Estación Soldadura', shortLabel: 'Cautín', accentBg: 'bg-orange-50 border-orange-200', accentText: 'text-orange-700' },
  { id: 'MESA_EPA', label: 'Mesa / Banco de Trabajo EPA', shortLabel: 'Mesa EPA', accentBg: 'bg-emerald-50 border-emerald-200', accentText: 'text-emerald-700' },
  { id: 'PISO_CONDUCTIVO', label: 'Piso / Rack Conductivo', shortLabel: 'Piso/Rack', accentBg: 'bg-violet-50 border-violet-200', accentText: 'text-violet-700' },
  { id: 'LUPA', label: 'Lupa / Microscopio de Inspección ESD', shortLabel: 'Lupa / Micro', accentBg: 'bg-teal-50 border-teal-200', accentText: 'text-teal-700' },
  { id: 'STENCIL', label: 'Stencil / Marco SMT', shortLabel: 'Stencil SMT', accentBg: 'bg-fuchsia-50 border-fuchsia-200', accentText: 'text-fuchsia-700' },
  { id: 'OTRO', label: 'Otro Activo ESD', shortLabel: 'Activo ESD', accentBg: 'bg-slate-100 border-slate-200', accentText: 'text-slate-700' },
];

export function normalizeEsdAssetCategory(
  tipoActivo?: string | null,
  descripcion?: string | null
): EsdAssetCategory {
  const raw = String(tipoActivo || '').trim().toUpperCase();
  if (raw === 'PULSERA' || raw === 'MUNIEQUERA_DUAL' || raw === 'MUNEQUERA' || raw === 'WRIST_STRAP') return 'PULSERA';
  if (raw === 'TAPETE' || raw === 'TAPETE_DISIPATIVO' || raw === 'MAT') return 'TAPETE';
  if (raw === 'IONIZADOR' || raw === 'IONIZER') return 'IONIZADOR';
  if (raw === 'CARRITO' || raw === 'CARRITO_CONDUCTIVO' || raw === 'CART') return 'CARRITO';
  if (raw === 'CAUTIN' || raw === 'SOLDADURA' || raw === 'SOLDERING_IRON') return 'CAUTIN';
  if (raw === 'MESA_EPA' || raw === 'MESA' || raw === 'BANCO_EPA') return 'MESA_EPA';
  if (raw === 'PISO_CONDUCTIVO' || raw === 'PISO' || raw === 'RACK') return 'PISO_CONDUCTIVO';
  if (raw === 'LUPA' || raw === 'MICROSCOPIO' || raw === 'INSPECCION_OPTICA') return 'LUPA';
  if (raw === 'STENCIL' || raw === 'MARCO_SMT' || raw === 'IMPRESORA_PASTA') return 'STENCIL';

  const desc = String(descripcion || '').toLowerCase();
  if (/lupa|microscop|óptic|optic|mantis/.test(desc)) return 'LUPA';
  if (/stencil|marco\s*smt|serigraf|pasta\s+de\s+sold|solder\s+paste/.test(desc)) return 'STENCIL';
  if (/pulsera|muñequera|munequera|correa|wrist|strap/.test(desc)) return 'PULSERA';
  if (/ioniz|simco|barra\s+a[eé]rea/.test(desc)) return 'IONIZADOR';
  if (/carrito|carro|trolley|cart/.test(desc)) return 'CARRITO';
  if (/caut[ií]n|soldad|reflow|solder/.test(desc)) return 'CAUTIN';
  if (/tapete|pick\s*&\s*place|mat/.test(desc)) return 'TAPETE';
  if (/mesa|banco|estaci[oó]n\s+ict/.test(desc)) return 'MESA_EPA';
  if (/piso|suelo|rack|almac[eé]n/.test(desc)) return 'PISO_CONDUCTIVO';
  return 'OTRO';
}

export function getEsdAssetCategoryMeta(
  tipoActivo?: string | null,
  descripcion?: string | null
): EsdAssetCategoryMeta {
  const id = normalizeEsdAssetCategory(tipoActivo, descripcion);
  return ESD_ASSET_CATEGORIES.find((c) => c.id === id) || ESD_ASSET_CATEGORIES[ESD_ASSET_CATEGORIES.length - 1];
}
