import { z } from 'zod'

export const submitSchema = z.object({
  full_name: z.string().trim().min(2, 'الاسم قصير جداً').max(120),
  phone: z.string().trim().min(5, 'رقم الهاتف غير صالح').max(40),
  request_type: z.enum(['medication', 'consultation', 'delivery', 'other']),
  note: z.string().trim().max(2000).optional().or(z.literal('')),
})

