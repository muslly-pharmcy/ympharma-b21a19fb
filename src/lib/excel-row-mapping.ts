import type { ExcelProductRow } from './excel-import.functions'
import { isShopSectionSlug, normalizeProductText, suggestUseSection } from './product-use-sections'

/**
 * Reads one spreadsheet row into the review-import shape. Column titles match
 * whatever their spelling (stretched letters, spacing, case), so the pharmacy
 * system's own export is read as it is. A row without a section gets a
 * suggested one from its name; the reviewer can change or clear it.
 */
export function mapExcelRow(raw: Record<string, unknown>): ExcelProductRow | null {
  const titles = Object.keys(raw).map((key) => [normalizeProductText(key), key] as const)
  const pick = (...keys: string[]): string | undefined => {
    for (const k of keys) {
      const wanted = normalizeProductText(k)
      for (const [title, key] of titles) {
        if (title !== wanted) continue
        const v = raw[key]
        if (v === null || v === undefined || v === '') continue
        return String(v).trim()
      }
    }
    return undefined
  }
  const num = (v: string | undefined) => {
    if (!v) return null
    const n = Number(v.replace(/[,،\s]/g, ''))
    return Number.isFinite(n) && n >= 0 ? n : null
  }

  const name_ar = pick('name_ar', 'الاسم', 'اسم الصنف', 'الصنف', 'name', 'product', 'product_name')
  const store_code =
    pick('store_code', 'code', 'الكود', 'رمز', 'sku', 'id') ??
    (name_ar ? 'AUTO-' + name_ar.replace(/\s+/g, '-').slice(0, 40) : undefined)
  if (!name_ar || !store_code) return null

  const dosage_form = pick('dosage_form', 'الشكل', 'form') ?? null
  const given = pick('category_slug', 'category', 'التصنيف')

  return {
    store_code,
    name_ar,
    name_en: pick('name_en', 'english', 'الانجليزي') ?? null,
    brand: pick('brand', 'الماركة', 'الشركة') ?? null,
    manufacturer: pick('manufacturer', 'المصنع', 'المنتج') ?? null,
    barcode: pick('barcode', 'الباركود') ?? null,
    strength: pick('strength', 'التركيز', 'العيار') ?? null,
    dosage_form,
    price: num(pick('price', 'السعر', 'سعر')),
    qty: num(pick('qty', 'quantity', 'الكمية', 'كمية', 'stock', 'المخزون', 'الرصيد')),
    category_slug: given && isShopSectionSlug(given) ? given : suggestUseSection(name_ar, dosage_form),
  }
}
