import { describe, expect, it } from 'vitest'
import {
  PROTECTED_PAGE_CHECKS,
  PUBLIC_PAGE_CHECKS,
  SITE_HEALTH_RUN_HOURS_UTC,
  judgeProtectedPage,
  judgePublicPage,
  judgeStorePage,
  nextScheduledRun,
  summarizeChecks,
} from '@/lib/site-health/report'

const page = (body: string, status = 200, ms = 100) => ({ status, body, ms })
const card = '<a href="https://wa.me/967782878280?text=x">اسأل عن السعر والتوفر عبر واتساب</a>'

describe('periodic site check', () => {
  it('runs every 12 hours', () => {
    expect(SITE_HEALTH_RUN_HOURS_UTC[1] - SITE_HEALTH_RUN_HOURS_UTC[0]).toBe(12)
    const first = nextScheduledRun(new Date('2026-12-17T01:40:00Z'))
    expect(first.toISOString()).toBe('2026-12-17T13:34:00.000Z')
    expect(nextScheduledRun(first).getTime() - first.getTime()).toBe(12 * 3600 * 1000)
  })

  it('checks every guest page once and never treats a staff page as public', () => {
    const paths = PUBLIC_PAGE_CHECKS.map((c) => c.path)
    expect(new Set(paths).size).toBe(paths.length)
    expect(paths).toEqual(expect.arrayContaining(['/', '/shop', '/women-care', '/cart']))
    for (const p of PROTECTED_PAGE_CHECKS) expect(paths).not.toContain(p.path)
  })

  it('fails a page that errors or opens empty and warns on a slow one', () => {
    expect(judgePublicPage('/shop', 'المتجر', page('<title>x</title>')).status).toBe('pass')
    expect(judgePublicPage('/shop', 'المتجر', page('', 500)).status).toBe('fail')
    expect(judgePublicPage('/shop', 'المتجر', page('<div></div>')).status).toBe('fail')
    expect(judgePublicPage('/shop', 'المتجر', page('<title>x</title>', 200, 9000)).status).toBe('warn')
  })

  it('fails when a staff page shows its content to a visitor', () => {
    const check = { path: '/control-tower', label: 'لوحة القيادة', marker: 'مركز التحكم الإداري' }
    expect(judgeProtectedPage(check, page('مركز التحكم الإداري')).status).toBe('fail')
    expect(judgeProtectedPage(check, page('<title>x</title>')).status).toBe('pass')
    expect(judgeProtectedPage(check, page('', 404)).status).toBe('pass')
  })

  it('enforces the store rules: inquiry button, published number, no login, no prices', () => {
    const by = (body: string) => Object.fromEntries(judgeStorePage(page(body)).map((c) => [c.id, c.status]))
    expect(Object.values(by(card)).every((s) => s === 'pass')).toBe(true)
    expect(by('<p>بلا زر</p>')['store:inquiry-button']).toBe('fail')
    expect(by(card.replace('967782878280', '967773934270'))['store:whatsapp-number']).toBe('pass')
    expect(by(card.replace('967782878280', '967700000000'))['store:whatsapp-number']).toBe('fail')
    expect(by(card + 'تسجيل الدخول')['store:no-login']).toBe('fail')
    expect(by(card + '1500 ريال')['store:no-prices']).toBe('fail')
  })

  it('one failure makes the whole run failing; warnings alone make it degraded', () => {
    const r = (status: 'pass' | 'warn' | 'fail') => ({ id: status, group: 'pages' as const, label: '', status, detail: '' })
    expect(summarizeChecks([r('pass'), r('warn')]).status).toBe('degraded')
    expect(summarizeChecks([r('pass'), r('warn'), r('fail')])).toMatchObject({ status: 'failing', failed: 1, total: 3 })
    expect(summarizeChecks([r('pass')]).status).toBe('healthy')
  })
})
