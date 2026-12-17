// Reviewed as identity candidates only. None of these records has a verified
// local pack or a regulator-confirmed match. Never apply this by name similarity.
const paralifeIdentityReview = {
  noticeUrl: 'https://t.me/SBDYEMEN/3551',
  message: 'وجدنا تعميم سحب يمنيًا لمنتج يحمل اسم باراليف. لا تكفي بيانات هذه البطاقة لتأكيد أنها العبوة المذكورة في التعميم. تحقّق من العبوة مع الصيدلي قبل الاستخدام.',
} as const

const candidates = new Set([
  '169389d9-766f-4ad0-874e-f0f72763fb33',
  '7f9f1918-8425-452c-a646-524fbe85c01d',
  '44aaa6ba-dc57-498c-a9f1-3da657fb40d7',
])

export function guideSafetyReview(productId: string) {
  return candidates.has(productId) ? paralifeIdentityReview : null
}
