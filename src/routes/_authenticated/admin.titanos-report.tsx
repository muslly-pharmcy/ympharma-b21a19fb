import { createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { getTitanosDiagnosticReport } from '@/lib/admin/titanos.functions'
import { DiagnosticStatusPanel } from '@/components/admin/DiagnosticStatusPanel'
import { TITANOS_PHASES } from '@/lib/admin/diagnostic-status'
import { useAuth } from '@/context/AuthContext'
import { RouteLoadError } from '@/shared/components/RouteLoadError'
export const Route = createFileRoute('/_authenticated/admin/titanos-report')({
  component: TitanosReport,
  errorComponent: ({error,reset}) => <RouteLoadError title="تعذّر تحميل التقرير" error={error} reset={reset} />,
  notFoundComponent: () => <div className="p-6">الصفحة غير موجودة</div>,
})
function TitanosReport() {
  const load=useServerFn(getTitanosDiagnosticReport)
  const {user,session,isLoading}=useAuth()
  if(isLoading||!user)return <p>يلزم التحقق من الجلسة.</p>
  return <DiagnosticStatusPanel key={user.id+':'+session?.expires_at} phases={TITANOS_PHASES} title="Titanos — حالة التحقق" load={()=>load()} />
}
