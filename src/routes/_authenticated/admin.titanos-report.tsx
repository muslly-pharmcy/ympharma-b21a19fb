import { createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { getTitanosDiagnosticReport } from '@/lib/admin/titanos.functions'
import { DiagnosticStatusPanel } from '@/components/admin/DiagnosticStatusPanel'
import { RouteLoadError } from '@/shared/components/RouteLoadError'
export const Route = createFileRoute('/_authenticated/admin/titanos-report')({
  component: TitanosReport,
  errorComponent: ({error,reset}) => <RouteLoadError title="تعذّر تحميل التقرير" error={error} reset={reset} />,
  notFoundComponent: () => <div className="p-6">الصفحة غير موجودة</div>,
})
function TitanosReport() {
  const load=useServerFn(getTitanosDiagnosticReport)
  return <DiagnosticStatusPanel title="Titanos — حالة التحقق" load={()=>load()} />
}
