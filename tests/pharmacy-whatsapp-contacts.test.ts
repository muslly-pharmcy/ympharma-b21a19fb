import { expect, it } from 'vitest'
import { PHARMACY } from '@/shared/branding'
import { PUBLIC_SECTION_GROUPS } from '@/lib/public-sections'
import { buildGuestInquiryText, guestInquiryUrl } from '@/lib/guest-inquiry'

it('offers both owner-confirmed contacts while keeping product inquiry on the first', () => {
  expect(PHARMACY.whatsappContacts.map((contact) => contact.url)).toEqual([
    'https://wa.me/967782878280', 'https://wa.me/967773934270',
  ])
  const inquiry = new URL(guestInquiryUrl(['منتج تجريبي']))
  expect(inquiry.pathname).toBe('/967782878280')
  expect(inquiry.searchParams.get('text')).toBe(buildGuestInquiryText(['منتج تجريبي']))
  const secondary = PUBLIC_SECTION_GROUPS.flatMap((group) => group.items)
    .find((item) => item.kind === 'external' && item.href.includes('/967773934270'))
  expect(secondary?.kind).toBe('external')
  if (!secondary || secondary.kind !== 'external') throw new Error('Missing second contact')
  expect(new URL(secondary.href).searchParams.get('text')).toBe(buildGuestInquiryText([]))
})