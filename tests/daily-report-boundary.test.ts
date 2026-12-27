import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildDailyReport, dispatchDailyReport } from '@/lib/reports/daily-dispatcher.server'
import { Route } from '@/routes/api/public/hooks/daily-report'

const { from, rpc, planetaryStatus } = vi.hoisted(() => ({
  from: vi.fn(), rpc: vi.fn(), planetaryStatus: vi.fn(),
}))
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from, rpc } }))
vi.mock('@/lib/ai/runtime/telemetry.server', () => ({ planetaryStatus }))
vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (options: unknown) => options,
}))
const handler = (Route as unknown as {server: {handlers: {POST: (args: {request: Request}) => Promise<Response>}}}).server.handlers.POST
const req = (secret?: string) => new Request('https://synthetic.example/api/public/hooks/daily-report', {
  method: 'POST', headers: secret === undefined ? {} : { 'x-cron-secret': secret },
})
const held = { disposition: 'held_unverified_scope', report: null, emailQueued: false, whatsappUrl: null, archiveSaved: false }

beforeEach(() => {
  vi.stubEnv('CRON_SECRET', 'synthetic-cron-secret')
  vi.stubEnv('EXEC_REPORT_EMAIL', 'synthetic@example.invalid')
  vi.stubEnv('EXEC_REPORT_WHATSAPP', '967700000001')
  const chain = {
    select: () => chain, gte: () => chain, eq: () => chain, in: () => chain, limit: () => chain,
    then: (resolve: (value: unknown) => unknown) => Promise.resolve(resolve({ data: [], count: 0, error: { message: 'synthetic private failure' } })),
    insert: async () => ({ error: { message: 'synthetic private failure' } }),
  }
  from.mockReset().mockReturnValue(chain)
  rpc.mockReset().mockResolvedValue({ data: null, error: null })
  planetaryStatus.mockReset().mockResolvedValue([])
})
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks() })

describe('legacy executive report boundary', () => {
  it('does not present failed global reads as a zero-valued real report', async () => {
    expect(await buildDailyReport()).toEqual(held)
    expect(from).not.toHaveBeenCalled()
    expect(planetaryStatus).not.toHaveBeenCalled()
  })
  it('does not create global reports, archive unscoped rows, email or create links', async () => {
    expect(await dispatchDailyReport()).toEqual(held)
    expect(from).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })
  it('does not assume email enqueue success when there is no receipt', async () => {
    rpc.mockResolvedValue({ data: null, error: null })
    expect(await dispatchDailyReport()).toEqual(held)
    expect(rpc).not.toHaveBeenCalled()
  })
  it('does not falsely acknowledge an authorized cron while scope is missing', async () => {
    const r = await handler({ request: req('synthetic-cron-secret') })
    expect(r.status).toBe(503)
    expect(await r.json()).toEqual({ ok: false, disposition: 'held_unverified_scope', emailQueued: false, archiveSaved: false })
    expect(from).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })
  it.each([undefined, 'different', 'synthetic-cron-secretx'])('rejects missing or invalid secret %s', async secret => {
    const r = await handler({request:req(secret)})
    expect(r.status).toBe(401)
    expect(from).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })
  it('fails closed if no cron secret is configured', async () => {
    vi.stubEnv('CRON_SECRET', '')
    const r = await handler({request:req('synthetic-cron-secret')})
    expect(r.status).toBe(500)
    expect(from).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })
})

import { getLegacyPlanetaryStatusForActor, previewDailyReportForActor, sendDailyReportForActor } from '@/lib/reports/daily-dispatcher.server'
import type { LegacyCrmActor } from '@/lib/integrations/google-sheets/legacy-admin.server'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { LegacyReportNotice } from '@/components/admin/LegacyReportNotice'
import * as dispatcher from '@/lib/reports/daily-dispatcher.server'

function actor(...results: { data: unknown; error: unknown }[]) {
  const actorRpc = vi.fn()
  for (const r of results) actorRpc.mockResolvedValueOnce(r)
  const actorFrom = vi.fn(() => { throw new Error('legacy table must not be read') })
  return { context: { userId: 'synthetic-user', supabase: { rpc: actorRpc, from: actorFrom } } as unknown as LegacyCrmActor, actorRpc, actorFrom }
}
const allowed = { data: true, error: null }, denied = { data: false, error: null }

describe('preview/send/status preserve explicit role checks', () => {
  it.each([previewDailyReportForActor,sendDailyReportForActor])('authorized admin receives held no-data result [case %#]', async fn => {
    const a=actor(allowed)
    expect(await fn(a.context)).toEqual(held)
    expect(a.actorRpc).toHaveBeenCalledOnce()
    expect(a.actorFrom).not.toHaveBeenCalled()
    expect(from).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })
  it('owner receives held rather than fabricated healthy status',async()=>{
    const a=actor(denied,allowed)
    expect(await getLegacyPlanetaryStatusForActor(a.context)).toEqual({disposition:'held_unverified_scope',modules:null})
    expect(a.actorRpc).toHaveBeenCalledTimes(2)
    expect(planetaryStatus).not.toHaveBeenCalled()
    expect(from).not.toHaveBeenCalled()
  })
  it.each([previewDailyReportForActor,sendDailyReportForActor,getLegacyPlanetaryStatusForActor])('ordinary actor rejected [case %#]',async fn=>{
    const a=actor(denied,denied)
    await expect(fn(a.context)).rejects.toThrow('صلاحيات المدير')
    expect(a.actorFrom).not.toHaveBeenCalled()
    expect(from).not.toHaveBeenCalled()
  })
  it.each([{data:true,error:{code:'XX000'}},{data:'true',error:null}])('fails closed on malformed role decision [case %#]',async receipt=>{
    const a=actor(receipt)
    await expect(sendDailyReportForActor(a.context)).rejects.toThrow('التحقق')
    expect(a.actorRpc).toHaveBeenCalledOnce()
    expect(from).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })
  it('empty identity never asks for role or report data',async()=>{
    const a=actor(allowed)
    await expect(previewDailyReportForActor({...a.context,userId:''})).rejects.toThrow('صلاحيات المدير')
    expect(a.actorRpc).not.toHaveBeenCalled()
    expect(from).not.toHaveBeenCalled()
  })
  it('cron contains no raw error or recipient even on unexpected failure',async()=>{
    const spy=vi.spyOn(dispatcher,'dispatchDailyReport').mockRejectedValueOnce(new Error('synthetic-private-secret'))
    try {
      const r=await handler({request:req('synthetic-cron-secret')})
      expect(r.status).toBe(503)
      expect(r.headers.get('cache-control')).toBe('no-store')
      expect(await r.json()).toEqual({ok:false,disposition:'unavailable'})
    } finally {spy.mockRestore()}
  })
})
describe('held UI renders honest states without numbers or sending controls',()=>{
  it.each(['health','report'] as const)('renders truthful held state: %s',kind=>{
    const html=renderToStaticMarkup(createElement(LegacyReportNotice,{kind,loading:false,held:true}))
    expect(html).toContain('role="status"')
    expect(html).toContain('نطاق المنشأة')
    expect(html).not.toContain('href=')
    expect(html).not.toContain('<button')
    expect(html).not.toContain('>0<')
    if(kind==='report') expect(html).toContain('لم يُنشأ تقرير')
  })
  it('failed/unknown response cannot be rendered as success or indefinite loading',()=>{
    const html=renderToStaticMarkup(createElement(LegacyReportNotice,{kind:'report',loading:false,held:false}))
    expect(html).toContain('role="alert"')
    expect(html).toContain('لا تتوفر نتائج معتمدة')
    expect(html).not.toContain('جارٍ')
  })
  it('initial loading is distinguishable from held',()=>{
    const html=renderToStaticMarkup(createElement(LegacyReportNotice,{kind:'report',loading:true,held:false}))
    expect(html).toContain('جارٍ التحقق')
    expect(html).not.toContain('لم يُنشأ تقرير')
  })
})
