import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'

/** Legacy store OCR endpoint: protected workflow has not been verified. */
const scanInput = z.object({
  /** data:image/...;base64,... payload from the browser. */
  imageData: z.string().min(64).max(9_000_000),
  mode: z.enum(['prescription', 'lab']).default('prescription'),
})

const scanSchema = z.object({
  documentType: z.string(),
  summaryAr: z.string(),
  medicines: z.array(
    z.object({
      name: z.string(),
      strength: z.string().nullable(),
      dosageAr: z.string().nullable(),
      durationAr: z.string().nullable(),
    }),
  ),
  labValues: z.array(
    z.object({ parameter: z.string(), value: z.string(), flagAr: z.string().nullable() }),
  ),
  cautionsAr: z.array(z.string()),
})

export type PrescriptionScan = z.infer<typeof scanSchema>

export interface ScanResult {
  ok: boolean
  scan: PrescriptionScan | null
  message?: string
  matches: Array<{
    id: string
    name_ar: string | null
    name_en: string | null
    sbdma_official_price: number | null
    requires_prescription: boolean
    query: string
  }>
}

export const scanPrescriptionImage = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) => scanInput.parse(raw))
  .handler(async (): Promise<ScanResult> => ({
    ok: false,
    scan: null,
    message: 'قراءة الوصفات والتحاليل غير متاحة حاليًا. تواصل مع الصيدلي لمعرفة طريقة المراجعة الآمنة.',
    matches: [],
  }))
