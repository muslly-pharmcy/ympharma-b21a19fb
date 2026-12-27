import { createFileRoute } from '@tanstack/react-router'
import { PediatricDose } from '@/shared/components/tools/PediatricDose'

export const Route = createFileRoute('/tools/pediatric-dose')({
  head: () => {
    const title = 'إرشاد جرعات الأطفال — صيدلية المصلي'
    const description = 'معلومات للتحضير لمراجعة جرعة الطفل مع الصيدلي؛ لا تتضمن الأداة حاسبة جرعات طبية.'
    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:type', content: 'website' },
        { name: 'twitter:card', content: 'summary' },
      ],
      links: [{ rel: 'canonical', href: 'https://muslly.com/tools/pediatric-dose' }],
    }
  },
  component: PediatricDose,
})
