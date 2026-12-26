import { createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { getPhoenixDiagnosticReport } from '@/lib/admin/phoenix.functions'
import { DiagnosticStatusPanel } from '@/components/admin/DiagnosticStatusPanel'
import { RouteLoadError } from '@/shared/components/RouteLoadError'
export const Route = createFileRoute('/_authenticated/admin/phoenix-report')({
  component: PhoenixReport,
  errorComponent: ({error,reset}) => <RouteLoadError title="تعذّر تحميل التقرير" error={error} reset={reset} />,
  notFoundComponent: () => <div className="p-6">الصفحة غير موجودة</div>,
})
function PhoenixReport() {
  const load=useServerFn(getPhoenixDiagnosticReport)
  return <DiagnosticStatusPanel title="Phoenix — حالة التحقق" load={()=>load()} />
}
