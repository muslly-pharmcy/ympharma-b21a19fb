import { createFileRoute } from '@tanstack/react-router'
import { authenticateCronRequest } from '@/integrations/supabase/cron-auth'

// Twice-daily site check (every 12 hours). Called by the managed schedule only;
// returns counts and check ids, never customer data.
export const Route = createFileRoute('/api/public/hooks/site-health')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await authenticateCronRequest(request)
        if (denied) return denied
        try {
          const { runSiteHealth } = await import('@/lib/site-health/run.server')
          const run = await runSiteHealth('schedule')
          return Response.json(
            {
              ok: true,
              status: run.status,
              passed: run.passed,
              warnings: run.warnings,
              failed: run.failed,
              total: run.total,
              saved: run.id !== null,
              failing: run.checks.filter((c) => c.status === 'fail').map((c) => c.id),
            },
            { headers: { 'cache-control': 'no-store' } },
          )
        } catch (e) {
          console.error('[site-health hook]', e)
          return Response.json({ ok: false }, { status: 500 })
        }
      },
    },
  },
})
