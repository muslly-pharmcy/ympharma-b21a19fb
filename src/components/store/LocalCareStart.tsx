import { Link } from '@tanstack/react-router'
import { FileText, Truck } from 'lucide-react'

export function LocalCareStart() {
  return (
    <section aria-label="الوصفة والتوصيل في عدن" className="grid gap-3 rounded-2xl border border-border bg-card p-4 text-card-foreground sm:grid-cols-2">
      <div className="space-y-2">
        <h2 className="flex items-center gap-2 text-sm font-bold"><FileText aria-hidden="true" className="h-4 w-4" /> معك وصفة؟</h2>
        <p className="text-sm text-muted-foreground">اسأل الصيدلي عن طريقة تسليمها. لا ترسل صورة الوصفة أو البيانات الصحية في رسالة عامة.</p>
        <Link to="/contact" className="inline-flex min-h-11 items-center font-semibold text-primary underline">استفسر عن تسليم الوصفة</Link>
      </div>
      <div className="space-y-2">
        <h2 className="flex items-center gap-2 text-sm font-bold"><Truck aria-hidden="true" className="h-4 w-4" /> التوصيل في عدن</h2>
        <p className="text-sm text-muted-foreground">يؤكّد الفريق التغطية والتوفّر والرسوم والوقت قبل قبول الطلب.</p>
        <Link to="/delivery/aden" className="inline-flex min-h-11 items-center font-semibold text-primary underline">اعرف طريقة التوصيل</Link>
      </div>
    </section>
  )
}
