import type { Json } from '@/integrations/supabase/types'
import { supabaseAdmin } from '@/integrations/supabase/client.server'
import { GUEST_INQUIRY_CONTACT } from '@/lib/guest-inquiry'
import { getPublicSupabase } from '@/lib/supabase-public.server'
import {
  ASSET_CHECKS,
  PROTECTED_PAGE_CHECKS,
  PUBLIC_PAGE_CHECKS,
  judgeAsset,
  judgeContactNumber,
  judgeProtectedPage,
  judgePublicPage,
  judgeStorePage,
  summarizeChecks,
  type CheckResult,
  type FetchedPage,
  type SiteHealthSummary,
} from './report'

/** The live customer site is what gets checked, wherever the check runs. */
export const SITE_HEALTH_TARGET = 'https://muslly.com'

export interface SiteHealthRun extends SiteHealthSummary {
  id: string | null
  createdAt: string
  durationMs: number
  trigger: 'schedule' | 'manual'
  checks: CheckResult[]
}

async function fetchPage(path: string): Promise<FetchedPage> {
  const started = Date.now()
  try {
    const res = await fetch(SITE_HEALTH_TARGET + path, {
      redirect: 'manual',
      headers: { 'user-agent': 'MusllySiteHealth/1.0', 'cache-control': 'no-cache' },
      signal: AbortSignal.timeout(15_000),
    })
    const body = await res.text()
    return { status: res.status, body, ms: Date.now() - started }
  } catch (e) {
    const timedOut = e instanceof Error && e.name === 'TimeoutError'
    return { status: 0, body: '', ms: Date.now() - started, error: timedOut ? 'انتهت المهلة' : 'لا استجابة' }
  }
}

async function catalogChecks(): Promise<CheckResult[]> {
  const group = 'data' as const
  try {
    const db = getPublicSupabase()
    const [all, unsorted] = await Promise.all([
      db.from('catalog_products').select('id', { count: 'exact', head: true })
        .eq('is_public', true).eq('status', 'approved'),
      db.from('catalog_products').select('id', { count: 'exact', head: true })
        .eq('is_public', true).eq('status', 'approved').is('category_id', null),
    ])
    if (all.error || all.count == null) throw new Error('Catalog count unavailable')
    const total = all.count
    const results: CheckResult[] = [
      {
        id: 'data:catalog',
        group,
        label: 'قراءة أصناف المتجر',
        status: total > 0 ? 'pass' : 'fail',
        detail: total > 0 ? `${total} صنفاً ظاهراً للزوار` : 'لا توجد أصناف ظاهرة للزوار',
      },
    ]
    if (unsorted.error || unsorted.count == null) {
      results.push({
        id: 'data:unsorted-products',
        group,
        label: 'أصناف بلا قسم',
        status: 'warn',
        detail: 'تعذّر تحديد العدد في هذا الفحص.',
      })
    } else if (total > 0) {
      const n = unsorted.count
      results.push({
        id: 'data:unsorted-products',
        group,
        label: 'أصناف بلا قسم',
        status: n > 0 ? 'warn' : 'pass',
        detail: n > 0 ? `${n} من ${total} صنفاً منشوراً بحاجة إلى مراجعة القسم` : 'كل الأصناف المنشورة مفروزة',
      })
    }
    return results
  } catch {
    return [{ id: 'data:catalog', group, label: 'قراءة أصناف المتجر', status: 'fail', detail: 'تعذّر الاتصال بقاعدة الأصناف' }]
  }
}

export async function runSiteHealth(trigger: 'schedule' | 'manual'): Promise<SiteHealthRun> {
  const started = Date.now()
  const [pages, shop, protectedPages, assets, catalog] = await Promise.all([
    Promise.all(PUBLIC_PAGE_CHECKS.map(async (c) => judgePublicPage(c.path, c.label, await fetchPage(c.path)))),
    fetchPage('/shop').then(judgeStorePage),
    Promise.all(PROTECTED_PAGE_CHECKS.map(async (c) => judgeProtectedPage(c, await fetchPage(c.path)))),
    Promise.all(ASSET_CHECKS.map(async (c) => judgeAsset(c, await fetchPage(c.path)))),
    catalogChecks(),
  ])
  const checks = [...pages, ...shop, ...protectedPages, ...assets, ...catalog, judgeContactNumber(GUEST_INQUIRY_CONTACT.number)]
  const summary = summarizeChecks(checks)
  const durationMs = Date.now() - started
  const createdAt = new Date().toISOString()

  // One log row per run; a storage failure must not hide the result from the caller.
  let id: string | null = null
  const saved = await supabaseAdmin
    .from('health_checks')
    .insert({
      status: summary.status,
      duration: durationMs,
      passed: summary.passed,
      failed: summary.failed,
      warnings: summary.warnings,
      total: summary.total,
      details: { kind: 'site-health', trigger, target: SITE_HEALTH_TARGET, checks } as unknown as NonNullable<Json>,
      created_at: createdAt,
    })
    .select('id')
    .single()
  if (saved.error) console.error('[site-health] could not save run', saved.error.message)
  else id = saved.data.id

  return { ...summary, id, createdAt, durationMs, trigger, checks }
}

export async function listSiteHealthRuns(limit: number): Promise<SiteHealthRun[]> {
  const { data, error } = await supabaseAdmin
    .from('health_checks')
    .select('id, status, duration, passed, failed, warnings, total, details, created_at')
    .eq('details->>kind', 'site-health')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw new Error('تعذّر قراءة سجل الفحوص')
  return (data ?? []).map((row) => {
    const details = (row.details ?? {}) as { trigger?: string; checks?: CheckResult[] }
    return {
      id: row.id,
      status: row.status === 'healthy' || row.status === 'degraded' ? row.status : 'failing',
      passed: row.passed,
      failed: row.failed,
      warnings: row.warnings,
      total: row.total,
      createdAt: row.created_at,
      durationMs: row.duration ?? 0,
      trigger: details.trigger === 'manual' ? 'manual' : 'schedule',
      checks: Array.isArray(details.checks) ? details.checks : [],
    }
  })
}
