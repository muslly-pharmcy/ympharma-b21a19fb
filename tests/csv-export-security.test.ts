import { describe, expect, it } from 'vitest'
import { csvCell, csvRow } from '@/lib/security/csv'

describe('CSV export formula protection', () => {
  it.each(['=SUM(A1:A2)', '+cmd', '@formula', '\t=1+1', '  -2+3'])('neutralizes a text formula: %s', (value) => {
    expect(csvCell(value)).toBe(`"'${value}"`)
  })

  it.each(['\u0000=1+1', '\u001f@formula', ' \t\u0000\u001f-2+3'])(
    'neutralizes a formula behind leading ASCII control characters: %j',
    (value) => {
      expect(csvCell(value)).toBe(`"'${value}"`)
    },
  )

  it('keeps legitimate negative metrics numeric', () => {
    expect(csvCell(-12.5)).toBe('-12.5')
  })

  it('escapes commas, quotes, newlines and Arabic text', () => {
    expect(csvRow(['حملة "خصم", أولى', 'سطر 1\nسطر 2'])).toBe('"حملة ""خصم"", أولى","سطر 1\nسطر 2"')
  })
})
