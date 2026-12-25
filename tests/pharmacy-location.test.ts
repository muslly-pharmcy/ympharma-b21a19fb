import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { PHARMACY_LOCATION, PHARMACY_MAPS, PHARMACY_GEO_SCHEMA, PHARMACY_ADDRESS_SCHEMA, PHARMACY_ENTITY_ID } from '../src/shared/pharmacy-location'

describe('public pharmacy GPS and search identity', () => {
  it('uses the published pin and matching Google place ID for the location and directions', () => {
    expect(PHARMACY_GEO_SCHEMA.latitude).toBeCloseTo(12.853739, 6)
    expect(PHARMACY_GEO_SCHEMA.longitude).toBeCloseTo(44.990346, 6)
    expect(PHARMACY_ADDRESS_SCHEMA.addressLocality).toBe('المنصورة')
    const pin = '12.853739,44.990346'
    const place = new URL(PHARMACY_MAPS.place)
    const route = new URL(PHARMACY_MAPS.directions)
    const map = new URL(PHARMACY_MAPS.embed)
    expect(place.searchParams.get('query')).toBe(pin)
    expect(place.searchParams.get('query_place_id')).toBe(PHARMACY_LOCATION.placeId)
    expect(route.searchParams.get('destination')).toBe(pin)
    expect(route.searchParams.get('destination_place_id')).toBe(PHARMACY_LOCATION.placeId)
    expect(route.searchParams.has('origin')).toBe(false)
    expect(map.searchParams.get('q')).toBe(pin)
  })

  it('keeps the entity ID stable and eliminates contradictory public schema addresses', () => {
    expect(PHARMACY_ENTITY_ID).toBe('https://muslly.com/#organization')
    for (const file of ['src/routes/__root.tsx','src/routes/index.tsx','src/routes/delivery.aden.tsx']) {
      const code = readFileSync(new URL('../' + file, import.meta.url), 'utf8')
      expect(code).toContain("address: PHARMACY_ADDRESS_SCHEMA")
      expect(code).toContain("geo: PHARMACY_GEO_SCHEMA")
      expect(code).toContain("'@id': PHARMACY_ENTITY_ID")
      expect(code).not.toContain("streetAddress: 'كريتر'")
    }
  })

  it('uses the central location for contact, footer and navigation without requesting device GPS', () => {
    const contact = readFileSync(new URL('../src/routes/contact.tsx', import.meta.url), 'utf8')
    const footer = readFileSync(new URL('../src/shared/components/Footer.tsx', import.meta.url), 'utf8')
    const brand = readFileSync(new URL('../src/shared/branding.ts', import.meta.url), 'utf8')
    expect(contact).toContain('PHARMACY_MAPS.embed')
    expect(contact).toContain('PHARMACY.directionsUrl')
    expect(footer).toContain('PHARMACY.mapsUrl')
    expect(brand).toContain('PHARMACY_LOCATION.addressAr')
    expect(contact).not.toContain('navigator.geolocation')
  })
})
