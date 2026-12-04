/**
 * Funciones puras compartidas para filtrado y estado de tarjetas KPI
 * en vistas de colección (Dashboard, Calidad, CAPA, Estructura).
 */

export function filterCollectionByQuery<T>(
  items: ReadonlyArray<T>,
  query: string,
  getSearchableFields: (item: T) => ReadonlyArray<string | undefined | null>
): T[] {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return items.slice();
  return items.filter((item) =>
    getSearchableFields(item).some((field) => String(field || '').toLowerCase().includes(q))
  );
}

export interface KpiCardDescriptor<K extends string> {
  key: K;
  label: string;
  subtitle: string;
  icon: string;
  statusColor: 'indigo' | 'emerald' | 'amber' | 'orange' | 'rose' | 'blue' | 'gray';
}

export function resolveKpiCardInteraction<K extends string>(
  cardKey: K,
  activeFilter: K | null
): { active: boolean; dimmed: boolean } {
  const active = activeFilter === cardKey;
  const dimmed = activeFilter !== null && !active;
  return { active, dimmed };
}
