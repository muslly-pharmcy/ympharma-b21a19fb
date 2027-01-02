import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  PHARMACY_FACILITY_HOURS_AR,
  PHARMACY_HOURS_LABEL_AR,
  PHARMACY_LANDLINE,
  PHARMACY_LANDLINE_SCHEMA,
  PHARMACY_OPENING_HOURS_SCHEMA,
} from '../src/shared/pharmacy-contact'
import { PHARMACY_WHATSAPP_NUMBERS } from '../src/lib/whatsapp/order-message'

const source = (path: string) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const entityPages = ['src/routes/__root.tsx', 'src/routes/index.tsx', 'src/routes/delivery.aden.tsx']
const hoursPages = [
  'src/routes/contact.tsx',
  'src/routes/about.tsx',
  'src/routes/delivery.aden.tsx',
  'src/shared/components/Footer.tsx',
]
const contactPages = ['src/routes/contact.tsx', 'src/routes/delivery.aden.tsx', 'src/shared/components/Footer.tsx']

describe('owner-confirmed public pharmacy hours and contacts', () => {
  it('describes the physical pharmacy as open all seven days', () => {
    expect(PHARMACY_FACILITY_HOURS_AR).toEqual([
      { day: 'كل أيام الأسبوع', time: 'على مدار 24 ساعة يوميًا' },
    ])
    expect(PHARMACY_HOURS_LABEL_AR).toBe('على مدار 24 ساعة يوميًا')
  })

  it('uses the standard 24-hour structured-data interval for each unique weekday', () => {
    const [hours] = PHARMACY_OPENING_HOURS_SCHEMA
    expect(PHARMACY_OPENING_HOURS_SCHEMA).toHaveLength(1)
    expect(hours['@type']).toBe('OpeningHoursSpecification')
    expect(hours.dayOfWeek).toHaveLength(7)
    expect(new Set(hours.dayOfWeek)).toEqual(new Set([
      'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday',
    ]))
    expect(hours.opens).toBe('00:00')
    expect(hours.closes).toBe('23:59')
  })

  it('uses a separate normalized landline call URI and preserves the two WhatsApp numbers', () => {
    expect(PHARMACY_LANDLINE.number).toBe('+9672358921')
    expect(PHARMACY_LANDLINE.telUri).toBe('tel:+9672358921')
    expect(PHARMACY_LANDLINE.display.replace(/\s/g, '')).toBe(PHARMACY_LANDLINE.number)
    expect(PHARMACY_LANDLINE_SCHEMA.telephone).toBe(PHARMACY_LANDLINE.number)
    expect(PHARMACY_WHATSAPP_NUMBERS).toEqual(['967782878280', '967773934270'])
    expect(PHARMACY_WHATSAPP_NUMBERS.map(String)).not.toContain(PHARMACY_LANDLINE.number.slice(1))
  })

  it('wires the confirmed facts to central website branding without replacing the primary contact', () => {
    const branding = source('src/shared/branding.ts')
    expect(branding).toContain('hoursAr: PHARMACY_FACILITY_HOURS_AR')
    expect(branding).toContain('hoursLabelAr: PHARMACY_HOURS_LABEL_AR')
    expect(branding).toContain('openingHoursSpecification: PHARMACY_OPENING_HOURS_SCHEMA')
    expect(branding).toContain('landline: PHARMACY_LANDLINE')
    expect(branding).toContain("phone: '+967 782 878 280'")
    expect(branding).toContain("whatsapp: '+967782878280'")
    expect(branding).toContain('whatsappContacts: PHARMACY_WHATSAPP_NUMBERS.map')
    expect(branding).not.toMatch(/8:00 صباحاً|11:00 مساءً|4:00 عصراً/)
  })

  it.each(entityPages)('keeps entity hours and landline consistent in %s', (path) => {
    const code = source(path)
    expect(code).toContain("'@type': 'Pharmacy'")
    expect(code).toContain("'@id': PHARMACY_ENTITY_ID")
    expect(code).toContain('telephone: PHARMACY.phone')
    expect(code).toContain('contactPoint: PHARMACY.landlineSchema')
    expect(code).toContain('openingHoursSpecification: PHARMACY.openingHoursSpecification')
    expect(code).not.toMatch(/opens: '08:00'|opens: '16:00'|closes: '23:00'/)
  })

  it.each(hoursPages)('uses the central display hours in %s', (path) => {
    expect(source(path)).toContain('PHARMACY.hoursAr.map')
  })

  it.each(contactPages)('offers the landline separately from both WhatsApp contacts in %s', (path) => {
    const code = source(path)
    expect(code).toContain('PHARMACY.landline.telUri')
    expect(code).toContain('PHARMACY.landline.display')
    expect(code).toContain('الهاتف الأرضي')
    expect(code).toContain('PHARMACY.whatsappContacts.map')
    expect(code).not.toMatch(/wa\.me\/9672358921/)
  })

  it('updates homepage and contact/about metadata and the facility-specific hero badge', () => {
    for (const path of ['src/routes/__root.tsx', 'src/routes/index.tsx', 'src/routes/contact.tsx', 'src/routes/about.tsx']) {
      expect(source(path)).toContain('PHARMACY.hoursLabelAr')
    }
    const hero = source('src/components/store/HeroBanner.tsx')
    expect(hero).toContain('ساعات الصيدلية: ${PHARMACY_HOURS_LABEL_AR}')
    expect(hero).toContain('التوصيل حسب المنطقة والتوفر')
  })

  it('does not extend the pharmacy hours to delivery availability', () => {
    const delivery = source('src/routes/delivery.aden.tsx')
    expect(delivery).toContain('ساعات عمل الصيدلية')
    expect(delivery).toContain('ولا تعني ساعات الفرع أن خدمة التوصيل متاحة في الوقت نفسه')
    expect(delivery).toContain('تُؤكَّد لكل طلب')
    expect(delivery).toContain('حسب المديرية وتوفّر المندوب')
    expect(delivery).not.toMatch(/توصيل[^.\n]{0,30}(?:24 ساعة|على مدار الساعة|24\/7)|(?:24 ساعة|على مدار الساعة|24\/7)[^.\n]{0,30}توصيل/)
    expect(delivery).not.toContain('PHARMACY_HOURS_LABEL_AR')
    expect(delivery).not.toContain('PHARMACY.hoursLabelAr')
  })
})
