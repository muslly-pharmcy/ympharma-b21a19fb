import { createFileRoute } from '@tanstack/react-router'
import { timingSafeEqual } from 'node:crypto'

function authorized(request: Request): boolean {
  const provided = request.headers.get('x-cron-secret') ?? ''
  const expected = process.env['CRON_SECRET'] ?? ''
  if (!expected) return false
  const a = Buffer.from(provided)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

// Shared-secret protected legacy cron. Held scope is not a successful delivery.
export const Route = createFileRoute('/api/public/hooks/daily-report')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!process.env['CRON_SECRET']) return new Response('cron secret not configured', { status: 500 })
        if (!authorized(request)) return new Response('unauthorized', { status: 401 })

        try {
          const { dispatchDailyReport } = await import('@/lib/reports/daily-dispatcher.server')
          const result = await dispatchDailyReport()
          return Response.json({
            ok: false,
            disposition: result.disposition,
            emailQueued: result.emailQueued,
            archiveSaved: result.archiveSaved,
          }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
        } catch {
          return Response.json({ ok: false, disposition: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
        }
      },
    },
  },
})
