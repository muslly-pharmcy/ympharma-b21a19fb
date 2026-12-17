import { createFileRoute } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { listUncategorizedCatalogReview } from '@/lib/catalog-classification-review.functions'
import { useServerFn } from '@tanstack/react-start'
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw, XCircle } from 'lucide-react'
import { ControlTowerShell, GlassCard } from '@/components/admin/ControlTowerShell'
import {
  CHECK_GROUP_LABELS_AR,
  nextScheduledRun,
  type CheckGroup,
  type CheckResult,
} from '@/lib/site-health/report'
import { getSiteHealthRuns, runSiteHealthNow } from '@/lib/site-health/site-health.functions'

export const Route = createFileRoute('/_authenticated/control-tower/site-health')({
  head: () => ({
    meta: [
      { title: 'فحص الموقع الدوري — الإدارة المركزية' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: SiteHealthPage,
})

const STATUS_AR = { healthy: 'سليم', degraded: 'يحتاج انتباهاً', failing: 'فيه أعطال' } as const
const STATUS_STYLE = {
  healthy: 'text-emerald-300',
  degraded: 'text-amber-300',
  failing: 'text-red-300',
} as const
const QUERY_KEY = ['site-health-runs'] as const

function when(iso: string | Date) {
  return new Date(iso).toLocaleString('ar-YE', { dateStyle: 'medium', timeStyle: 'short' })
}

function CheckRow({ check }: { check: CheckResult }) {
  const Icon = check.status === 'fail' ? XCircle : check.status === 'warn' ? AlertTriangle : CheckCircle2
  const tone =
    check.status === 'fail' ? 'text-red-300' : check.status === 'warn' ? 'text-amber-300' : 'text-emerald-300'
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2 text-sm">
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${tone}`} aria-hidden />
      <div className="min-w-0">
        <p className="font-medium text-slate-100">{check.label}</p>
        <p className="text-slate-400">{check.detail}</p>
      </div>
    </li>
  )
}

function SiteHealthPage() {
  const queryClient = useQueryClient()
  const load = useServerFn(getSiteHealthRuns)
  const runNow = useServerFn(runSiteHealthNow)
  const runs = useQuery({ queryKey: QUERY_KEY, queryFn: () => load() })
  const run = useMutation({
    mutationFn: () => runNow(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUERY_KEY }),
  })

  const [showCatalogReview, setShowCatalogReview] = useState(false)
  const latest = runs.data?.[0]
  const problems = latest?.checks.filter((c) => c.status !== 'pass') ?? []
  const groups = Object.keys(CHECK_GROUP_LABELS_AR) as CheckGroup[]

  return (
    <ControlTowerShell
      title="فحص الموقع الدوري"
      subtitle="فحص شامل لموقع الزوار كل 12 ساعة: الصفحات، المتجر وزر الاستفسار، حماية صفحات الإدارة، ملفات التطبيق والاتصال بالأصناف. الفحص يكشف الأعطال ويسجّلها؛ إصلاح الكود يتم عند طلبك من المساعد."
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <GlassCard>
          <p className="text-xs text-slate-400">آخر فحص</p>
          <p className={`mt-1 text-2xl font-bold ${latest ? STATUS_STYLE[latest.status] : 'text-slate-300'}`}>
            {runs.isLoading ? '—' : latest ? STATUS_AR[latest.status] : 'لم يُجرَ بعد'}
          </p>
          {latest && <p className="mt-1 text-xs text-slate-400">{when(latest.createdAt)}</p>}
        </GlassCard>
        <GlassCard>
          <p className="text-xs text-slate-400">النتيجة</p>
          <p className="mt-1 text-2xl font-bold text-white">
            {latest ? `${latest.passed} / ${latest.total}` : '—'}
          </p>
          {latest && (
            <p className="mt-1 text-xs text-slate-400">
              {latest.failed} عطل · {latest.warnings} تنبيه
            </p>
          )}
        </GlassCard>
        <GlassCard>
          <p className="text-xs text-slate-400">الفحص القادم</p>
          <p className="mt-1 text-lg font-bold text-cyan-300">{when(nextScheduledRun(new Date()))}</p>
          <p className="mt-1 text-xs text-slate-400">يتكرر كل 12 ساعة</p>
        </GlassCard>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => run.mutate()}
          disabled={run.isPending}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300 disabled:opacity-60"
        >
          {run.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          افحص الآن
        </button>
        {run.isError && <p role="alert" className="text-sm text-red-300">تعذّر تشغيل الفحص الآن.</p>}
        {runs.isError && <p role="alert" className="text-sm text-red-300">تعذّر قراءة سجل الفحوص.</p>}
      </div>

      {latest && (
        <GlassCard className="mt-6">
          <h2 className="text-base font-semibold text-white">
            {problems.length > 0 ? 'ما يحتاج إصلاحاً' : 'لا توجد أعطال في آخر فحص'}
          </h2>
          {problems.length > 0 && (
            <>
              <ul className="mt-3 grid gap-2">
                {problems.map((c) => (
                  <CheckRow key={c.id} check={c} />
                ))}
              </ul>
              {problems.some((check) => check.id === 'data:unsorted-products') && (
                <button type="button" className="mt-3 min-h-11 rounded-lg border border-cyan-300/40 px-3 text-cyan-100"
                  aria-expanded={showCatalogReview} aria-controls="catalog-classification-review"
                  onClick={() => setShowCatalogReview((v) => !v)}>
                  {showCatalogReview ? 'إخفاء قائمة مراجعة الأصناف' : 'راجع دفعة من الأصناف بلا قسم'}
                </button>
              )}
            </>
          )}
        </GlassCard>
      )}

      {showCatalogReview && <CatalogClassificationReview />}

      {latest &&
        groups.map((group) => {
          const items = latest.checks.filter((c) => c.group === group)
          if (items.length === 0) return null
          return (
            <GlassCard key={group} className="mt-4">
              <h2 className="text-sm font-semibold text-slate-200">
                {CHECK_GROUP_LABELS_AR[group]}{' '}
                <span className="font-normal text-slate-400">
                  ({items.filter((c) => c.status === 'pass').length}/{items.length})
                </span>
              </h2>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {items.map((c) => (
                  <CheckRow key={c.id} check={c} />
                ))}
              </ul>
            </GlassCard>
          )
        })}

      {runs.data && runs.data.length > 1 && (
        <GlassCard className="mt-4">
          <h2 className="text-sm font-semibold text-slate-200">الفحوص السابقة</h2>
          <ul className="mt-3 grid gap-2">
            {runs.data.slice(1).map((r) => (
              <li
                key={r.id ?? r.createdAt}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2 text-sm"
              >
                <span className="min-w-0 truncate text-slate-300">
                  {when(r.createdAt)} · {r.trigger === 'manual' ? 'يدوي' : 'دوري'}
                </span>
                <span className={STATUS_STYLE[r.status]}>
                  {STATUS_AR[r.status]} ({r.passed}/{r.total})
                </span>
              </li>
            ))}
          </ul>
        </GlassCard>
      )}
    </ControlTowerShell>
  )
}


function CatalogClassificationReview() {
  const [after, setAfter] = useState<string | null>(null)
  const load = useServerFn(listUncategorizedCatalogReview)
  const query = useQuery({
    queryKey: ['site-health', 'catalog-classification-review', after],
    queryFn: () => load({ data: { after } }),
    retry: false,
    staleTime: 0,
    gcTime: 0,
  })
  const page = query.data
  return (
    <section id="catalog-classification-review" className="mt-6" aria-label="مراجعة الأصناف بلا قسم">
      <GlassCard>
        <h2 className="font-semibold">مراجعة أقسام الكتالوج</h2>
        <p className="mt-1 text-sm text-slate-300">٥٠ صنفًا في كل دفعة. المقترح للفرز فقط ولا يغيّر قسم الصنف أو اشتراط الوصفة.</p>
        {query.isPending && <p className="mt-3 text-sm" role="status">جارٍ تحميل الدفعة…</p>}
        {query.isError && <p className="mt-3 text-sm text-amber-300" role="alert">تعذّرت قراءة الدفعة. تحقّق من صلاحية الكتالوج والمنشأة الحالية.</p>}
        {query.isSuccess && !page?.items.length && <p className="mt-3 text-sm">لا توجد أصناف في هذه الدفعة ضمن منشأتك.</p>}
        <ul className="mt-3 grid gap-2">
          {page?.items.map(({ id, name, requiresPrescription, proposal }) => (
            <li key={id} className="rounded-lg border border-white/10 p-3 text-sm">
              <p>{name}</p>
              <p className="text-slate-300">{proposal.category ? 'مقترح: العناية الشخصية' : 'يحتاج تحققًا من العبوة'}</p>
              {requiresPrescription && <p className="text-amber-200">اشتراط الوصفة الحالي محفوظ</p>}
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          {after && <button type="button" className="min-h-11 rounded border border-white/20 px-3" onClick={() => setAfter(null)}>الدفعة الأولى</button>}
          {page?.next && <button type="button" className="min-h-11 rounded border border-white/20 px-3" onClick={() => setAfter(page.next)}>الدفعة التالية</button>}
        </div>
      </GlassCard>
    </section>
  )
}
