// @vitest-environment jsdom
import React from 'react'
import { afterAll, afterEach, describe, it, expect, vi } from 'vitest'

// Set before importing the code under test. Any unexpected fetch is blocked
// even if the application catches the error; teardown also fails the test.
const outbound = vi.hoisted(() => {
  const fetch = vi.fn(() => { throw new Error('SYNTHETIC_TEST_NETWORK_DENIED') })
  vi.stubGlobal('fetch', fetch)
  return { fetch }
})
afterEach(() => {
  try { expect(outbound.fetch).not.toHaveBeenCalled() }
  finally { outbound.fetch.mockClear() }
})
afterAll(() => {
  try { expect(outbound.fetch).not.toHaveBeenCalled() }
  finally { vi.unstubAllGlobals() }
})
it('enforces the synthetic network denial before transport', () => {
  try {
    expect(() => globalThis.fetch('https://example.invalid/blocked')).toThrow('SYNTHETIC_TEST_NETWORK_DENIED')
    expect(outbound.fetch).toHaveBeenCalledTimes(1)
  } finally { outbound.fetch.mockClear() }
})
import { cleanup, render, screen, fireEvent } from '@testing-library/react'

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  createFileRoute: () => (config: unknown) => config,
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
}))
vi.mock('@/shared/components/motion/Reveal', () => ({
  Reveal: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Stagger: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  RevealItem: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
vi.mock('@/shared/components/home/ToolsIntroSection', () => ({ ToolsIntroSection: () => null }))
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }))
vi.mock('@/lib/backend/admin.server', () => { throw new Error('Unexpected admin import in public UI synthetic test') })
vi.mock('@/integrations/supabase/client.server', () => { throw new Error('Unexpected admin import in public UI synthetic test') })
vi.mock('@/lib/tools.functions', () => ({checkIngredientInteractions: vi.fn()}))
vi.mock('@/lib/store-requests.functions', () => ({logWidgetEvent: vi.fn()}))
const interactionResult = vi.hoisted(() => ({ warnings: [] as Array<{ code: string; severity: string; message: string }> }))
vi.mock('@tanstack/react-query', () => ({
  useMutation: () => ({ data: { warnings: interactionResult.warnings }, isSuccess: true, isPending: false, reset() {}, mutate() {} }),
}))
import { PediatricDose } from '@/shared/components/tools/PediatricDose'
import { InteractionsTool } from '@/shared/components/tools/InteractionsTool'
import { SymptomWizard } from '@/shared/components/tools/SymptomWizard'
import { SchedulePlanner } from '@/shared/components/tools/SchedulePlanner'
import { BmiTool } from '@/shared/components/tools/BmiTool'
import { ToolsHub } from '@/shared/components/tools/ToolsHub'

const renderRoute = (Component: React.ComponentType) => render(<Component />)
afterEach(() => { cleanup(); localStorage.clear(); interactionResult.warnings = [] })
describe('public clinical tool boundaries', () => {
  it('does not expose child dosing without verified formulation', async () => {
    renderRoute(PediatricDose)
    await screen.findByRole('heading', { level: 1 })
    expect(screen.getByText(/حساب الجرعة غير متاح/)).toBeTruthy()
    expect(screen.queryByText(/أموكسيسيلين/)).toBeNull()
  })
  it('presents an empty interaction result as inconclusive instead of a safety assurance', async () => {
    renderRoute(InteractionsTool)
    await screen.findByRole('heading', { level: 1 })
    expect(await screen.findByText(/النتيجة غير حاسمة/)).toBeTruthy()
    expect(screen.queryByText('لا توجد تداخلات موثّقة لدينا')).toBeNull()
  })
  it('preserves distinct warnings for the same pair across reordering without duplicate presentation', async () => {
    const critical={code:'synthetic-pair',severity:'critical',message:'synthetic critical warning'}
    const low={code:'synthetic-pair',severity:'low',message:'synthetic low warning'}
    interactionResult.warnings=[critical,low,critical]
    const view=renderRoute(InteractionsTool)
    expect(await screen.findByText(critical.message)).toBeTruthy()
    expect(screen.getByText(low.message)).toBeTruthy()
    expect(screen.getAllByText(critical.message)).toHaveLength(1)
    interactionResult.warnings=[low,critical,low]
    view.rerender(<InteractionsTool />)
    expect(screen.getByText(critical.message)).toBeTruthy()
    expect(screen.getAllByText(low.message)).toHaveLength(1)
  })
  it('shows urgent warning during initial symptom screen and avoids self-treatment promises', async () => {
    renderRoute(SymptomWizard)
    await screen.findByRole('heading', { level: 1 })
    expect(screen.getByRole('alert').textContent).toContain('الطوارئ')
    expect(screen.queryByText(/إرشاد أولي للرعاية الذاتية/)).toBeNull()
  })
  it('requires explicit prescribed reminder times and ignores the unsafe legacy schedule', async () => {
    localStorage.setItem('ym_med_schedule_v1', JSON.stringify([{id:'old',name:'synthetic legacy',dose:'test',perDay:2,startHour:8,withFood:false}]))
    renderRoute(SchedulePlanner)
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByText(/synthetic legacy/)).toBeNull()
    expect(screen.getByLabelText(/الموعد المحدد في الوصفة/)).toBeTruthy()
    expect(screen.queryByLabelText(/عدد المرات يومياً/)).toBeNull()
  })
  it('provides an adult mathematical BMI result but never a calculated fluid recommendation', async () => {
    renderRoute(BmiTool)
    await screen.findByRole('heading', { level: 1 })
    fireEvent.change(screen.getByLabelText(/الوزن/), {target:{value:'70'}})
    fireEvent.change(screen.getByLabelText(/الطول/), {target:{value:'170'}})
    fireEvent.click(screen.getByLabelText(/بالغ/))
    expect(screen.getByText('24.2')).toBeTruthy()
    expect(screen.queryByText(/2.3 لتر/)).toBeNull()
  })
  it('hub removes unsupported safe-dose and calendar export claims', async () => {
    renderRoute(ToolsHub)
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByText(/الجرعة الآمنة/)).toBeNull()
    expect(screen.queryByText(/صدّرها كتذكيرات/)).toBeNull()
  })
})
