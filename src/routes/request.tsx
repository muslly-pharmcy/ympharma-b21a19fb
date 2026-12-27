import { createFileRoute } from '@tanstack/react-router'
import { RequestPage } from '@/components/store/MedicalRequestPage'

export const Route = createFileRoute('/request')({
  head: () => ({
    meta: [
      { title: 'اطلب دواء أو استشارة — صيدلية المصلي' },
      {
        name: 'description',
        content:
          'أرسل طلب دواء أو حجز استشارة صيدلانية من صيدلية المصلي في عدن. يُراجع الفريق طلبك قبل تأكيد أي تفاصيل.',
      },
      { property: 'og:title', content: 'اطلب دواء أو استشارة — صيدلية المصلي' },
      { property: 'og:description', content: 'طلب دواء أو استشارة صيدلانية عبر الإنترنت.' },
      { property: 'og:url', content: 'https://muslly.com/request' },
    ],
    links: [{ rel: 'canonical', href: 'https://muslly.com/request' }],
  }),
  component: RequestPage,
})

