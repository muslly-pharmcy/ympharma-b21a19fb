// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OfflineBanner } from '../src/shared/components/OfflineBanner'
import { clearQueue, enqueueCartOp, pendingCount } from '../src/lib/offline/cart-queue'

describe('connectivity notice reports only observed cart state', () => {
  let online = true
  const setOnline = (value: boolean) => act(() => {
    online = value
    window.dispatchEvent(new Event(value ? 'online' : 'offline'))
  })
  const addFixture = () => act(() => {
    enqueueCartOp({ kind: 'update', variantId: 'synthetic-only', quantity: 1 })
  })
  beforeEach(() => {
    online = true
    vi.useFakeTimers()
    vi.spyOn(window.navigator, 'onLine', 'get').mockImplementation(() => online)
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('Outbound network forbidden in fixture'))))
    clearQueue()
  })
  afterEach(() => {
    cleanup()
    clearQueue()
    expect(globalThis.fetch).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('shows no online notice when there are no queued cart updates', () => {
    render(<OfflineBanner />)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('offline with no queued updates does not promise future processing', () => {
    online = false
    render(<OfflineBanner />)
    const notice = screen.getByRole('status')
    expect(notice.textContent).toContain('لا يوجد اتصال بالإنترنت')
    expect(notice.textContent).not.toMatch(/إتمام العمليات تلقائياً|تحديث السلة|إرسال الطلب/)
    expect(notice.className).toContain('pointer-events-none')
  })

  it('offline with queued cart updates states attempt and no order submission', () => {
    online = false
    addFixture()
    render(<OfflineBanner />)
    const notice = screen.getByRole('status')
    expect(notice.textContent).toContain('يمكن محاولة تحديث السلة عند عودة الاتصال')
    expect(notice.textContent).toContain('لا يعني ذلك إرسال الطلب')
    expect(notice.textContent).toContain('1 عملية معلّقة')
    expect(notice.textContent).not.toMatch(/إتمام العمليات تلقائياً|تتم مزامنة/)
    expect(pendingCount()).toBe(1)
  })

  it('when online pending→0, dismisses the reconnect status immediately rather than keeping it stale', () => {
    online = false
    addFixture()
    render(<OfflineBanner />)
    setOnline(true)
    expect(screen.getByRole('status')).toBeTruthy()
    act(() => clearQueue())
    expect(screen.queryByRole('status')).toBeNull()
    act(() => vi.advanceTimersByTime(5000))
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('reconnect notice times out without asserting the queue or order succeeded', () => {
    online = false
    addFixture()
    render(<OfflineBanner />)
    setOnline(true)
    expect(screen.getByRole('status').className).toContain('pointer-events-none')
    expect(screen.getByRole('status').textContent).toContain('تعديلات سلة معلّقة')
    expect(screen.getByRole('status').textContent).not.toContain('تتم مزامنة العمليات')
    expect(screen.getByRole('status').textContent).toContain('لا يعني ذلك إرسال الطلب')
    act(() => vi.advanceTimersByTime(4001))
    expect(screen.queryByRole('status')).toBeNull()
    expect(pendingCount()).toBe(1)
    setOnline(false)
    expect(screen.getByRole('status').textContent).toContain('1 عملية معلّقة')
  })

  it('clearing after a reconnect while offline does not leave stale online notice', () => {
    online = false
    addFixture()
    render(<OfflineBanner />)
    setOnline(true)
    expect(screen.getByRole('status')).toBeTruthy()
    setOnline(false)
    act(() => clearQueue())
    expect(screen.getByRole('status').textContent).toContain('لا يوجد اتصال')
    setOnline(true)
    expect(screen.queryByRole('status')).toBeNull()
  })
})
