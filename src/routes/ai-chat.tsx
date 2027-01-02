import { createFileRoute } from '@tanstack/react-router'
import AIChat from '@/pages/AIChat'

export const Route = createFileRoute('/ai-chat')({
  head: () => ({
    meta: [
      { title: 'البحث عن دواء | صيدلية المصلي — عدن' },
      { name: 'description', content: 'ابحث عن بطاقة الدواء أو احصل على تواصل مباشر مع الصيدلية. الدليل يظهر بعد مطابقة النشرة ومراجعتها.' },
      { name: 'robots', content: 'noindex, follow' },
    ],
  }),
  component: AIChat,
})
