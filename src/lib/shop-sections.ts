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

export type ShopSectionSlug = (typeof SHOP_SECTION_ORDER)[number]

type OrderableSection = { slug: string; sort_order?: number | null }

/**
 * The store shows the owner's sections. A saved order (any sort_order above
 * zero, set from the admin panel) wins; with none saved the order above holds.
 */
export function arrangeShopSections<T extends OrderableSection>(
  categories: readonly T[],
): { ordered: T[]; womenCare: T | null } {
  const bySlug = new Map(categories.map((c) => [c.slug, c]))
  const ordered: T[] = []
  for (const slug of SHOP_SECTION_ORDER) {
    const match = bySlug.get(slug)
    if (match) ordered.push(match)
  }
  if (ordered.some((c) => (c.sort_order ?? 0) > 0)) {
    const fallback = new Map(ordered.map((c, i) => [c.slug, i]))
    const rank = (c: T) => ((c.sort_order ?? 0) > 0 ? (c.sort_order ?? 0) : Number.MAX_SAFE_INTEGER)
    ordered.sort(
      (a, b) => rank(a) - rank(b) || (fallback.get(a.slug) ?? 0) - (fallback.get(b.slug) ?? 0),
    )
  }
  return { ordered, womenCare: bySlug.get(WOMEN_CARE_SECTION_SLUG) ?? null }
}

/** Only the ordered store sections can be saved, each once; women's care never. */
export function normalizeSectionOrder(slugs: readonly string[]): ShopSectionSlug[] {
  const allowed = new Set<string>(SHOP_SECTION_ORDER)
  const seen = new Set<string>()
  const order: ShopSectionSlug[] = []
  for (const slug of slugs) {
    if (!allowed.has(slug) || seen.has(slug)) throw new Error('ترتيب الأقسام غير صالح')
    seen.add(slug)
    order.push(slug as ShopSectionSlug)
  }
  if (order.length === 0) throw new Error('ترتيب الأقسام غير صالح')
  return order
}

/** Store sections are shared by every visitor, so only platform admins reorder them. */
export function canManageShopSections(actor: { roles: readonly string[] }): boolean {
  return actor.roles.some((role) => role === 'admin' || role === 'owner')
}
