// The catalog restriction is not proof of a prescription classification.
// Only explicit false permits the existing cart flow; names never affect it.
export function productReviewRequired(requiresPrescription: unknown): boolean {
  return requiresPrescription !== false
}

export const PRODUCT_REVIEW_NOTICE = 'يحتاج هذا الصنف إلى مراجعة الصيدلي لتأكيد متطلبات الطلب.'
export const PRODUCT_REVIEW_PRIVACY = 'الاستفسار لا يُنشئ طلبًا. لا ترسل وصفات أو بيانات صحية عبر رابط الاستفسار.'
export const PRODUCT_REVIEW_CART = 'لا يمكن إضافته إلى السلة مباشرة.'
