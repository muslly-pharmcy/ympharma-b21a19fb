import { SHOP_SECTION_ORDER, type ShopSectionSlug } from './shop-sections'

/**
 * Suggests a store section from how a product is used, read from its name.
 * It is a suggestion for the reviewer only: a name that does not clearly say
 * what the product is for gets no section, and nothing here approves,
 * publishes or changes the prescription status of a product.
 */
export const SHOP_SECTION_LABELS: Record<ShopSectionSlug, string> = {
  'cold-flu': 'البرد والإنفلونزا',
  digestive: 'الجهاز الهضمي',
  'first-aid': 'الإسعافات الأولية',
  'skin-care': 'العناية بالبشرة',
  vitamins: 'الفيتامينات والمكملات',
  hygiene: 'العناية الشخصية',
  'mother-baby': 'الأم والطفل',
  'pain-fever': 'مسكنات وخافضات حرارة',
}

/** Same letters whatever the spelling: no stretching, marks or hamza variants. */
export function normalizeProductText(input: string): string {
  return input
    .normalize('NFKC')
    .replace(/\p{M}|ـ/gu, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

// Injectable forms are never given a shelf section here; a pharmacist decides.
const INJECTABLE = ['فيال', 'امبول', 'حقن', 'ابره', 'ابر ', 'وريد', 'انفيوشن', 'مغذيه', 'vial', 'amp', 'inj']

// First match wins, so the more specific uses come first. Words are kept
// narrow on purpose: a wrong shelf for a medicine is worse than none.
const RULES: ReadonlyArray<readonly [ShopSectionSlug, readonly string[]]> = [
  ['mother-baby', ['حفاض', 'حفاظ', 'حفايض', 'بامبرز', 'رضاعه', 'سكاته', 'لهايه', 'حليب', 'سيريلاك', 'مناديل اطفال', 'شامبو اطفال']],
  ['first-aid', ['شاش', 'لصقه', 'لصقات', 'بلاستر', 'ضماد', 'رباط ضاغط', 'بيتادين', 'قفاز', 'سرنج', 'ترمومتر', 'ميزان حراره', 'كمام', 'مطهر جروح']],
  ['skin-care', ['واقي شمس', 'صن بلوك', 'مرطب', 'ترطيب', 'تفتيح', 'غسول وجه', 'سيروم', 'serum']],
  ['vitamins', ['فيتامين', 'vitamin', 'اوميغا', 'اوميجا', 'omega', 'زنك', 'كالسيوم', 'مالتي', 'multi', 'مكمل', 'فوليك', 'سنتروم']],
  ['cold-flu', ['سعال', 'كحه', 'زكام', 'انفلونزا', 'احتقان', 'رشح', ' flu', 'cold']],
  ['digestive', ['حموضه', ' ملين ', 'اسهال', 'هضم', 'قولون', 'غازات', 'antacid']],
  ['pain-fever', ['باراسيتامول', 'بنادول', 'بانادول', 'ايبوبروفين', ' بروفين', 'مسكن', 'خافض', 'paracetamol', 'panadol', 'ibuprofen']],
  ['hygiene', ['معجون اسنان', 'فرشاه', 'غسول فم', 'مزيل عرق', 'شامبو', 'صابون', 'ديتول', 'معقم', 'غسول يد', 'مناديل', 'فوط', 'قطن', 'حلاقه']],
]

export function suggestUseSection(
  name: string,
  dosageForm?: string | null,
): ShopSectionSlug | null {
  const text = ` ${normalizeProductText(`${name} ${dosageForm ?? ''}`)} `
  if (INJECTABLE.some((word) => text.includes(word))) return null
  for (const [slug, words] of RULES) {
    if (words.some((word) => text.includes(word))) return slug
  }
  return null
}

export function isShopSectionSlug(value: string): value is ShopSectionSlug {
  return (SHOP_SECTION_ORDER as readonly string[]).includes(value)
}
