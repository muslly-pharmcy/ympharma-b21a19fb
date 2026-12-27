import { guideSafetyReview } from './ai/product-guide-safety-review'

interface PublicIdentityFields {
  id?: string
  name_ar?: unknown
  requires_prescription?: unknown
  active_ingredients?: unknown
  strength?: unknown
  dosage_form?: unknown
  manufacturer?: unknown
}

const nonempty = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0
export function allowsDirectProductInquiryCart(flag: unknown, productId?: string): boolean {
  // A hold or unknown is not permission to add to a cart. No classification is inferred here.
  return flag === false && !(productId && guideSafetyReview(productId))
}

/** Public presentation only. Completeness is a matching prerequisite, NOT a verified medicinal classification. */
export function publicProductPresentation(product: PublicIdentityFields) {
  const ingredients = product.active_ingredients
  const ingredientReady = Array.isArray(ingredients)
    ? ingredients.length > 0 && ingredients.every(nonempty)
    : nonempty(ingredients)
  const canMatch = ingredientReady && [product.strength, product.dosage_form, product.manufacturer].every(nonempty)
  const safety = typeof product.id === 'string' && Boolean(guideSafetyReview(product.id))
  const reviewOnly = !allowsDirectProductInquiryCart(product.requires_prescription, product.id)
  const notice = !reviewOnly ? null : product.requires_prescription === true && canMatch
    ? 'هذا المنتج يتطلب مراجعة وصفة طبية وفق سجل الصنف؛ لا يمكن إضافته للسلة مباشرة.'
    : 'تحتاج بيانات الصنف مراجعة الصيدلي؛ قد يلزم تقديم وصفة بعد التحقق. لا يمكن إضافته للسلة مباشرة.'
  return { reviewOnly, canMatch, medicalCandidate:canMatch || safety, notice }
}
