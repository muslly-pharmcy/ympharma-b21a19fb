import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'

/** Legacy store OCR endpoint: protected workflow has not been verified. */
const scanInput = z.object({
  /** data:image/...;base64,... payload from the browser. */
  imageData: z.string().min(64).max(9_000_000),
  mode: z.enum(['prescription', 'lab']).default('prescription'),
})

export interface PrescriptionScan {
  documentType: string
  summaryAr: string
  medicines: Array<{
    name: string
    strength: string | null
    dosageAr: string | null
    durationAr: string | null
  }>
  labValues: Array<{ parameter: string; value: string; flagAr: string | null }>
  cautionsAr: string[]
}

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
