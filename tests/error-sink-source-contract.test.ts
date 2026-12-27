import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import type { ErrorReport } from '@/lib/errors/logger'
import { sendReportToSupabase, __errorSinkInternals } from '@/lib/errors/supabase-sink'
const { from, insert, getUser } = vi.hoisted(() => ({ from:vi.fn(),insert:vi.fn(),getUser:vi.fn() }))
vi.mock('@/integrations/supabase/client',()=>({supabase:{from,auth:{getUser}}}))
function report(boundary:string,message:string, extra?:Record<string,unknown>):ErrorReport {
 return {boundary,message,extra,kind:'network',correlationId:'synthetic-'+message,timestamp:'2026-12-27T02:00:00Z'}
}
beforeEach(()=>{vi.useFakeTimers();from.mockReset().mockReturnValue({insert});insert.mockReset().mockResolvedValue({error:null});getUser.mockReset().mockResolvedValue({data:{user:null}})})
afterEach(async()=>{await __errorSinkInternals.flush();vi.useRealTimers()})
describe('error_logs DB source check contract',()=>{
 it('logs browser boundary as client, preserves boundary in extra',async()=>{
   await sendReportToSupabase(report('window:unhandledrejection','synthetic-1'))
   await __errorSinkInternals.flush()
   expect(from).toHaveBeenCalledWith('error_logs')
   expect(insert.mock.calls[0][0][0]).toMatchObject({level:'error',source:'client',extra:{boundary:'window:unhandledrejection'}})
 })
 it('keeps bounded boundary when oversized extras are truncated',async()=>{
   await sendReportToSupabase(report('x'.repeat(200),'synthetic-2',{large:'x'.repeat(9000),boundary:'forged'}))
   await __errorSinkInternals.flush()
   expect(insert.mock.calls[0][0][0]).toMatchObject({source:'client',extra:{truncated:true,boundary:'x'.repeat(100)}})
 })
 it('does not trust arbitrary boundaries as database source',async()=>{
   await sendReportToSupabase(report('server','synthetic-3'))
   await __errorSinkInternals.flush()
   expect(insert.mock.calls[0][0][0].source).toBe('client')
 })
 it('logging outage never throws back into application',async()=>{
   insert.mockRejectedValueOnce(new Error('synthetic unavailable'))
   await sendReportToSupabase(report('root','synthetic-4'))
   await expect(__errorSinkInternals.flush()).resolves.toBeUndefined()
 })
})
