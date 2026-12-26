import { createServerFn } from '@tanstack/react-start'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'
import { z } from 'zod'

/** Legacy planetary status cannot assert scoped telemetry completeness. */
export const getPlanetaryStatus = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getLegacyPlanetaryStatusForActor } = await import('@/lib/reports/daily-dispatcher.server')
    return getLegacyPlanetaryStatusForActor(context)
  })

/** Legacy log status only; historical rows have no tenant ownership. */
export const getCrmSyncLog = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getLegacyCrmLogStatus } = await import('@/lib/integrations/google-sheets/legacy-admin.server')
    return getLegacyCrmLogStatus(context)
  })

/** Return the authorized disposition without generating unscoped data. */
export const previewDailyReport = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { previewDailyReportForActor } = await import('@/lib/reports/daily-dispatcher.server')
    return previewDailyReportForActor(context)
  })

/** Legacy sending stays held until a validated scoped delivery contract exists. */
export const sendDailyReportNow = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { sendDailyReportForActor } = await import('@/lib/reports/daily-dispatcher.server')
    return sendDailyReportForActor(context)
  })

const settingsSchema = z.object({
  spreadsheetId: z.string().trim().max(200).optional(),
  range: z.string().trim().max(100).optional(),
  webhookUrl: z.string().trim().url().max(500).or(z.literal('')).optional(),
})

/** Legacy destination changes are not authorized until scoped configuration exists. */
export const updateSheetsSettings = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) => settingsSchema.parse(raw))
  .handler(async ({ context }) => {
    const { rejectLegacyCrmSettingsUpdate } = await import('@/lib/integrations/google-sheets/legacy-admin.server')
    return rejectLegacyCrmSettingsUpdate(context)
  })

/** Return a hold disposition without loading global or secret destination values. */
export const getSheetsSettings = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getLegacyCrmSettingsStatus } = await import('@/lib/integrations/google-sheets/legacy-admin.server')
    return getLegacyCrmSettingsStatus(context)
  })
