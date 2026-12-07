import { describe, expect, it, vi } from 'vitest'
import { readCompleteImportRows } from '../src/lib/import-row-pagination'
const data = Array.from({ length: 5000 }, (_, row_index) => ({ row_index }))
describe('complete import pagination', () => {
  it('reads all 5000 rows in bounded pages', async () => {
    const fetchPage = vi.fn(async (a: number, b: number) => ({ data: data.slice(a, b + 1), error: null }))
    expect(await readCompleteImportRows(5000, fetchPage)).toEqual(data)
    expect(fetchPage).toHaveBeenCalledTimes(11)
  })
  it('rejects truncated pages', async () => {
    await expect(readCompleteImportRows(5000, async () => ({ data: data.slice(0, 100), error: null }))).rejects.toThrow()
  })
  it('rejects duplicate or missing indices', async () => {
    await expect(readCompleteImportRows(2, async () => ({ data: [{ row_index: 0 }, { row_index: 0 }], error: null }))).rejects.toThrow()
  })
  it('rejects extra rows', async () => {
    await expect(readCompleteImportRows(2, async (a, b) => ({ data: data.slice(a, b + 1), error: null }))).rejects.toThrow()
  })
  it('rejects database error', async () => {
    await expect(readCompleteImportRows(2, async () => ({ data: null, error: 'failure' }))).rejects.toThrow()
  })
  it('rejects invalid counts before fetching', async () => {
    const fetchPage = vi.fn(async () => ({ data: [], error: null }))
    for (const count of [0, -1, 1.5, 5001, NaN]) await expect(readCompleteImportRows(count, fetchPage)).rejects.toThrow()
    expect(fetchPage).not.toHaveBeenCalled()
  })
})
