import { createServerFn } from '@tanstack/react-start'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'
import { z } from 'zod'

async function assertAdmin(context: Parameters<typeof import('@/lib/integrations/google-sheets/legacy-admin.server').requireLegacyCrmAdministrator>[0]) {
  const { requireLegacyCrmAdministrator } = await import('@/lib/integrations/google-sheets/legacy-admin.server')
  await requireLegacyCrmAdministrator(context)
}

/** Planetary status board (last 24h). */
export const getPlanetaryStatus = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context)
    const { planetaryStatus } = await import('@/lib/ai/runtime/telemetry.server')
    return planetaryStatus(24)
  })

/** Legacy log status only; historical rows have no tenant ownership. */
export const getCrmSyncLog = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getLegacyCrmLogStatus } = await import('@/lib/integrations/google-sheets/legacy-admin.server')
    return getLegacyCrmLogStatus(context)
  })

/** Build today's executive report without sending it. */
export const previewDailyReport = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context)
    const { buildDailyReport, renderWhatsAppSummary, whatsappLink } = await import(
      '@/lib/reports/daily-dispatcher.server'
    )
    const report = await buildDailyReport()
    return { report, whatsappUrl: whatsappLink(renderWhatsAppSummary(report)) }
  })

/** Send the executive report now. */
export const sendDailyReportNow = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context)
    const { dispatchDailyReport } = await import('@/lib/reports/daily-dispatcher.server')
    const { report, emailQueued, whatsappUrl } = await dispatchDailyReport()
    return { emailQueued, whatsappUrl, sessions: report.visitors.sessions }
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
