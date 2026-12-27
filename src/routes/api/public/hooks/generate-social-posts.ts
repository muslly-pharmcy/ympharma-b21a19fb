import { createFileRoute } from '@tanstack/react-router'
import { timingSafeEqual } from 'node:crypto'
import { ProviderAdmissionRequired } from '@/lib/ai/runtime/provider-admission-hold'

// Authenticated cron surface. Generation and queue writes remain held until
// provider admission and review of the content workflow are both approved.
export const Route = createFileRoute('/api/public/hooks/generate-social-posts')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const provided = request.headers.get('x-cron-secret') ?? ''
        const expected = process.env.CRON_SECRET ?? ''
        if (!expected) return new Response('cron secret not configured', { status: 500 })
        const a = Buffer.from(provided)
        const b = Buffer.from(expected)
        if (a.length !== b.length || !timingSafeEqual(a, b)) {
          return new Response('unauthorized', { status: 401 })
        }

        return Response.json(
          { ok: false, inserted: 0, error: new ProviderAdmissionRequired().code },
          { status: 503, headers: { 'cache-control': 'no-store' } },
        )
      },
    },
  },
})
