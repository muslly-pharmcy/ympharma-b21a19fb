import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'
import { ProviderAdmissionRequired } from './ai/runtime/provider-admission-hold'

const inputSchema = z.object({
  query: z.string().trim().min(2).max(300),
})

export interface CosmicSearchResult {
  answer: string
  matches: Array<{
    id: string
    name_ar: string
    brand: string | null
    barcode: string | null
    strength: string | null
    requires_prescription: boolean
  }>
  latencyMs: number
}

export const cosmicSearch = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) => inputSchema.parse(raw))
  .handler(async (): Promise<CosmicSearchResult> => {
    // No inventory lookup, user query egress, generation or usage log until admission is reviewed.
    throw new ProviderAdmissionRequired()
  })
