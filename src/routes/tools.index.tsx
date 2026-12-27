import { createFileRoute } from '@tanstack/react-router'
import { ToolsHub, TOOLS, TOOL_FAQS } from '@/shared/components/tools/ToolsHub'

export const Route = createFileRoute('/tools/')({
  head: () => {
    const title = 'الأدوات الطبية التفاعلية — 5 أدوات مجانية من صيدلية المصلي'
    const description =
      'إرشاد جرعات الأطفال، فاحص التداخلات الدوائية، مرشد الأعراض، مخطط جدول الأدوية، وحاسبة كتلة الجسم للبالغين — خمس أدوات عربية مجانية من صيدلية المصلي في عدن.'
    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:type', content: 'website' },
        { property: 'og:url', content: 'https://muslly.com/tools' },
        { name: 'twitter:card', content: 'summary' },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: description },
      ],
      links: [{ rel: 'canonical', href: 'https://muslly.com/tools' }],
      scripts: [
        {
          type: 'application/ld+json',
          children: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: title,
            itemListElement: TOOLS.map((t, i) => ({
              '@type': 'ListItem',
              position: i + 1,
              name: t.title,
              url: `https://muslly.com${t.to}`,
            })),
          }),
        },
        {
          type: 'application/ld+json',
          children: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: TOOL_FAQS.map((f) => ({
              '@type': 'Question',
              name: f.q,
              acceptedAnswer: { '@type': 'Answer', text: f.a },
            })),
          }),
        },
      ],
    }
  },
  component: ToolsHub,
})
