// @vitest-environment jsdom
import { createElement } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DiagnosticStatusPanel } from '@/components/admin/DiagnosticStatusPanel'
import { PHOENIX_PHASES, diagnosticPhase, type DiagnosticReport } from '@/lib/admin/diagnostic-status'
afterEach(cleanup)
const held:DiagnosticReport={scope:'administrator_authorization_only',phases:PHOENIX_PHASES.map(diagnosticPhase)}
describe('manual diagnostic status panel',()=>{
  it('does not perform diagnostics on mount and uses one explicit safe request',async()=>{
    const load=vi.fn().mockResolvedValue(held)
    render(createElement(DiagnosticStatusPanel,{title:'Phoenix',load}))
    expect(load).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button'))
    await waitFor(()=>expect(load).toHaveBeenCalledOnce())
    expect(await screen.findByText('تم التحقق من الصلاحية')).toBeTruthy()
    expect(screen.getAllByText('غير مختبر')).toHaveLength(10)
    expect(screen.queryByText('Production-Grade')).toBeNull()
  })
  it('failed verification removes previous result and does not display raw exception',async()=>{
    const load=vi.fn().mockResolvedValueOnce(held).mockRejectedValueOnce(new Error('synthetic private raw error'))
    render(createElement(DiagnosticStatusPanel,{title:'Titanos',load}))
    fireEvent.click(screen.getByRole('button'))
    await screen.findByText('تم التحقق من الصلاحية')
    fireEvent.click(screen.getByRole('button'))
    expect(await screen.findByText('تعذّر التحقق من الصلاحية.')).toBeTruthy()
    expect(screen.queryByText('تم التحقق من الصلاحية')).toBeNull()
    expect(screen.queryByText('synthetic private raw error')).toBeNull()
  })
  it('does not display an unknown response as a proper report',async()=>{
    const load=vi.fn().mockResolvedValue({scope:'unverified',phases:held.phases})
    render(createElement(DiagnosticStatusPanel,{title:'Phoenix',load}))
    fireEvent.click(screen.getByRole('button'))
    expect(await screen.findByText('تعذّر التحقق من الصلاحية.')).toBeTruthy()
    expect(screen.queryByText('تم التحقق من الصلاحية')).toBeNull()
  })
})
