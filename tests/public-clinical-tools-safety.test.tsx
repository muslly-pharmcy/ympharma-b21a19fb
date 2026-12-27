// @vitest-environment jsdom
import React from 'react'
import { afterEach, describe, it, expect, vi } from 'vitest'
import { cleanup, render, screen, fireEvent } from '@testing-library/react'

vi.mock('@tanstack/react-router', () => ({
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
vi.mock('@/lib/tools.functions', () => ({checkIngredientInteractions: vi.fn()}))
vi.mock('@/lib/store-requests.functions', () => ({logWidgetEvent: vi.fn()}))
vi.mock('@tanstack/react-query', () => ({
  useMutation: () => ({ data: { warnings: [] }, isSuccess: true, isPending: false, reset() {}, mutate() {} }),
}))
import { Route as PediatricRoute } from '@/routes/tools.pediatric-dose'
import { Route as InteractionRoute } from '@/routes/tools.interactions'
import { Route as SymptomsRoute } from '@/routes/tools.symptoms'
import { Route as ScheduleRoute } from '@/routes/tools.schedule'
import { Route as BmiRoute } from '@/routes/tools.bmi'
import { Route as HubRoute } from '@/routes/tools.index'

// TanStack route creation is mocked only to render the real route components.
const component = (route: unknown) => (route as { component: React.ComponentType }).component
afterEach(() => { cleanup(); localStorage.clear() })
describe('public clinical tool boundaries', () => {
  it('does not expose child dosing without verified formulation', () => {
    render(React.createElement(component(PediatricRoute)))
    expect(screen.getByText(/حساب الجرعة غير متاح/)).toBeTruthy()
    expect(screen.queryByText(/أموكسيسيلين/)).toBeNull()
  })
  it('presents an empty interaction result as inconclusive instead of a safety assurance', () => {
    render(React.createElement(component(InteractionRoute)))
    expect(screen.getByText(/النتيجة غير حاسمة/)).toBeTruthy()
    expect(screen.queryByText('لا توجد تداخلات موثّقة لدينا')).toBeNull()
  })
  it('shows urgent warning during initial symptom screen and avoids self-treatment promises', () => {
    render(React.createElement(component(SymptomsRoute)))
    expect(screen.getByRole('alert').textContent).toContain('الطوارئ')
    expect(screen.queryByText(/إرشاد أولي للرعاية الذاتية/)).toBeNull()
  })
  it('requires explicit prescribed reminder times and ignores the unsafe legacy schedule', () => {
    localStorage.setItem('ym_med_schedule_v1', JSON.stringify([{id:'old',name:'synthetic legacy',dose:'test',perDay:2,startHour:8,withFood:false}]))
    render(React.createElement(component(ScheduleRoute)))
    expect(screen.queryByText(/synthetic legacy/)).toBeNull()
    expect(screen.getByLabelText(/الموعد المحدد في الوصفة/)).toBeTruthy()
    expect(screen.queryByLabelText(/عدد المرات يومياً/)).toBeNull()
  })
  it('provides an adult mathematical BMI result but never a calculated fluid recommendation', () => {
    render(React.createElement(component(BmiRoute)))
    fireEvent.change(screen.getByLabelText(/الوزن/), {target:{value:'70'}})
    fireEvent.change(screen.getByLabelText(/الطول/), {target:{value:'170'}})
    fireEvent.click(screen.getByLabelText(/بالغ/))
    expect(screen.getByText('24.2')).toBeTruthy()
    expect(screen.queryByText(/2.3 لتر/)).toBeNull()
  })
  it('hub removes unsupported safe-dose and calendar export claims', () => {
    render(React.createElement(component(HubRoute)))
    expect(screen.queryByText(/الجرعة الآمنة/)).toBeNull()
    expect(screen.queryByText(/صدّرها كتذكيرات/)).toBeNull()
  })
})
