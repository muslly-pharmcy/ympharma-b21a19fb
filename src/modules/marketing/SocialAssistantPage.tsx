import { Sparkles } from 'lucide-react'
import { MarketingModule } from './MarketingModule'

export function SocialAssistantPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 pt-24 md:p-8 md:pt-24" dir="rtl">
      <header className="flex items-center gap-3">
        <Sparkles className="h-6 w-6 text-primary" aria-hidden="true" />
        <div>
          <h1 className="text-2xl font-bold text-gray-900">مساعد المحتوى الاجتماعي</h1>
          <p className="text-sm text-gray-500">إعداد المحتوى ومراجعته قبل النشر.</p>
        </div>
      </header>
      <section role="status" className="rounded-2xl border border-gray-200 bg-white/80 p-4 shadow-sm">
        <h2 className="font-semibold text-gray-900">التوليد الخارجي متوقف مؤقتًا</h2>
        <p className="mt-2 text-sm leading-relaxed text-gray-700">
          يتطلب توليد المنشورات اعتماد مزوّد الخدمة وحجز الميزانية أولًا.
          لا تولّد هذه الصفحة منشورات ولا تشاركها ولا ترسل بيانات المنتجات إلى مزوّد خارجي.
        </p>
        <p className="mt-2 text-sm leading-relaxed text-gray-700">
          يمكن متابعة التخطيط والمراجعة اليدوية للمحتوى دون استخدام التوليد الخارجي.
          لا تُدخل بيانات المرضى في محتوى التسويق.
        </p>
      </section>
      <MarketingModule />
    </div>
  )
}
