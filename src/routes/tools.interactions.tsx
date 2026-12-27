import { createFileRoute } from '@tanstack/react-router'
import { InteractionsTool } from '@/shared/components/tools/InteractionsTool'

export const Route = createFileRoute('/tools/interactions')({
  head: () => {
    const title = 'فاحص التداخلات الدوائية — صيدلية المصلي'
    const description =
      'استعرض التداخلات المسجلة ضمن قاعدة بيانات محدودة؛ غياب التحذير ليس دليلاً على سلامة الجمع بين الأدوية.'
    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:type', content: 'website' },
        { name: 'twitter:card', content: 'summary' },
      ],
      links: [{ rel: 'canonical', href: 'https://muslly.com/tools/interactions' }],
    }
  },
  component: InteractionsTool,
})
