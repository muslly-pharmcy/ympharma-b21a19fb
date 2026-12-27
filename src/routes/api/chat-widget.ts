// Public patient-chat surface. External generation is held until reviewed
// provider admission and privacy boundaries exist. Anonymous and bearer
// callers have the same unprivileged held response; no body, token or IP read.
import { createFileRoute } from '@tanstack/react-router'
import { ProviderAdmissionRequired } from '@/lib/ai/runtime/provider-admission-hold'

export const Route = createFileRoute('/api/chat-widget')({
  server: {
    handlers: {
      POST: async () => {
        const hold = new ProviderAdmissionRequired()
        return Response.json(
          {
            error: hold.code,
            reply: 'المساعد الصحي الذكي متوقف مؤقتًا. تواصل مع فريق الصيدلية للاستفسار الدوائي. في حالة الطوارئ اطلب المساعدة الطبية العاجلة.',
            correlationId: crypto.randomUUID(),
          },
          { status: 503, headers: { 'cache-control': 'no-store' } },
        )
      },
    },
  },
})
