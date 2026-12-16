import { Link } from '@tanstack/react-router'
import { Activity, ShieldCheck } from 'lucide-react'

export default function MissionControl() {
  return (
    <main dir="rtl" className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <h1 className="flex items-center gap-2 text-2xl font-bold">
        <Activity className="h-6 w-6 text-primary" aria-hidden="true" /> مركز القيادة
      </h1>
      <div className="rounded-2xl border border-border bg-card p-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" /> التشغيل الداخلي
        </h2>
        <p className="mt-2 leading-7 text-muted-foreground">
          البيانات الحية وسجلات الوكلاء ليست معروضة في هذه الصفحة العامة. افتح اللوحة المخصصة بحساب مخوّل.
        </p>
        <div className="mt-3 flex flex-wrap gap-4">
          <Link to="/control-tower/ai-health" className="min-h-11 content-center font-semibold text-primary underline">صحة خدمات الذكاء الصناعي</Link>
          <Link to="/ai-runtime" className="min-h-11 content-center font-semibold text-primary underline">محرك الوكلاء الداخلي</Link>
        </div>
      </div>
    </main>
  )
}
