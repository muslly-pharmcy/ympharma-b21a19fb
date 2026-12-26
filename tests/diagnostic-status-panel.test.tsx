// @vitest-environment jsdom
import { createElement } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DiagnosticStatusPanel } from '@/components/admin/DiagnosticStatusPanel'
import { PHOENIX_PHASES, TITANOS_PHASES, diagnosticPhase, type DiagnosticReport } from '@/lib/admin/diagnostic-status'
afterEach(cleanup)
const held:DiagnosticReport={scope:'administrator_authorization_only',phases:PHOENIX_PHASES.map(diagnosticPhase)}
describe('manual diagnostic status panel',()=>{
  it('does not perform diagnostics on mount and uses one explicit safe request',async()=>{
    const load=vi.fn().mockResolvedValue(held)
    render(createElement(DiagnosticStatusPanel,{title:'Phoenix',load,phases:PHOENIX_PHASES}))
    expect(load).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button'))
    await waitFor(()=>expect(load).toHaveBeenCalledOnce())
    expect(await screen.findByText('تم التحقق من الصلاحية')).toBeTruthy()
    expect(screen.getAllByText('غير مختبر')).toHaveLength(10)
    expect(screen.queryByText('Production-Grade')).toBeNull()
  })
  it('failed verification removes previous result and does not display raw exception',async()=>{
    const load=vi.fn().mockResolvedValueOnce(held).mockRejectedValueOnce(new Error('synthetic private raw error'))
    render(createElement(DiagnosticStatusPanel,{title:'Titanos',load,phases:PHOENIX_PHASES}))
    fireEvent.click(screen.getByRole('button'))
    await screen.findByText('تم التحقق من الصلاحية')
    fireEvent.click(screen.getByRole('button'))
    expect(await screen.findByText('تعذّر التحقق من الصلاحية.')).toBeTruthy()
    expect(screen.queryByText('تم التحقق من الصلاحية')).toBeNull()
    expect(screen.queryByText('synthetic private raw error')).toBeNull()
  })
  it('does not display an unknown response as a proper report',async()=>{
    const load=vi.fn().mockResolvedValue({scope:'unverified',phases:held.phases})
    render(createElement(DiagnosticStatusPanel,{title:'Phoenix',load,phases:PHOENIX_PHASES}))
    fireEvent.click(screen.getByRole('button'))
    expect(await screen.findByText('تعذّر التحقق من الصلاحية.')).toBeTruthy()
    expect(screen.queryByText('تم التحقق من الصلاحية')).toBeNull()
  })
})
  
describe('strict phase contract and stale authorization',()=>{
  it('rejects a forged verified operational phase',async()=>{
    const load=vi.fn().mockResolvedValue({...held,phases:held.phases.map(p=>p.id==='storage'?{...p,status:'verified'}:p)})
    render(createElement(DiagnosticStatusPanel,{title:'Phoenix',load,phases:PHOENIX_PHASES}))
    fireEvent.click(screen.getByRole('button'))
    expect(await screen.findByText('تعذّر التحقق من الصلاحية.')).toBeTruthy()
  })
  it('rejects altered titles',async()=>{
    const load=vi.fn().mockResolvedValue({...held,phases:held.phases.map(p=>({...p,title:'forged'}))})
    render(createElement(DiagnosticStatusPanel,{title:'Phoenix',load,phases:PHOENIX_PHASES}))
    fireEvent.click(screen.getByRole('button'))
    expect(await screen.findByText('تعذّر التحقق من الصلاحية.')).toBeTruthy()
    expect(screen.queryByText('forged')).toBeNull()
  })
  it('clears stale authorization on returning to the tab',async()=>{
    const load=vi.fn().mockResolvedValue(held)
    render(createElement(DiagnosticStatusPanel,{title:'Phoenix',load,phases:PHOENIX_PHASES}))
    fireEvent.click(screen.getByRole('button'))
    await screen.findByText('تم التحقق من الصلاحية')
    fireEvent(window,new Event('focus'))
    expect(screen.queryByText('تم التحقق من الصلاحية')).toBeNull()
  })
  it.each([
    ['duplicate phase',{...held,phases:[held.phases[0],...held.phases.slice(0,-1)]}],
    ['reordered phases',{...held,phases:[...held.phases].reverse()}],
    ['wrong report kind',{...held,phases:TITANOS_PHASES.map(diagnosticPhase)}],
    ['missing phase',{...held,phases:held.phases.slice(1)}],
    ['unknown phase status',{...held,phases:held.phases.map(p=>({...p,status:'unknown'}))}],
    ['extra phase field',{...held,phases:held.phases.map(p=>({...p,secret:'synthetic datum'}))}],
    ['extra report field',{...held,secret:'synthetic datum'}],
  ])('rejects %s without disclosure',async(_name,payload)=>{
    const load=vi.fn().mockResolvedValue(payload)
    render(createElement(DiagnosticStatusPanel,{title:'Phoenix',load,phases:PHOENIX_PHASES}))
    fireEvent.click(screen.getByRole('button'))
    expect(await screen.findByText('تعذّر التحقق من الصلاحية.')).toBeTruthy()
    expect(screen.queryByText('تم التحقق من الصلاحية')).toBeNull()
    expect(screen.queryByText('synthetic datum')).toBeNull()
  })

})
