// @vitest-environment jsdom
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'

let EmergencyOrderModal: typeof import('../src/components/store/EmergencyOrderModal').EmergencyOrderModal
let PHARMACY: typeof import('../src/shared/branding').PHARMACY
let buildWhatsAppUrl: typeof import('../src/lib/store/whatsapp').buildWhatsAppUrl
const deniedFetch = vi.fn(async () => { throw new Error('Unexpected network in synthetic urgent-inquiry test') })
const deniedOpen = vi.fn(() => { throw new Error('Unexpected external window in synthetic urgent-inquiry test') })

beforeEach(async () => {
  deniedFetch.mockClear()
  deniedOpen.mockClear()
  vi.stubGlobal('fetch', deniedFetch)
  vi.spyOn(window, 'open').mockImplementation(deniedOpen)
  // Load application modules under the deny-all boundary, not before it.
  ;({ EmergencyOrderModal } = await import('../src/components/store/EmergencyOrderModal'))
  ;({ PHARMACY } = await import('../src/shared/branding'))
  ;({ buildWhatsAppUrl } = await import('../src/lib/store/whatsapp'))
})

afterEach(() => {
  try {
    cleanup()
    expect(deniedFetch).not.toHaveBeenCalled()
    expect(deniedOpen).not.toHaveBeenCalled()
  } finally {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
})

describe('urgent medicine inquiry guest boundary', () => {
  it('shows emergency guidance before opening WhatsApp and makes no service promise', () => {
    render(<EmergencyOrderModal open onClose={vi.fn()} />)
    const dialog = screen.getByRole('dialog', { name: 'استفسار دواء عاجل' })
    expect(dialog.textContent).toContain('اتصل بالإسعاف')
    expect(dialog.textContent).toContain('لا تنتظر رد الصيدلية')
    expect(dialog.textContent).toContain('ليست خدمة طوارئ')
    expect(dialog.textContent).not.toMatch(/يُعالج فوراً|أولوية قصوى|إرسال طلب الطوارئ/)
  })

  it('does not collect or request phone, medicine, location or medical information', () => {
    const getCurrentPosition = vi.fn()
    const old = Object.getOwnPropertyDescriptor(navigator, 'geolocation')
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } })
    try {
      render(<EmergencyOrderModal open onClose={vi.fn()} />)
      const dialog = screen.getByRole('dialog')
      expect(dialog.querySelector('input, textarea, select')).toBeNull()
      expect(getCurrentPosition).not.toHaveBeenCalled()
      expect(screen.queryByText('إرفاق موقعي الحالي')).toBeNull()
    } finally {
      if (old) Object.defineProperty(navigator, 'geolocation', old)
      else Reflect.deleteProperty(navigator, 'geolocation')
    }
  })

  it('provides a generic draft and does not open or submit anything automatically', () => {
    render(<EmergencyOrderModal open onClose={vi.fn()} />)
    const link = screen.getByRole('link', { name: 'فتح مسودة واتساب' }) as HTMLAnchorElement
    const url = new URL(link.href)
    expect(url.origin + url.pathname).toBe(PHARMACY.whatsappUrl)
    expect(url.searchParams.get('text')).toBe('مرحبًا، أود الاستفسار عن توفر دواء بشكل عاجل.')
    expect([...url.searchParams.keys()]).toEqual(['text'])
    expect(link.target).toBe('_blank')
    expect(link.rel.split(/\s+/)).toEqual(expect.arrayContaining(['noopener', 'noreferrer']))
    expect(screen.getByRole('dialog').textContent).toContain('لن تُرسل الرسالة إلا إذا ضغطت إرسال داخل واتساب')
    expect(deniedOpen).not.toHaveBeenCalled()
    expect(deniedFetch).not.toHaveBeenCalled()
  })

  it('never permits legacy emergency payloads to attach customer details or claim priority', () => {
    const url = new URL(buildWhatsAppUrl({
      kind: 'emergency',
      customerName: 'synthetic patient',
      phone: '700000000',
      items: [{ name: 'synthetic treatment', quantity: 1, dosage: 'synthetic dosage' }],
      notes: 'synthetic clinical notes',
      address: 'synthetic address',
      location: { lat: 12.123, lng: 44.123 },
    }))
    expect(url.searchParams.get('text')).toBe('مرحبًا، أود الاستفسار عن توفر دواء بشكل عاجل.')
    expect([...url.searchParams.keys()]).toEqual(['text'])
  })

  it('can dismiss or remain closed without initiating a handoff', () => {
    const close = vi.fn()
    const { rerender } = render(<EmergencyOrderModal open={false} onClose={close} />)
    expect(screen.queryByRole('dialog')).toBeNull()
    rerender(<EmergencyOrderModal open onClose={close} />)
    fireEvent.click(screen.getByRole('button', { name: 'إغلاق' }))
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('keeps existing floating service entry but uses truthful wording', () => {
    const source = readFileSync('src/shared/components/FloatingMenu.tsx', 'utf8')
    expect(source).toContain("label: 'استفسار دواء عاجل'")
    expect(source).not.toContain("label: 'طلب طوارئ'")
    expect(source).toContain('<EmergencyOrderModal')
  })
})
