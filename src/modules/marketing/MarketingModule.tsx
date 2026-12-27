import { useMemo, useState } from 'react'
import { Megaphone } from 'lucide-react'
import { getMarketingIdeas, MARKETING_IDEA_COUNT, marketingThemes, marketingAudiences, marketingHooks, marketingChannels, marketingPriorities, type MarketingFilters } from './marketing-ideas'

const filterOptions = [
  { key:'theme', label:'الموضوع', options:marketingThemes },
  { key:'audience', label:'سياق الجمهور العام', options:marketingAudiences },
  { key:'hook', label:'أسلوب تقديم الفكرة', options:marketingHooks },
  { key:'channel', label:'وسيلة عرض عامة', options:marketingChannels },
] as const
const formatCount=(value:number)=>value.toLocaleString('en-US')

export function MarketingModule() {
  const [filters,setFilters]=useState<MarketingFilters>({})
  const [page,setPage]=useState(1)
  const results=useMemo(()=>getMarketingIdeas(filters,page,12),[filters,page])
  return (
    <section dir="rtl" className="space-y-6">
      <header className="glass-panel rounded-2xl p-5">
        <h2 className="flex items-center gap-2 text-xl font-bold"><Megaphone className="w-5 h-5 text-primary" aria-hidden="true" />مخطط جذب العملاء</h2>
        <div className="mt-3 flex flex-wrap gap-4 items-center">
          <p className="rounded-xl bg-teal-50 p-4 text-teal-950 font-bold text-2xl">{formatCount(MARKETING_IDEA_COUNT)} فكرة مركبة</p>
          <p className="rounded-xl bg-amber-50 p-4 text-amber-950 font-semibold">مسودات للمراجعة فقط</p>
        </div>
        <p className="mt-3 text-sm">10 مواضيع × 10 سياقات عامة × 10 أساليب × 10 وسائل عرض. هذه تركيبات قابلة للاختيار وليست نتائج حملات أو 10 آلاف استراتيجية مستقلة.</p>
        <p className="mt-2 text-sm">لا اتصال بقوائم العملاء، ولا إرسال أو نشر أو حفظ حملات. الأداء الفعلي غير مقاس. راجع النص والحقائق والأذونات قبل استخدام أي مسودة.</p>
      </header>
      <div className="glass-panel rounded-2xl p-5 space-y-3">
        <h3 className="font-semibold">ابدأ بهذه</h3>
        <p className="text-sm">ست أولويات مقترحة للتجربة، لا ترتيب أداء مثبت.</p>
        <div className="flex flex-wrap gap-2">{marketingPriorities.map(priority=><button type="button" key={priority.label} className="rounded-lg border px-3 py-2" onClick={()=>{setFilters(priority.filters);setPage(1)}}>{priority.label}</button>)}</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {filterOptions.map(({key,label,options})=>(
            <label key={key} className="flex flex-col gap-1 text-sm font-medium">
              {label}
              <select value={filters[key]??''} onChange={e=>{setFilters(previous=>({...previous,[key]:e.target.value}));setPage(1)}} className="rounded-lg border bg-background p-3">
                <option value="">الكل</option>
                {options.map(option=><option key={option.id} value={option.id}>{option.label}</option>)}
              </select>
            </label>
          ))}
        </div>
        <button type="button" className="rounded-lg border px-4 py-2" onClick={()=>{setFilters({});setPage(1)}}>إعادة ضبط الفلاتر</button>
        <p role="status" className="text-sm font-medium">{formatCount(results.total)} فكرة مطابقة، صفحة {formatCount(results.page)} من {formatCount(results.pageCount)}</p>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {results.rows.map(row=>(
          <article key={row.id} className="glass-panel rounded-2xl p-4 space-y-2">
            <h3 className="font-semibold text-lg">{row.theme.label} · {row.hook.label}</h3>
            <p className="text-sm">{row.audience.label} · {row.channel.label}</p>
            <p className="text-xs break-all" dir="ltr">{row.id}</p>
            <label className="block text-sm font-medium">المسودة (حدد النص لنسخه يدويًا)
              <textarea readOnly value={row.draft} rows={5} className="block w-full rounded-lg border bg-background p-3 mt-1 resize-y text-sm" aria-label={`مسودة ${row.id}`} />
            </label>
            <p className="text-sm"><strong>التنفيذ المقترح:</strong> {row.task}</p>
            <p className="text-sm"><strong>مؤشر القياس المقترح:</strong> {row.metric}</p>
            <details className="rounded-lg border p-3 text-sm">
              <summary className="cursor-pointer font-medium">قائمة المراجعة قبل الاستخدام</summary>
              <ul className="list-disc pr-5 mt-2 space-y-2">{row.checklist.map(item=><li key={item}>{item}</li>)}</ul>
            </details>
          </article>
        ))}
      </div>
      <nav aria-label="صفحات الأفكار" className="flex flex-wrap items-center justify-center gap-3">
        <button type="button" disabled={results.page===1} onClick={()=>setPage(1)} className="rounded-lg border px-3 py-2 disabled:opacity-40">الأولى</button>
        <button type="button" disabled={results.page===1} onClick={()=>setPage(results.page-1)} className="rounded-lg border px-3 py-2 disabled:opacity-40">السابقة</button>
        <button type="button" disabled={results.page===results.pageCount} onClick={()=>setPage(results.page+1)} className="rounded-lg border px-3 py-2 disabled:opacity-40">التالية</button>
        <button type="button" disabled={results.page===results.pageCount} onClick={()=>setPage(results.pageCount)} className="rounded-lg border px-3 py-2 disabled:opacity-40">الأخيرة</button>
      </nav>
    </section>
  )
}
