import { describe, expect, it } from 'vitest'
import { requireKernelWriteReceipt } from '../src/lib/ai/runtime/kernel-write-receipt'

describe('AIR kernel durable write receipts', () => {
  it('accepts the exact row confirmed by Supabase', () => {
    expect(requireKernelWriteReceipt({ data: { id: 'run-a' }, error: null }, 'run success', 'run-a')).toBe('run-a')
  })

  it('rejects a resolved Supabase error without leaking database details', () => {
    expect(() => requireKernelWriteReceipt({
      data: null, error: { message: 'private database detail' },
    }, 'run success', 'run-a')).toThrow(/^AIR run success was not confirmed$/)
  })

  it('rejects an absent row even when no error was returned', () => {
    expect(() => requireKernelWriteReceipt({ data: null, error: null }, 'run failure', 'run-a'))
      .toThrow('AIR run failure was not confirmed')
  })

  it('rejects a different row', () => {
    expect(() => requireKernelWriteReceipt({ data: { id: 'run-b' }, error: null }, 'run success', 'run-a'))
      .toThrow('AIR run success was not confirmed')
  })

  it('requires a receipt when writing an audit record', () => {
    expect(() => requireKernelWriteReceipt({ data: null, error: { code: '500' } }, 'audit write'))
      .toThrow('AIR audit write was not confirmed')
  })
})
