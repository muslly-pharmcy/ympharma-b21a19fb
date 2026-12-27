import { createFileRoute } from '@tanstack/react-router'
import { SchedulePlanner } from '@/shared/components/tools/SchedulePlanner'

export const Route = createFileRoute('/tools/schedule')({
  head: () => {
    const title = 'مخطط جدول الأدوية — صيدلية المصلي'
    const description = 'دوّن المواعيد التي حددها الطبيب أو الصيدلي بنفسك؛ لا تقترح الأداة جرعات أو فواصل ولا ترسل تنبيهات.'
    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:type', content: 'website' },
        { name: 'twitter:card', content: 'summary' },
      ],
      links: [{ rel: 'canonical', href: 'https://muslly.com/tools/schedule' }],
    }
  },
  component: SchedulePlanner,
})
