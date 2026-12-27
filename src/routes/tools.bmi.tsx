import { createFileRoute } from '@tanstack/react-router'
import { BmiTool } from '@/shared/components/tools/BmiTool'

export const Route = createFileRoute('/tools/bmi')({
  head: () => {
    const title = 'حاسبة كتلة الجسم للبالغين — صيدلية المصلي'
    const description =
      'احسب مؤشر كتلة الجسم (BMI) للبالغين؛ مؤشر فرز عام وليس تشخيصًا أو توصية بكمية السوائل.'
    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:type', content: 'website' },
        { name: 'twitter:card', content: 'summary' },
      ],
      links: [{ rel: 'canonical', href: 'https://muslly.com/tools/bmi' }],
    }
  },
  component: BmiTool,
})
