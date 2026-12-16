import { describe, expect, it, vi } from 'vitest'
import { checkAppRole } from '../src/lib/app-role-check.server'

describe('application role RPC compatibility', () => {
  it('uses the deployed signature and preserves the verified identity', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: true, error: null })
    await expect(checkAppRole({ rpc } as never, 'caller', 'admin')).resolves.toBe(true)
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('has_role', { user_id: 'caller', required_role: 'admin' })
  })

  it('does not fall back after a real denial', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: false, error: null })
    await expect(checkAppRole({ rpc } as never, 'caller', 'admin')).resolves.toBe(false)
    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it('supports only the signature-not-found fallback', async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: null, error: { code: 'PGRST202' } }).mockResolvedValueOnce({ data: true, error: null })
    await expect(checkAppRole({ rpc } as never, 'caller', 'owner')).resolves.toBe(true)
    expect(rpc).toHaveBeenNthCalledWith(2, 'has_role', { _user_id: 'caller', _role: 'owner' })
  })

  it.each([{ data: null, error: { code: '42501' } }, { data: 'true', error: null }])('fails closed on unexpected responses', async (response) => {
    const rpc = vi.fn().mockResolvedValue(response)
    await expect(checkAppRole({ rpc } as never, 'caller', 'admin')).rejects.toThrow('تعذّر التحقق')
    expect(rpc).toHaveBeenCalledTimes(1)
  })
})
