import { describe, expect, it } from 'vitest'
import { createExcelImportSelection, validateExcelImportFile } from '../src/lib/excel-import-selection'

describe('Excel import selection safety', () => {
  it('rejects empty, unsupported or oversized files before parsing', () => {
    for (const file of [{ name: 'empty.xlsx', size: 0 }, { name: 'wrong.pdf', size: 100 }, { name: 'large.xlsx', size: 32 * 1024 * 1024 + 1 }]) {
      expect(() => validateExcelImportFile(file)).toThrow()
    }
    expect(() => validateExcelImportFile({ name: 'CATALOG.XLSX', size: 1024 })).not.toThrow()
    expect(() => validateExcelImportFile({ name: 'catalog.csv', size: 1024 })).not.toThrow()
  })
  it('accepts results only for the most recently selected file', () => {
    const selection = createExcelImportSelection()
    const first = selection.begin()
    const second = selection.begin()
    expect(selection.isCurrent(first)).toBe(false)
    expect(selection.isCurrent(second)).toBe(true)
    selection.begin()
    expect(selection.isCurrent(second)).toBe(false)
  })
})
