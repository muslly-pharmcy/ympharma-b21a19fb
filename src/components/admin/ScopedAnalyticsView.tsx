import { lazy, Suspense } from 'react'
import { ClientOnly } from '@/shared/components/ClientOnly'
import type { AnalyticsSnapshot, Count, SeriesPoint } from '@/lib/analytics-contract'
import { Activity, Users, Pill, Package, Sparkles, Megaphone, AlertTriangle } from 'lucide-react'
const AreaTrendChart=lazy(()=>import('@/components/charts/AreaTrendChart'))
const format=(v:Count)=>v===null?'غير متاح':v.toLocaleString('ar-EG')
export function SnapshotView({data}:{data:AnalyticsSnapshot}){
 const k=data.kpis,i=data.inventory,a=data.ai
 const cards=[{label:'سجلات صرف منشأة اليوم (حالياً مصروفة/مكتملة)',value:k.dispenses_today,icon:Pill},
 {label:'سجلات الصرف المنشأة خلال 7 أيام',value:k.dispenses_7d,icon:Activity},
 {label:'سجلات عملاء جديدة خلال 7 أيام',value:k.new_customers_7d,icon:Users},
 {label:'حملات جارية أو مجدولة',value:k.campaigns_active,icon:Megaphone},
 {label:'سجلات استدعاء AI آخر 24 ساعة',value:a.runs_24h,icon:Sparkles},
 {label:'دفعات برصيد أكبر من صفر وحتى 10',value:i.low_stock,icon:Package},
 {label:'دفعات ذات رصيد تنتهي خلال 30 يوم',value:i.expiring_30d,icon:AlertTriangle},
 {label:'دفعات برصيد صفر',value:i.out_of_stock,icon:Package}]
 return <div className="space-y-6">
   <p className="text-sm text-slate-400">الفترة بتوقيت اليمن؛ سجلات الصرف والمخزون تُحسب للفروع النشطة الموثّقة. الأعداد مؤشرات سجلات لا إيرادات أو رصيد متاح للبيع. غير متاح تعني أن المصدر أو الصلاحية لم يُتحققا.</p>
   <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{cards.map(c=><div key={c.label} className="rounded-3xl border border-white/10 bg-white/5 p-4"><c.icon className="h-4 w-4 text-slate-400"/><p className="text-xs text-slate-400">{c.label}</p><p className="mt-2 text-xl font-bold">{format(c.value)}</p></div>)}</div>
   <div className="grid gap-4 lg:grid-cols-2"><Series title="سجلات الصرف — 14 يومًا" rows={data.dispSeries} color="#10b981"/><Series title="سجلات العملاء — 30 يومًا" rows={data.custSeries} color="#38bdf8"/></div>
   <section className="rounded-3xl border border-white/10 bg-white/5 p-4 space-y-2">
     <h2 className="font-semibold">الحملات (آخر 10)</h2>
     {data.campaigns===null?<p>غير متاح لهذا النطاق</p>:data.campaigns.length===0?<p>لا توجد سجلات حملات في النطاق</p>:data.campaigns.map(c=><div key={c.id} className="grid gap-2 sm:grid-cols-3"><span>{c.name}</span><span>{c.status}</span><span>تم الإرسال: {format(c.sent_count)}</span></div>)}
   </section>
   <p className="text-sm text-slate-400">إجماليات النقاط والتوكن ومتوسط الاستجابة غير متاحة حتى اعتماد التجميع الكامل. تصدير البيانات متوقف حتى التحقق من صلاحية التصدير ونطاقه.</p>
 </div>
}
function Series({title,rows,color}:{title:string;rows:SeriesPoint[]|null;color:string}){
 const fallback=<div className="h-56 animate-pulse rounded-xl bg-white/5"/>
 return <section className="rounded-3xl border border-white/10 bg-white/5 p-4"><h2 className="font-semibold">{title}</h2>{rows===null?<p>غير متاح</p>:<>
  <ClientOnly fallback={fallback}><Suspense fallback={fallback}><AreaTrendChart data={rows} color={color}/></Suspense></ClientOnly>
  <details><summary className="mt-2 cursor-pointer text-sm">البيانات اليومية</summary><ul className="mt-3 max-h-56 space-y-1 overflow-auto">{rows.map(r=><li key={r.date} className="flex justify-between text-sm"><time>{r.date}</time><span>{r.value.toLocaleString('ar-EG')}</span></li>)}</ul></details>
 </>}</section>
}
