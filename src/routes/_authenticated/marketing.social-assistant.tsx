import { createFileRoute } from '@tanstack/react-router'
import { SocialAssistantPage } from '@/modules/marketing/SocialAssistantPage'

export const Route = createFileRoute('/_authenticated/marketing/social-assistant')({
  head: () => ({
    meta: [
      { title: 'مساعد المحتوى الاجتماعي — صيدلية المصلي' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: SocialAssistantPage,
})

