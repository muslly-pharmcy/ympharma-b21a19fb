import { z } from 'zod'

const phoneSchema = z
  .string()
  .trim()
  .min(6, 'رقم الهاتف غير صالح')
  .max(30)
  .regex(/^[0-9+\-\s()]+$/, 'رقم الهاتف غير صالح')

const nameSchema = z.string().trim().min(2, 'الاسم قصير جداً').max(120)

export const prescriptionSchema = z.object({
  fullName: nameSchema,
  phone: phoneSchema,
  notes: z.string().trim().max(1000).optional(),
  fileName: z.string().trim().max(200).optional(),
  /** data:image/...;base64,xxx */
  fileData: z.string().max(9_000_000).optional(),
})

export const refillSchema = z.object({
  fullName: nameSchema,
  phone: phoneSchema,
  productId: z.string().uuid().optional(),
  productName: z.string().trim().max(200).optional(),
  conditionTag: z.string().trim().max(60).optional(),
})

export const bundleOrderSchema = z.object({
  bundleId: z.string().uuid(),
  bundleTitle: z.string().trim().max(200).optional(),
  fullName: nameSchema,
  phone: phoneSchema,
  notes: z.string().trim().max(500).optional(),
})
