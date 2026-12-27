// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MarketingModule } from '../src/modules/marketing/MarketingModule'
import * as planner from '../src/modules/marketing/marketing-ideas'

describe('offline marketing draft planner', () => {
  it('exposes honest review-only UI and removes simulated send', () => {
    const html=renderToStaticMarkup(<MarketingModule />)
    expect(html).toContain('10,000')
    expect(html).toContain('مسودات للمراجعة')
    expect(html).not.toContain('إرسال الحملة')
    expect(html).not.toContain('68%')
  })
  it('provides all 10,000 deterministic distinct tuples, IDs and drafts, without unsafe content', () => {
    expect(planner.MARKETING_IDEA_COUNT).toBe(10000)
    const ids=new Set<string>(), drafts=new Set<string>()
    for(let page=1;page<=334;page++) {
      const results=planner.getMarketingIdeas({},page,30)
      expect(results.rows.length).toBeLessThanOrEqual(30)
      expect(results.total).toBe(10000)
      for(const row of results.rows) {
        ids.add(row.id)
        drafts.add(row.draft)
        expect(row.checklist.length).toBeGreaterThanOrEqual(3)
        expect(row.cta.length).toBeGreaterThan(10)
        expect(row.metric.length).toBeGreaterThan(10)
        expect(row.draft).not.toMatch(/خصم\s*\d|مضمون|علاج\s+نهائي|شفاء|مرضى|رقم\s+هاتف\s+العميل/)
      }
    }
    expect(ids.size).toBe(10000)
    expect(drafts.size).toBe(10000)
    expect(planner.getMarketingIdeas({},1,1).rows[0]).toEqual(planner.getMarketingIdeas({},1,30).rows[0])
  })
  it('filters each dimension, bounds pages and invalid values', () => {
    const initial=planner.getMarketingIdeas({},1,30).rows[0]
    expect(planner.getMarketingIdeas({theme:initial.theme.id},1,1000).total).toBe(1000)
    expect(planner.getMarketingIdeas({theme:initial.theme.id, audience:initial.audience.id},1,30).total).toBe(100)
    expect(planner.getMarketingIdeas({theme:initial.theme.id,audience:initial.audience.id,hook:initial.hook.id,channel:initial.channel.id},1,30).rows).toEqual([initial])
    expect(planner.getMarketingIdeas({theme:'invalid'},1,30).rows).toEqual([])
    expect(planner.getMarketingIdeas({},9999,1000).rows.length).toBeLessThanOrEqual(30)
    expect(planner.getMarketingIdeas({},Number.NaN,Number.NaN).rows.length).toBeLessThanOrEqual(30)
  })
})

it('offers six curated starting filters that each resolve to exactly one candidate', () => {
  const priorities=planner.marketingPriorities
  expect(priorities).toHaveLength(6)
  expect(new Set(priorities.map(priority=>planner.getMarketingIdeas(priority.filters).rows[0].id)).size).toBe(6)
  for(const priority of priorities) expect(planner.getMarketingIdeas(priority.filters).total).toBe(1)
  expect(renderToStaticMarkup(<MarketingModule />)).toContain('ابدأ بهذه')
})

it('changes priority, filters and pages without network or send action', () => {
  const fetchSpy=vi.spyOn(globalThis,'fetch').mockImplementation(()=>Promise.reject(new Error('No network permitted')))
  try {
    render(<MarketingModule />)
    expect(screen.getAllByRole('textbox')).toHaveLength(12)
    fireEvent.click(screen.getByRole('button',{name:'التالية'}))
    expect(screen.getByRole('status').textContent).toContain('صفحة 2')
    fireEvent.click(screen.getByRole('button',{name:'الموقع والاتجاهات عبر QR'}))
    expect(screen.getAllByRole('textbox')).toHaveLength(1)
    expect(screen.getByRole('status').textContent).toContain('1 فكرة')
    expect(screen.getByRole('textbox').hasAttribute('readonly')).toBe(true)
    fireEvent.click(screen.getByRole('button',{name:'إعادة ضبط الفلاتر'}))
    expect(screen.getAllByRole('textbox')).toHaveLength(12)
    fireEvent.change(screen.getByRole('combobox',{name:'الموضوع'}),{target:{value:'beauty'}})
    expect(screen.getByRole('status').textContent).toContain('1,000')
    expect(screen.queryByRole('button',{name:/إرسال/})).toBeNull()
    expect(fetchSpy).not.toHaveBeenCalled()
  } finally {cleanup();fetchSpy.mockRestore()}
})
