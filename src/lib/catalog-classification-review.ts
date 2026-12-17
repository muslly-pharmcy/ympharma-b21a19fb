import { normalizeProductText } from './product-use-sections'

export type CatalogCategoryProposal =
  | { category: 'hygiene'; reason: 'explicit_hair_care' | 'explicit_oral_care' }
  | { category: null; reason: 'needs_pack_review' }

export function proposeCatalogCategory(ar: string, en: string | null): CatalogCategoryProposal {
  const label = normalizeProductText(ar + ' ' + (en ?? ''))
  // Retail placement only. Do not infer indication, ingredients or Rx status.
  // Guard conflicts even when a hair-care word appears in the other locale.
  if (/(شراب|مرهم|الام|فيال|امبول|حقن|اقراص|كبسول|تساقط|القشر|علاجي|دوائي|دواء|syrup|ointment|tablet|capsule|inject|medicated|antifungal|ketoconazole|مينوكسيديل|كيتوكونازول|psoriasis|dandruff)/u.test(label)) {
    return { category: null, reason: 'needs_pack_review' }
  }
  if (/(شامبو|\bshampoo\b|\bconditioner\b|بلسم (?:لل)?شعر|(?:لل)?شعر.{0,20}بلسم)/u.test(label)) {
    return { category: 'hygiene', reason: 'explicit_hair_care' }
  }
  if (/(فرشاه اسنان|\btoothbrush\b)/u.test(label)) {
    return { category: 'hygiene', reason: 'explicit_oral_care' }
  }
  return { category: null, reason: 'needs_pack_review' }
}
