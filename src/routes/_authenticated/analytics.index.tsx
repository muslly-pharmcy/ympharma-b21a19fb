import { createFileRoute } from '@tanstack/react-router'
import { useEphemeralSnapshot } from '@/hooks/useEphemeralSnapshot'
import { useAuth } from '@/context/AuthContext'
import { getScopedAnalyticsSnapshot } from '@/lib/analytics.functions'
import { SnapshotView } from '@/components/admin/ScopedAnalyticsView'
export const Route=createFileRoute('/_authenticated/analytics/')({
  head:()=>({meta:[{title:'التحليلات التنفيذية — MUSLLY'},{name:'robots',content:'noindex'}]}),
  component:AnalyticsPage,
})
function AnalyticsPage(){
  const {user,session,isLoading}=useAuth()
  return <main dir="rtl" className="min-h-dvh bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-slate-100">
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 pb-24">
      <h1 className="text-2xl font-bold">التحليلات التنفيذية</h1>
      {isLoading?<p>جارٍ التحقق من الجلسة…</p>:user?<Panel key={user.id+':'+session?.expires_at}/>:<p>يلزم التحقق من الجلسة.</p>}
    </div>
  </main>
}
function Panel(){
  const {data,loading,error,refresh}=useEphemeralSnapshot(getScopedAnalyticsSnapshot)
  return <>
    <button type="button" onClick={()=>void refresh()} disabled={loading} className="rounded-lg bg-emerald-700 px-4 py-2 disabled:opacity-50">{loading?'جارٍ التحميل…':'تحديث المؤشرات'}</button>
    <p role="status" className="text-sm text-slate-400">{error?'تعذّر التحقق من نطاق التحليلات.':data?`لقطة مؤقتة (30 ثانية كحد أقصى) · ${data.scope==='branch'?'الفرع المصرح به':'المنشأة المصرح بها'} · ${new Date(data.asOf).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})}`:'لم تُحمّل مؤشرات بعد.'}</p>
    {data&&<SnapshotView data={data}/>}
  </>
}
