/**
 * Helpers puros para <EnterpriseSelect /> / <SearchableCombobox />.
 * Sin dependencias React/DOM para pruebas unitarias directas en Node.
 */

export interface SearchableOptionLike {
  value: string;
  label: string;
  description?: string;
  meta?: string;
  badge?: string;
  keywords?: readonly string[];
  disabled?: boolean;
}

export function normalizeSearchText(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function filterSelectOptions<T extends SearchableOptionLike>(
  options: readonly T[],
  query: string
): T[] {
  const q = normalizeSearchText(query);
  if (!q) return [...options];
  const terms = q.split(/\s+/).filter(Boolean);
  return options.filter((opt) => {
    const haystack = normalizeSearchText(
      [
        opt.label,
        opt.value,
        opt.description || '',
        opt.meta || '',
        opt.badge || '',
        ...(opt.keywords || []),
      ].join(' ')
    );
    return terms.every((t) => haystack.includes(t));
  });
}

export function moveActiveOptionIndex<T extends SearchableOptionLike>(
  options: readonly T[],
  currentIndex: number,
  direction: 1 | -1
): number {
  const len = options.length;
  if (len === 0) return -1;
  let idx = currentIndex;
  for (let step = 0; step < len; step++) {
    idx = (idx + direction + len) % len;
    if (!options[idx]?.disabled) return idx;
  }
  return -1;
}

export function findFirstEnabledOptionIndex<T extends SearchableOptionLike>(
  options: readonly T[],
  preferredValue?: string
): number {
  if (preferredValue !== undefined) {
    const exact = options.findIndex((o) => o.value === preferredValue && !o.disabled);
    if (exact >= 0) return exact;
  }
  return options.findIndex((o) => !o.disabled);
}
