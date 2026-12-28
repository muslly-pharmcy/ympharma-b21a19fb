import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { readGuideReferenceReview, readGuideReferenceScope } from '@/lib/guide-reference-review.functions'
import { missingReferenceFields } from '@/lib/guide-reference-review-summary'
import { useAuth } from '@/context/AuthContext'
import { BookOpen, ChevronDown, Search } from 'lucide-react'
const fields = {name:'الاسم التجاري',scientific_name:'المادة العلمية',manufacturer:'الشركة',agent_name:'الوكيل',source_item_code:'رمز المصدر'} as const
const priceStates = {all:'كل الأسعار',available_reference:'سعر مرجعي متوفر',missing_or_nonpositive:'غير متوفر',conflict:'تعارض يحتاج تدقيقًا'} as const
const decisions = {invalid_name:'اسم يحتاج مراجعة',new_reference_only:'مرجع جديد غير مربوط',review_name_or_conflicting_fields:'مرشح للمطابقة',exact_reference_fields_review:'مطابقة حقول تحتاج اعتماد'} as const
const fieldLabels = {name:'الاسم',scientific_name:'المادة العلمية',manufacturer:'الشركة',concentration:'التركيز',packaging:'العبوة'}
type Field = keyof typeof fields
type PriceState = keyof typeof priceStates
type Decision = 'all'|keyof typeof decisions
const privateKey='private-guide-reference-review'
const scopePattern=/^[0-9a-f]{64}$/
const SCOPE_LEASE_MS=10_000
export function GuideReferenceReview() {
  const {session,isLoading}=useAuth()
  const [open,setOpen]=useState(false)
  // The session-bound cache nonce is not the token, user ID, or a reusable credential.
  const sessionKey=useMemo(()=>session ? crypto.randomUUID() : null,[session])
  return <section className="rounded-2xl border border-border bg-card p-4 sm:p-5" dir="rtl">
    <button type="button" onClick={()=>setOpen(!open)} aria-expanded={open} className="flex min-h-11 w-full items-center justify-between gap-3 text-right font-bold">
      <span className="flex items-center gap-2"><BookOpen className="h-5 w-5 text-teal-600" aria-hidden/> دليل الدواء اليمني • مراجع الأسعار</span><ChevronDown className={'h-5 w-5 '+(open?'rotate-180':'')} aria-hidden/>
    </button>
    {open && (!sessionKey || isLoading
      ? <p role="status" className="mt-3 text-sm">يلزم التحقق من جلسة المؤسسة قبل قراءة المراجع.</p>
      : <GuideReviewPanel key={sessionKey} sessionKey={sessionKey}/>)}
  </section>
}

function GuideReviewPanel({sessionKey}:{sessionKey:string}) {
  const [draft,setDraft]=useState('')
  const [field,setField]=useState<Field>('name')
  const [availability,setAvailability]=useState<PriceState>('all')
  const [decision,setDecision] = useState<Decision>('all')
  const [query,setQuery]=useState({search:'',field:'name' as Field,availability:'all' as PriceState,decision:'all' as Decision,page:1})
  const client=useQueryClient()
  const scope=useQuery({
    queryKey:[privateKey,sessionKey,'scope'],
    queryFn:()=>readGuideReferenceScope(),
    gcTime:0,staleTime:0,retry:false,
    refetchInterval:SCOPE_LEASE_MS,refetchIntervalInBackground:false,
    refetchOnWindowFocus:'always',refetchOnReconnect:'always',
  })
  // A successful scope probe grants only a short display lease. Expiry is
  // independent of the query's polling timer, including when polling pauses.
  const [expiredProbeAt,setExpiredProbeAt]=useState<number|null>(null)
  useEffect(()=>{
    const updatedAt=scope.dataUpdatedAt
    const age=Date.now()-updatedAt
    if(!updatedAt || age<0 || age>=SCOPE_LEASE_MS) return
    const timer=setTimeout(()=>setExpiredProbeAt(updatedAt),SCOPE_LEASE_MS-age)
    return ()=>clearTimeout(timer)
  },[scope.dataUpdatedAt])
  const age=Date.now()-scope.dataUpdatedAt
  const leaseFresh=scope.dataUpdatedAt>0 && expiredProbeAt!==scope.dataUpdatedAt && age>=0 && age<SCOPE_LEASE_MS
  const [visibilityBlocked,setVisibilityBlocked]=useState(
    ()=>typeof document==='undefined' || document.visibilityState!=='visible',
  )
  const visibilityEpoch=useRef(0)
  const discardVisibilityProof=useCallback(()=>{visibilityEpoch.current++},[])
  const maskVisibility=useCallback(()=>{
    discardVisibilityProof()
    // A BFCache snapshot may be taken immediately after pagehide. Commit
    // removal of the sensitive DOM synchronously, not in a later effect.
    flushSync(()=>setVisibilityBlocked(true))
  },[discardVisibilityProof])
  const refetchScope=scope.refetch
  const revalidateVisibleScope=useCallback(()=>{
    maskVisibility()
    if(document.visibilityState!=='visible') return
    const epoch=visibilityEpoch.current
    const requestedAt=Date.now()
    // A request begun before pagehide is not proof of the resumed session.
    void client.cancelQueries({queryKey:[privateKey,sessionKey,'scope'],exact:true}).then(()=>{
      if(visibilityEpoch.current!==epoch || document.visibilityState!=='visible') return null
      return refetchScope({cancelRefetch:true})
    }).then(next=>{
      if(next && visibilityEpoch.current===epoch && document.visibilityState==='visible' &&
         next.isSuccess && next.fetchStatus==='idle' && next.dataUpdatedAt>=requestedAt) {
        setVisibilityBlocked(false)
      }
    }).catch(()=>{/* fail closed until a new successful scope read */})
  },[client,sessionKey,maskVisibility,refetchScope])
  useEffect(()=>{
    const onVisibility=()=>{
      if(document.visibilityState==='visible') revalidateVisibleScope()
      else maskVisibility()
    }
    window.addEventListener('pagehide',maskVisibility)
    window.addEventListener('pageshow',revalidateVisibleScope)
    document.addEventListener('visibilitychange',onVisibility)
    return ()=>{
      discardVisibilityProof()
      window.removeEventListener('pagehide',maskVisibility)
      window.removeEventListener('pageshow',revalidateVisibleScope)
      document.removeEventListener('visibilitychange',onVisibility)
    }
  },[discardVisibilityProof,maskVisibility,revalidateVisibleScope])
  const scopeKey=scope.isSuccess && typeof scope.data?.scopeKey==='string' && scopePattern.test(scope.data.scopeKey) ? scope.data.scopeKey : null
  const priorScope=useRef<string|null>(null)
  useEffect(()=>{
    const previous=priorScope.current
    if(previous && previous!==scopeKey) client.removeQueries({queryKey:[privateKey,sessionKey,'data',previous]})
    priorScope.current=scopeKey
  },[client,sessionKey,scopeKey])
  // The lightweight scope probe runs periodically, not the row/count query.
  const result=useQuery({
    queryKey:[privateKey,sessionKey,'data',scopeKey,query],
    queryFn:()=>readGuideReferenceReview({data:query}),
    enabled:scopeKey!==null,gcTime:0,staleTime:0,retry:false,
    refetchOnWindowFocus:'always',refetchOnReconnect:'always',
  })
  const scopeReady=scope.isSuccess && scopeKey!==null && scope.fetchStatus==='idle'
    && leaseFresh && !visibilityBlocked && typeof document!=='undefined' && document.visibilityState==='visible'
  const dataReady=scopeReady && result.isSuccess && result.fetchStatus==='idle' && result.data.scopeKey===scopeKey
  const response=dataReady?result.data:null
  const data=response&&!response.anomaly?response:null
  const summary=data?.batch&&data.summary?{expectedRows:data.batch.expected_rows,summary:data.summary}:null
  const scopeDenied=scope.isError || (scope.isSuccess && scopeKey===null)
  const wrongScope=scopeReady&&result.isSuccess&&result.fetchStatus==='idle'&&result.data.scopeKey!==scopeKey
  const retry=()=>{revalidateVisibleScope();if(scopeKey)void result.refetch()}
  const selectDecision=(value:Decision)=>{setDecision(value);setQuery(q=>({...q,decision:value,page:1}))}
  return <div className="mt-4 space-y-4">
      <p className="rounded-lg bg-muted p-3 text-sm">مكتبة منفصلة عن المخزون. أسعار الدليل مرجعية من المصدر بتاريخ جمع البيانات، لا تعني سعر بيع أو توفرًا حاليًا. لا تُدمج الأصناف المتشابهة أو تُغيّر الأسعار تلقائيًا. اكتمال الحقول لا يثبت هوية الصنف.</p>
      <p aria-label="حدود مطابقة هوية الصنف" className="rounded-lg border border-amber-500/50 bg-muted p-3 text-sm">الباركود والشكل الدوائي غير متوفرين في بيانات هذه المكتبة المرجعية. رمز المصدر ليس باركودًا؛ والاسم أو الحقول المتطابقة لا تكفي لاعتماد الهوية. يلزم التحقق اليدوي من العبوة الأصلية والمادة والتركيز والشركة والشكل والباركود. السعر مرجعي فقط، وليس سعر بيع حاليًا. لا اعتماد أو دمج أو حذف تلقائي.</p>
      {!scopeDenied && (!scopeReady || (scopeKey!==null && result.fetchStatus!=='idle')) && <p role="status" className="text-sm">جاري التحقق من نطاق المؤسسة ومراجعها…</p>}
      {(scopeDenied || (scopeReady&&result.isError) || wrongScope) && <p role="alert" className="text-destructive text-sm">تعذر التحقق من صلاحية قراءة الدليل أو تغيّر نطاق المؤسسة. <button type="button" className="underline" onClick={retry}>إعادة القراءة</button></p>}
      {response?.anomaly && <p role="alert" className="text-destructive text-sm">أوقفت مراجعة هذه الدفعة لعدم اتساق بياناتها المرجعية ({response.anomaly}). لا يمكن عرض الأصناف أو الأسعار حتى يتم التدقيق. <button type="button" className="underline" onClick={retry}>إعادة القراءة</button></p>}
      {summary && <div className="space-y-3 rounded-xl border bg-background p-3" aria-label="حالة مراجعة الدفعة">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold">أولويات المراجعة • الدفعة كاملة</h3>
          <span className="text-sm">{summary.summary.total.toLocaleString('ar')} مرجعًا مقروءًا فعليًا</span>
        </div>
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
      {data && !data.batch && <p>لا توجد دفعة مراجعة في مؤسستك.</p>}
      {data?.batch && summary && <>
        <div className="flex flex-wrap gap-3 text-sm"><strong>{data.batch.expected_rows.toLocaleString('ar')} مرجعًا متوقعًا</strong><span>{data.count.toLocaleString('ar')} نتيجة</span><span>جمع المصدر: {data.batch.source_retrieved_on}</span></div>
        <div className="grid gap-2">{data.rows.map(r=>{const missing=missingReferenceFields(r);return <article key={r.source_id} className="grid gap-2 rounded-xl border bg-background p-3 sm:grid-cols-[1fr_auto]">
          <div className="min-w-0"><h3 className="break-words font-bold">{r.name || 'اسم غير صالح'}</h3><p className="break-words text-sm text-muted-foreground">{[r.scientific_name,r.concentration,r.packaging].filter(Boolean).join(' • ') || 'تفاصيل غير متوفرة'}</p><p className="break-words text-xs">{[r.manufacturer,r.agent_name].filter(Boolean).join(' • ') || 'الشركة والوكيل غير متاحين'}</p><p className="mt-1 text-xs text-muted-foreground">{decisions[r.decision]} | مرجع {r.source_id}</p><p className="mt-1 text-xs text-muted-foreground">{missing.length?'حقول مصدر ناقصة: '+missing.map(key=>fieldLabels[key]).join('، '):'الحقول الخمسة متاحة؛ الهوية تحتاج تحققًا مستقلًا'}</p></div>
          <div className="flex flex-col items-start justify-center gap-1"><span className="font-semibold">{r.price_status!=='available_reference'||r.reference_price_yer==null||r.reference_price_yer<=0?'لا سعر مرجعي معتمد للعرض':new Intl.NumberFormat('ar-YE',{maximumFractionDigits:4}).format(r.reference_price_yer)+' ر.ي. مرجعي'}</span><span className="text-xs">{priceStates[r.price_status]}</span></div>
        </article>})}</div>
        {!data.rows.length&&<p role="status">لم توجد مراجع مطابقة.</p>}
        <div className="flex items-center justify-between"><button className="min-h-11 rounded-lg border px-3" disabled={query.page<=1||result.isFetching} onClick={()=>setQuery(q=>({...q,page:q.page-1}))}>السابق</button><span>صفحة {query.page}</span><button className="min-h-11 rounded-lg border px-3" disabled={query.page*50>=data.count||result.isFetching} onClick={()=>setQuery(q=>({...q,page:q.page+1}))}>التالي</button></div>
      </>}
  </div>
}
