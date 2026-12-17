import { createServerFn } from '@tanstack/react-start'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'
import { checkAppRole } from '../app-role-check.server'
import type { SiteHealthRun } from './run.server'

/** Site check history for the Control Tower — platform admins only. */
export const getSiteHealthRuns = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SiteHealthRun[]> => {
    if (!(await checkAppRole(context.supabase, context.userId, 'admin'))) throw new Error('صلاحيات المشرف مطلوبة')
    const { listSiteHealthRuns } = await import('./run.server')
    return listSiteHealthRuns(14)
  })

export const runSiteHealthNow = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SiteHealthRun> => {
    if (!(await checkAppRole(context.supabase, context.userId, 'admin'))) throw new Error('صلاحيات المشرف مطلوبة')
    const { runSiteHealth } = await import('./run.server')
    return runSiteHealth('manual')
  })
