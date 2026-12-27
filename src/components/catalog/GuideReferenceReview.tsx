import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { readGuideReferenceReview, readGuideReferenceSummary } from '@/lib/guide-reference-review.functions'
import { missingReferenceFields } from '@/lib/guide-reference-review-summary'
import { BookOpen, ChevronDown, Search } from 'lucide-react'
const fields = {name:'الاسم التجاري',scientific_name:'المادة العلمية',manufacturer:'الشركة',agent_name:'الوكيل',source_item_code:'رمز المصدر'} as const
const priceStates = {all:'كل الأسعار',available_reference:'سعر مرجعي متوفر',missing_or_nonpositive:'غير متوفر',conflict:'تعارض يحتاج تدقيقًا'} as const
const decisions = {invalid_name:'اسم يحتاج مراجعة',new_reference_only:'مرجع جديد غير مربوط',review_name_or_conflicting_fields:'مرشح للمطابقة',exact_reference_fields_review:'مطابقة حقول تحتاج اعتماد'} as const
const fieldLabels = {name:'الاسم',scientific_name:'المادة العلمية',manufacturer:'الشركة',concentration:'التركيز',packaging:'العبوة'}
type Field = keyof typeof fields
type PriceState = keyof typeof priceStates
type Decision = 'all'|keyof typeof decisions
export function GuideReferenceReview() {
  const [open,setOpen]=useState(false)
  const [draft,setDraft]=useState('')
  const [field,setField]=useState<Field>('name')
  const [availability,setAvailability]=useState<PriceState>('all')
  const [decision,setDecision] = useState<Decision>('all')
  const [query,setQuery]=useState({search:'',field:'name' as Field,availability:'all' as PriceState,decision:'all' as Decision,page:1})
  const result=useQuery({queryKey:['private-guide-reference-review',query],queryFn:()=>readGuideReferenceReview({data:query}),enabled:open,gcTime:0,staleTime:0,retry:false})
  const status=useQuery({queryKey:['private-guide-reference-review','summary'],queryFn:()=>readGuideReferenceSummary(),enabled:open,gcTime:0,staleTime:30_000,retry:false})
  const data=result.data
  const summary=!result.isError && !status.isError && status.data?.batchId===data?.batch?.id ? status.data : null
  const selectDecision=(value:Decision)=>{setDecision(value);setQuery(q=>({...q,decision:value,page:1}))}
  return <section className="rounded-2xl border border-border bg-card p-4 sm:p-5" dir="rtl">
    <button type="button" onClick={()=>setOpen(!open)} aria-expanded={open} className="flex min-h-11 w-full items-center justify-between gap-3 text-right font-bold">
      <span className="flex items-center gap-2"><BookOpen className="h-5 w-5 text-teal-600" aria-hidden/> دليل الدواء اليمني • مراجع الأسعار</span><ChevronDown className={'h-5 w-5 '+(open?'rotate-180':'')} aria-hidden/>
    </button>
    {open && <div className="mt-4 space-y-4">
      <p className="rounded-lg bg-muted p-3 text-sm">مكتبة منفصلة عن المخزون. أسعار الدليل مرجعية من المصدر بتاريخ جمع البيانات، لا تعني سعر بيع أو توفرًا حاليًا. لا تُدمج الأصناف المتشابهة أو تُغيّر الأسعار تلقائيًا. اكتمال الحقول لا يثبت هوية الصنف.</p>
      {status.isPending && <p role="status" className="text-sm">جاري التحقق من إحصاء الدفعة…</p>}
      {(status.isError || (status.data && data?.batch && !summary)) && <p role="alert" className="text-destructive text-sm">تعذر التحقق من إحصاء الدفعة. <button type="button" className="underline" onClick={()=>{void status.refetch();void result.refetch()}}>إعادة القراءة</button></p>}
      {summary && <div className="space-y-3 rounded-xl border bg-background p-3" aria-label="حالة مراجعة الدفعة">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold">أولويات المراجعة • الدفعة كاملة</h3>
          <span className="text-sm">{summary.summary.total.toLocaleString('ar')} مرجعًا مقروءًا فعليًا</span>
        </div>
        {summary.expectedRows !== summary.summary.total && <p role="alert" className="text-destructive text-sm">عدد الصفوف المقروءة لا يطابق العدد المتوقع ({summary.expectedRows.toLocaleString('ar')}). لا تعتبر الدفعة مكتملة.</p>}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {(['invalid_name','review_name_or_conflicting_fields','exact_reference_fields_review','new_reference_only'] as const).map((key,i)=><button type="button" key={key} aria-pressed={query.decision===key} onClick={()=>selectDecision(key)} className={'min-h-11 rounded-lg border px-3 py-2 text-right '+(query.decision===key?'ring-2 ring-teal-600 ':'')+(i<2?'border-amber-500/50':'border-border')}>
            <span className="block text-xs">{decisions[key]}</span><strong>{summary.summary[key].toLocaleString('ar')}</strong>
          </button>)}
        </div>
        <button type="button" className="min-h-11 rounded-lg border px-3 text-sm" aria-pressed={query.decision==='all'} onClick={()=>selectDecision('all')}>كل قرارات المراجعة</button>
        <div className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
          <span>سعر مرجعي: <strong>{summary.summary.available_reference.toLocaleString('ar')}</strong></span>
          <span>سعر غير متوفر: <strong>{summary.summary.missing_or_nonpositive.toLocaleString('ar')}</strong></span>
          <span>تعارض سعري: <strong>{summary.summary.conflict.toLocaleString('ar')}</strong></span>
          <span>هوية متحققة: <strong>{summary.summary.verified_identity.toLocaleString('ar')}</strong></span>
          <span>نشر تلقائي مسجل: <strong>{summary.summary.auto_publish.toLocaleString('ar')}</strong></span>
        </div>
        <p className="text-xs text-muted-foreground">الإحصاء خاص بمراجع هذه المؤسسة والدفعة فقط؛ لا يقيس توفر المخزون، سعر البيع أو صلاحية الاستبدال الدوائي.</p>
      </div>}
      <form className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[1fr_160px_160px_180px_auto]" onSubmit={e=>{e.preventDefault();setQuery({search:draft.trim(),field,availability,decision,page:1})}}>
        <label className="sr-only" htmlFor="guide-search">بحث الدليل</label><input id="guide-search" className="min-h-11 rounded-lg border bg-background px-3" value={draft} maxLength={100} onChange={e=>setDraft(e.target.value)} placeholder="اكتب الاسم أو المادة أو الوكيل…"/>
        <label className="sr-only" htmlFor="guide-field">مجال البحث</label><select id="guide-field" className="min-h-11 rounded-lg border bg-background px-2" value={field} onChange={e=>setField(e.target.value as Field)}>{Object.entries(fields).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
        <label className="sr-only" htmlFor="guide-price">حالة السعر</label><select id="guide-price" className="min-h-11 rounded-lg border bg-background px-2" value={availability} onChange={e=>setAvailability(e.target.value as PriceState)}>{Object.entries(priceStates).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
        <label className="sr-only" htmlFor="guide-decision">قرار المراجعة</label><select id="guide-decision" className="min-h-11 rounded-lg border bg-background px-2" value={decision} onChange={e=>setDecision(e.target.value as Decision)}><option value="all">كل قرارات المراجعة</option>{Object.entries(decisions).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
        <button className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 font-semibold text-white" type="submit"><Search className="h-4 w-4" aria-hidden/> بحث</button>
      </form>
      {result.isPending && <p role="status">جاري تحميل الدليل…</p>}
      {result.isError && <p role="alert" className="text-destructive">تعذر قراءة المكتبة. تحقق من عضوية المؤسسة والصلاحيات ثم أعد المحاولة.</p>}
      {!result.isPending && !result.isError && !data?.batch && <p>لا توجد دفعة مراجعة في مؤسستك.</p>}
      {!result.isPending && !result.isError && data?.batch && <>
        <div className="flex flex-wrap gap-3 text-sm"><strong>{data.batch.expected_rows.toLocaleString('ar')} مرجعًا متوقعًا</strong><span>{data.count.toLocaleString('ar')} نتيجة</span><span>جمع المصدر: {data.batch.source_retrieved_on}</span></div>
        <div className="grid gap-2">{data.rows.map(r=>{const missing=missingReferenceFields(r);return <article key={r.source_id} className="grid gap-2 rounded-xl border bg-background p-3 sm:grid-cols-[1fr_auto]">
          <div className="min-w-0"><h3 className="break-words font-bold">{r.name || 'اسم غير صالح'}</h3><p className="break-words text-sm text-muted-foreground">{[r.scientific_name,r.concentration,r.packaging].filter(Boolean).join(' • ') || 'تفاصيل غير متوفرة'}</p><p className="break-words text-xs">{[r.manufacturer,r.agent_name].filter(Boolean).join(' • ') || 'الشركة والوكيل غير متاحين'}</p><p className="mt-1 text-xs text-muted-foreground">{decisions[r.decision]} | مرجع {r.source_id}</p><p className="mt-1 text-xs text-muted-foreground">{missing.length?'حقول مصدر ناقصة: '+missing.map(key=>fieldLabels[key]).join('، '):'الحقول الخمسة متاحة؛ الهوية تحتاج تحققًا مستقلًا'}</p></div>
          <div className="flex flex-col items-start justify-center gap-1"><span className="font-semibold">{r.price_status!=='available_reference'||r.reference_price_yer==null||r.reference_price_yer<=0?'لا سعر مرجعي معتمد للعرض':new Intl.NumberFormat('ar-YE',{maximumFractionDigits:4}).format(r.reference_price_yer)+' ر.ي. مرجعي'}</span><span className="text-xs">{priceStates[r.price_status]}</span></div>
        </article>})}</div>
        {!data.rows.length&&<p role="status">لم توجد مراجع مطابقة.</p>}
        <div className="flex items-center justify-between"><button className="min-h-11 rounded-lg border px-3" disabled={query.page<=1||result.isFetching} onClick={()=>setQuery(q=>({...q,page:q.page-1}))}>السابق</button><span>صفحة {query.page}</span><button className="min-h-11 rounded-lg border px-3" disabled={query.page*50>=data.count||result.isFetching} onClick={()=>setQuery(q=>({...q,page:q.page+1}))}>التالي</button></div>
      </>}
    </div>}
  </section>
}
