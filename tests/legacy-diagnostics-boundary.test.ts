import { describe, expect, it, vi } from 'vitest'
import { readDiagnosticPhase, readDiagnosticReport } from '@/lib/admin/diagnostics-boundary.server'
import { PHOENIX_PHASES, TITANOS_PHASES } from '@/lib/admin/diagnostic-status'
import { DiagnosticStatusPanel } from '@/components/admin/DiagnosticStatusPanel'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'

function actor(...results:{data:unknown;error:unknown}[]) {
  const rpc=vi.fn()
  for(const r of results)rpc.mockResolvedValueOnce(r)
  const from=vi.fn(),storage=vi.fn()
  const context={userId:'synthetic-actor',supabase:{rpc,from,storage}} as unknown as Parameters<typeof readDiagnosticReport>[0]
  return {context,rpc,from,storage}
}
const allowed={data:true,error:null},denied={data:false,error:null}
describe('diagnostic authorization and no live probes',()=>{
  it.each([[PHOENIX_PHASES],[TITANOS_PHASES]])('only verifies the current actor role for a whole report [case %#]',async(ids)=>{
    const a=actor(allowed)
    const result=await readDiagnosticReport(a.context,ids)
    expect(result.scope).toBe('administrator_authorization_only')
    expect(result.phases.map(x=>x.id)).toEqual(ids)
    expect(result.phases.filter(x=>x.status==='verified').map(x=>x.id)).toEqual(['auth'])
    expect(a.rpc).toHaveBeenCalledExactlyOnceWith('has_role',{user_id:'synthetic-actor',required_role:'admin'})
    expect(a.from).not.toHaveBeenCalled();expect(a.storage).not.toHaveBeenCalled()
  })
  it.each(PHOENIX_PHASES.filter(x=>x!=='auth'))('legacy endpoint %s cannot perform an operational probe',async id=>{
    const a=actor(allowed)
    expect(await readDiagnosticPhase(a.context,id)).toMatchObject({id,status:'not_tested'})
    expect(a.rpc).toHaveBeenCalledOnce();expect(a.from).not.toHaveBeenCalled();expect(a.storage).not.toHaveBeenCalled()
  })
  it.each([denied,{data:null,error:null},{data:true,error:{message:'synthetic secret'}},{data:'true',error:null}])('denies absent/failed/malformed authorization [case %#]',async r=>{
    const a=actor(r)
    await expect(readDiagnosticReport(a.context,PHOENIX_PHASES)).rejects.toThrow()
    expect(a.from).not.toHaveBeenCalled();expect(a.storage).not.toHaveBeenCalled()
  })
  it('uses only the existing missing-signature compatibility fallback',async()=>{
    const a=actor({data:null,error:{code:'PGRST202'}},allowed)
    expect((await readDiagnosticPhase(a.context,'auth')).status).toBe('verified')
    expect(a.rpc.mock.calls).toEqual([['has_role',{user_id:'synthetic-actor',required_role:'admin'}],['has_role',{_user_id:'synthetic-actor',_role:'admin'}]])
  })
  it('checks roles before a held compatibility endpoint',async()=>{
    const a=actor(denied);await expect(readDiagnosticPhase(a.context,'rls')).rejects.toThrow('صلاحيات المشرف مطلوبة')
  })
  it('requires verified user id',async()=>{
    const a=actor(allowed);await expect(readDiagnosticReport({...a.context,userId:''},PHOENIX_PHASES)).rejects.toThrow()
    expect(a.rpc).not.toHaveBeenCalled()
  })
})
describe('diagnostic read-only UI and actual entrypoint bindings',()=>{
  it('renders manual verification with no fabricated score or automatic requests',()=>{
    const load=vi.fn()
    const html=renderToStaticMarkup(createElement(DiagnosticStatusPanel,{title:'Phoenix',load,phases:PHOENIX_PHASES}))
    expect(html).toContain('لم يبدأ التحقق');expect(html).toContain('تحقق من الصلاحية')
    expect(html).not.toContain('Production-Grade');expect(load).not.toHaveBeenCalled()
  })
  it.each(['phoenix','titanos'])('real server module %s retains auth and calls only safe core',n=>{
    const s=readFileSync('src/lib/admin/'+n+'.functions.ts','utf8')
    expect(s).toContain('.middleware([requireSupabaseAuth])')
    expect(s).toContain('readDiagnosticPhase');expect(s).toContain('readDiagnosticReport')
    expect(s).not.toMatch(/supabaseAdmin|ensure_user_organization|\.insert\(|\bdispatch\(|\bfetch\(|healSql|\.upload\(/)
    const page=readFileSync('src/routes/_authenticated/admin.'+n+'-report.tsx','utf8')
    expect(page).toContain('DiagnosticStatusPanel')
    expect(page).not.toMatch(/useEffect|\.upload\(|createSignedUrl|\.download\(|\.remove\(|Production-Grade|healSql/)
  })
})
