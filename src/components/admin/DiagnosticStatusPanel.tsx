import { useState } from 'react'
import type { DiagnosticReport } from '@/lib/admin/diagnostic-status'

export function DiagnosticStatusPanel({title,load}: {title:string;load:()=>Promise<DiagnosticReport>}) {
  const [report,setReport]=useState<DiagnosticReport|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState(false)
  async function refresh(){
    if(busy)return
    setBusy(true);setError(false);setReport(null)
    try{
      const result=await load()
      if(result.scope!=='administrator_authorization_only')throw new Error('invalid scope')
      setReport(result)
    }catch{setError(true)}
    finally{setBusy(false)}
  }
  return <section dir="rtl" className="mx-auto max-w-6xl space-y-5 p-6">
    <h1 className="text-2xl font-bold">{title}</h1>
    <p className="text-sm text-muted-foreground">يعرض هذا التقرير حالة التحقق فقط. الاختبارات التشغيلية متوقفة حتى تتوفر بيئة معزولة وإثبات عزل المنشآت؛ لا يُنشئ طلبات أو ملفات أو عضويات ولا يُشغّل مزوّدي الذكاء الاصطناعي.</p>
    <button type="button" onClick={()=>void refresh()} disabled={busy} className="rounded-lg bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">
      {busy?'جارٍ التحقق…':'تحقق من الصلاحية وحالة الفحوص'}
    </button>
    <div role="status" aria-live="polite">
      {error?'تعذّر التحقق من الصلاحية.':busy?'جارٍ التحقق…':report?'لا توجد درجة جاهزية للإنتاج؛ الفحوص غير المنفذة تبقى غير مختبرة.':'لم يبدأ التحقق.'}
    </div>
    {report&&<ul className="space-y-3">{report.phases.map(p=><li key={p.id} className="rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{p.title}</h2>
        <span className={p.status==='verified'?'text-emerald-700 dark:text-emerald-300':'text-amber-700 dark:text-amber-300'}>{p.status==='verified'?'تم التحقق من الصلاحية':'غير مختبر'}</span>
      </div><p className="mt-2 text-sm text-muted-foreground">{p.message}</p>
    </li>)}</ul>}
  </section>
}
