import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { readGuideReferenceReview } from '@/lib/guide-reference-review.functions'
import { BookOpen, ChevronDown, Search } from 'lucide-react'
const fields = {name:'الاسم التجاري',scientific_name:'المادة العلمية',manufacturer:'الشركة',agent_name:'الوكيل',source_item_code:'رمز المصدر'} as const
const priceStates = {all:'كل الأسعار',available_reference:'سعر مرجعي متوفر',missing_or_nonpositive:'غير متوفر',conflict:'تعارض يحتاج تدقيقًا'} as const
const decisions: Record<string,string> = {invalid_name:'اسم يحتاج مراجعة',new_reference_only:'مرجع جديد غير مربوط',review_name_or_conflicting_fields:'مرشح للمطابقة',exact_reference_fields_review:'مطابقة حقول تحتاج اعتماد'}
type Field = keyof typeof fields
type PriceState = keyof typeof priceStates
export function GuideReferenceReview() {
  const [open,setOpen]=useState(false)
  const [draft,setDraft]=useState('')
  const [field,setField]=useState<Field>('name')
  const [availability,setAvailability]=useState<PriceState>('all')
  const [query,setQuery]=useState({search:'',field:'name' as Field,availability:'all' as PriceState,page:1})
  const result=useQuery({queryKey:['private-guide-reference-review',query],queryFn:()=>readGuideReferenceReview({data:query}),enabled:open,gcTime:0,staleTime:0,retry:false})
  const data=result.data
  return <section className="rounded-2xl border border-border bg-card p-4 sm:p-5" dir="rtl">
    <button type="button" onClick={()=>setOpen(!open)} aria-expanded={open} className="flex min-h-11 w-full items-center justify-between gap-3 text-right font-bold">
      <span className="flex items-center gap-2"><BookOpen className="h-5 w-5 text-teal-600" aria-hidden/> دليل الدواء اليمني • مراجع الأسعار</span><ChevronDown className={'h-5 w-5 '+(open?'rotate-180':'')} aria-hidden/>
    </button>
    {open && <div className="mt-4 space-y-4">
      <p className="rounded-lg bg-muted p-3 text-sm">مكتبة منفصلة عن المخزون. أسعار الجمهور مرجعية من المصدر بتاريخ جمع البيانات، لا تعني سعر بيع أو توفرًا حاليًا. لا تُدمج الأصناف المتشابهة أو تُغيّر الأسعار تلقائيًا.</p>
      <form className="grid gap-2 sm:grid-cols-[1fr_180px_180px_auto]" onSubmit={e=>{e.preventDefault();setQuery({search:draft.trim(),field,availability,page:1})}}>
        <label className="sr-only" htmlFor="guide-search">بحث الدليل</label><input id="guide-search" className="min-h-11 rounded-lg border bg-background px-3" value={draft} maxLength={100} onChange={e=>setDraft(e.target.value)} placeholder="اكتب الاسم أو المادة أو الوكيل…"/>
        <label className="sr-only" htmlFor="guide-field">مجال البحث</label><select id="guide-field" className="min-h-11 rounded-lg border bg-background px-2" value={field} onChange={e=>setField(e.target.value as Field)}>{Object.entries(fields).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
        <label className="sr-only" htmlFor="guide-price">حالة السعر</label><select id="guide-price" className="min-h-11 rounded-lg border bg-background px-2" value={availability} onChange={e=>setAvailability(e.target.value as PriceState)}>{Object.entries(priceStates).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
        <button className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 font-semibold text-white" type="submit"><Search className="h-4 w-4" aria-hidden/> بحث</button>
      </form>
      {result.isPending && <p role="status">جاري تحميل الدليل…</p>}
      {result.isError && <p role="alert" className="text-destructive">تعذر قراءة المكتبة. تحقق من عضوية المؤسسة والصلاحيات ثم أعد المحاولة.</p>}
      {!result.isPending && !result.isError && !data?.batch && <p>لا توجد دفعة مراجعة في مؤسستك.</p>}
      {!result.isPending && !result.isError && data?.batch && <>
        <div className="flex flex-wrap gap-3 text-sm"><strong>{data.batch.expected_rows.toLocaleString('ar')} مرجعًا</strong><span>{data.count.toLocaleString('ar')} نتيجة</span><span>جمع المصدر: {data.batch.source_retrieved_on}</span></div>
        <div className="grid gap-2">{data.rows.map(r=><article key={r.source_id} className="grid gap-2 rounded-xl border bg-background p-3 sm:grid-cols-[1fr_auto]">
          <div className="min-w-0"><h3 className="break-words font-bold">{r.name || 'اسم غير صالح'}</h3><p className="break-words text-sm text-muted-foreground">{[r.scientific_name,r.concentration,r.packaging].filter(Boolean).join(' • ') || 'تفاصيل غير متوفرة'}</p><p className="break-words text-xs">{[r.manufacturer,r.agent_name].filter(Boolean).join(' • ') || 'الشركة والوكيل غير متاحين'}</p><p className="mt-1 text-xs text-muted-foreground">{decisions[r.decision]} | مرجع {r.source_id}</p></div>
          <div className="flex flex-col items-start justify-center gap-1"><span className="font-semibold">{r.reference_price_yer==null?'بالاستفسار':new Intl.NumberFormat('ar-YE',{maximumFractionDigits:4}).format(r.reference_price_yer)+' ر.ي. مرجعي'}</span><span className="text-xs">{priceStates[r.price_status]}</span></div>
        </article>)}</div>
        {!data.rows.length&&<p role="status">لم توجد مراجع مطابقة.</p>}
        <div className="flex items-center justify-between"><button className="min-h-11 rounded-lg border px-3" disabled={query.page<=1||result.isFetching} onClick={()=>setQuery(q=>({...q,page:q.page-1}))}>السابق</button><span>صفحة {query.page}</span><button className="min-h-11 rounded-lg border px-3" disabled={query.page*50>=data.count||result.isFetching} onClick={()=>setQuery(q=>({...q,page:q.page+1}))}>التالي</button></div>
      </>}
    </div>}
  </section>
}
