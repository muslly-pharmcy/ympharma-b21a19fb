import { describe, expect, it } from 'vitest'
import { resolveWhatsAppTestRecipient } from '../src/lib/whatsapp/test-recipient'

const approved = '967782878280,967773934270'

describe('owner-approved WhatsApp test recipients', () => {
  it.each(['967782878280', '967773934270'])('allows %s as the selected destination', (phone) => {
    expect(resolveWhatsAppTestRecipient(phone, approved)).toBe(`+${phone}`)
    expect(resolveWhatsAppTestRecipient(`+${phone}`, approved)).toBe(`+${phone}`)
  })
  it('normalizes display formatting without combining destinations', () => {
    expect(resolveWhatsAppTestRecipient('+967 773 934 270', approved)).toBe('+967773934270')
    expect(resolveWhatsAppTestRecipient(approved, approved)).toBeNull()
  })
  it('rejects all other numbers and partial matches', () => {
    expect(resolveWhatsAppTestRecipient('967777000000', approved)).toBeNull()
    expect(resolveWhatsAppTestRecipient('773934270', approved)).toBeNull()
    expect(resolveWhatsAppTestRecipient('9677739342701', approved)).toBeNull()
  })
  it('fails closed when no recipient is configured or supplied', () => {
    expect(resolveWhatsAppTestRecipient('967773934270', '')).toBeNull()
    expect(resolveWhatsAppTestRecipient('', approved)).toBeNull()
  })
  it('preserves single-recipient configuration compatibility', () => {
    expect(resolveWhatsAppTestRecipient('+967782878280', '967782878280')).toBe('+967782878280')
    expect(resolveWhatsAppTestRecipient('967773934270', '967782878280')).toBeNull()
  })
})
