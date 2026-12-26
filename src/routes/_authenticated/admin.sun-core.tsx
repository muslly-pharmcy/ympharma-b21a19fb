import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { LegacyReportNotice } from '@/components/admin/LegacyReportNotice'
import {
  getCrmSyncLog,
  getPlanetaryStatus,
  getSheetsSettings,
  previewDailyReport,
} from '@/lib/sun-core.functions'

export const Route = createFileRoute('/_authenticated/admin/sun-core')({
  head: () => ({
    meta: [
      { title: 'نواة الشمس — مركز التشغيل الذاتي | صيدلية المصلي' },
      { name: 'description', content: 'لوحة تشغيل نواة الشمس: حالة الوحدات، مزامنة Google Sheets، والتقرير التنفيذي اليومي.' },
      { property: 'og:title', content: 'نواة الشمس — مركز التشغيل الذاتي' },
      { property: 'og:description', content: 'مراقبة الوحدات، المزامنة، والتقارير التنفيذية اليومية.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: SunCoreAdmin,
  errorComponent: () => (
    <div dir="rtl" className="p-8 text-center text-destructive">تعذّر فتح لوحة التشغيل. تحقق من الصلاحيات وأعد المحاولة.</div>
  ),
})

function SunCoreAdmin() {
  const statusFn = useServerFn(getPlanetaryStatus)
  const logFn = useServerFn(getCrmSyncLog)
  const previewFn = useServerFn(previewDailyReport)
  const settingsFn = useServerFn(getSheetsSettings)

  const status = useQuery({ queryKey: ['sun-core', 'status'], queryFn: () => statusFn({}) })
  const log = useQuery({ queryKey: ['sun-core', 'sync-log'], queryFn: () => logFn({}) })
  const preview = useQuery({ queryKey: ['sun-core', 'report'], queryFn: () => previewFn({}) })
  const settings = useQuery({ queryKey: ['sun-core', 'settings'], queryFn: () => settingsFn({}) })

  return (
    <div dir="rtl" className="mx-auto w-full max-w-6xl space-y-8 p-4 md:p-8">
      <header className="glass-panel rounded-3xl p-6">
        <h1 className="text-2xl font-bold text-foreground">نواة الشمس — مركز التشغيل الذاتي</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          حالة التحقق من الوحدات، مزامنة العملاء، والتقارير التنفيذية.
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">حالة الوحدات (24 ساعة)</h2>
        <LegacyReportNotice
          loading={status.isLoading}
          held={status.data?.disposition === 'held_unverified_scope' && !status.isError}
          kind="health"
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">التقرير التنفيذي</h2>
        <LegacyReportNotice
          loading={preview.isLoading}
          held={preview.data?.disposition === 'held_unverified_scope' && !preview.isError}
          kind="report"
        />
      </section>

      <section className="glass-card space-y-3 rounded-2xl border border-border p-5">
        <h2 className="text-lg font-semibold">حالة مزامنة Google Sheets</h2>
        {settings.isLoading || log.isLoading ? (
          <p role="status">جارٍ التحقق من الحالة…</p>
        ) : settings.isError || log.isError ? (
          <p role="alert">تعذّر التحقق من صلاحيات المزامنة الآن.</p>
        ) : settings.data?.disposition === 'held_unverified_scope' && log.data?.disposition === 'held_unverified_scope' ? (
          <p role="status" className="rounded-xl border border-amber-500/40 p-3 text-sm">
            المزامنة وإعداداتها والسجل التاريخي معلّقة حتى تحقق نطاق المنشأة ووجهة الاستلام والموافقة.
            تبقى الطلبات الأصلية محفوظة داخل النظام. هذا لا يعني أن السجل فارغ أو أن المزامنة نجحت.
          </p>
        ) : (
          <p role="alert">لم تتأكد حالة المزامنة.</p>
        )}
      </section>
    </div>
  )
}


