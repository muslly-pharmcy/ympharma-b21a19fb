import { Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { BookOpen, MessageCircle, Search } from 'lucide-react'

export default function AIChat() {
  const navigate = useNavigate()
  const [productName, setProductName] = useState('')
  const query = productName.trim()
  return (
    <main dir="rtl" className="mx-auto max-w-2xl space-y-5 px-4 py-8">
      <header className="space-y-2">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
          <BookOpen className="h-6 w-6 text-primary" aria-hidden="true" /> البحث عن دواء في المصلي
        </h1>
        <p className="text-sm leading-7 text-muted-foreground">
          ابحث بالاسم التجاري أو العلمي وافتح بطاقة الصنف. النشرة تظهر فقط بعد مطابقة الصنف ومراجعتها صيدلانيًا. هذه الصفحة للبحث وليست محادثة آلية.
        </p>
      </header>
      <form
        className="space-y-3 rounded-2xl border border-border bg-card p-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (query.length >= 2) void navigate({ to: '/search', search: { q: query } })
        }}
      >
        <label htmlFor="medication-search-name" className="block text-sm font-semibold">اسم الدواء أو المادة الفعالة</label>
        <input
          id="medication-search-name"
          value={productName}
          onChange={(event) => setProductName(event.target.value)}
          maxLength={90}
          autoComplete="off"
          aria-describedby="medication-search-privacy"
          className="min-h-11 w-full rounded-xl border border-input bg-background px-3"
        />
        <p id="medication-search-privacy" className="text-xs text-muted-foreground">
          اكتب اسم المنتج فقط، ولا تدخل وصفة أو اسم مريض أو تفاصيل صحية.
        </p>
        <button
          type="submit"
          disabled={query.length < 2}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          <Search className="h-4 w-4" aria-hidden="true" /> ابحث عن الصنف
        </button>
      </form>
      <a href="https://guide.muslly.com/" target="_blank" rel="noopener noreferrer" className="block min-h-11 font-semibold text-primary underline">دليل الدواء اليمني</a>
      <Link to="/contact" className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline">
        <MessageCircle className="h-4 w-4" aria-hidden="true" /> اسأل الصيدلي عن الجرعة أو التداخلات
      </Link>
      <p className="text-xs text-muted-foreground">هذه الصفحة لا تشخّص ولا تقترح جرعة شخصية ولا تستقبل وصفات.</p>
    </main>
  )
}
