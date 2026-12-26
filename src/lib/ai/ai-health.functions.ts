import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'
import type { AiHealthSummary } from './observability.server'

/**
 * Read-only AI health snapshot for the Control Tower.
 * Admin/owner only — held until scoped metrics are verified.
 */
export const getAiHealth = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) =>
    z.object({ hours: z.number().int().min(1).max(168).default(24) }).parse(raw ?? {}),
  )
  .handler(async ({ data, context }): Promise<AiHealthSummary> => {
    const { getAiHealthForActor } = await import('./ai-health-boundary.server')
    return getAiHealthForActor(context, data.hours)
  })
