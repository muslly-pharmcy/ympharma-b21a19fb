/**
 * Owner-chosen order of the sections shown as filters in the public store.
 * Ordering happens here, by slug, so no stored category data is changed.
 */
export const SHOP_SECTION_ORDER = [
  'cold-flu',
  'digestive',
  'first-aid',
  'skin-care',
  'vitamins',
  'hygiene',
  'mother-baby',
  'pain-fever',
] as const

/** Women's care and beauty stays its own section, apart from the ordered list. */
export const WOMEN_CARE_SECTION_SLUG = 'womens-care'

export function arrangeShopSections<T extends { slug: string }>(
  categories: readonly T[],
): { ordered: T[]; womenCare: T | null } {
  const bySlug = new Map(categories.map((c) => [c.slug, c]))
  const ordered: T[] = []
  for (const slug of SHOP_SECTION_ORDER) {
    const match = bySlug.get(slug)
    if (match) ordered.push(match)
  }
  return { ordered, womenCare: bySlug.get(WOMEN_CARE_SECTION_SLUG) ?? null }
}
