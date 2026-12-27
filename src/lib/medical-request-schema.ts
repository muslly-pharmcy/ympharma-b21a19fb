import { z } from 'zod'

// Normalize Arabic/Persian digits and ordinary telephone separators only.
function normalizePhone(value: string): string {
  return value.trim()
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x6f0))
    .replace(/[\s().-]/g, '')
}

export const submitSchema = z.object({
  request_id: z.string().uuid().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i, 'رقم محاولة غير صالح. حدّث الصفحة.'),
  full_name: z.string().trim().min(2, 'الاسم قصير جداً').max(120),
  phone: z.string().max(40).transform(normalizePhone).pipe(z.string().regex(/^\+?[0-9]{7,15}$/, 'رقم الهاتف غير صالح')),
  request_type: z.enum(['medication', 'consultation', 'delivery', 'other']),
  note: z.string().trim().max(500).optional(),
})
