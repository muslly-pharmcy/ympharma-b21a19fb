import { createFileRoute } from '@tanstack/react-router'
import { SymptomWizard } from '@/shared/components/tools/SymptomWizard'

export const Route = createFileRoute('/tools/symptoms')({
  head: () => {
    const title = 'مرشد الأعراض التفاعلي — صيدلية المصلي'
    const description =
      'مرشد توعوي محدود للعلامات الخطرة ومراجعة المختص، وليس تشخيصًا أو توصية علاج ذاتي.'
    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:type', content: 'website' },
        { name: 'twitter:card', content: 'summary' },
      ],
      links: [{ rel: 'canonical', href: 'https://muslly.com/tools/symptoms' }],
    }
  },
  component: SymptomWizard,
})
