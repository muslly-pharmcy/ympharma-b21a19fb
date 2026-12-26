import { describe, expect, it, vi } from 'vitest'
import { getLegacyCrmLogStatus, getLegacyCrmSettingsStatus, rejectLegacyCrmSettingsUpdate, requireLegacyCrmAdministrator, type LegacyCrmActor } from '@/lib/integrations/google-sheets/legacy-admin.server'

const actor = (...results: { data: unknown; error: unknown }[]) => {
  const rpc = vi.fn()
  for (const r of results) rpc.mockResolvedValueOnce(r)
  const from = vi.fn(() => { throw new Error('legacy table must never be touched') })
  return { context: { userId: 'synthetic-id', supabase: { rpc, from } } as unknown as LegacyCrmActor, rpc, from }
}
const allowed = { data: true, error: null }, denied = { data: false, error: null }
describe('legacy CRM scope boundary', () => {
  it('explicit admin status holds log without loading patient rows', async () => {
    const a = actor(allowed)
    expect(await getLegacyCrmLogStatus(a.context)).toEqual({ disposition: 'held_unverified_scope' })
    expect(a.from).not.toHaveBeenCalled()
  })
  it('owner sees held settings without reading destination URL or token', async () => {
    const a = actor(denied, allowed)
    expect(await getLegacyCrmSettingsStatus(a.context)).toEqual({ disposition: 'held_unverified_scope' })
    expect(a.from).not.toHaveBeenCalled()
  })
  it('admin cannot change global destination or get false success', async () => {
    const a = actor(allowed)
    await expect(rejectLegacyCrmSettingsUpdate(a.context)).rejects.toThrow('معلّقة')
    expect(a.from).not.toHaveBeenCalled()
  })
  it('ordinary user rejected', async () => {
    const a = actor(denied, denied)
    await expect(getLegacyCrmLogStatus(a.context)).rejects.toThrow('صلاحيات المدير')
    expect(a.from).not.toHaveBeenCalled()
  })
  it('RPC error fails closed despite a truthy value', async () => {
    const a = actor({ data: true, error: { code: 'XX000' } })
    await expect(getLegacyCrmSettingsStatus(a.context)).rejects.toThrow('التحقق')
    expect(a.rpc).toHaveBeenCalledTimes(1)
    expect(a.from).not.toHaveBeenCalled()
  })
  it('malformed role receipt fails closed', async () => {
    const a = actor({ data: 'true', error: null })
    await expect(requireLegacyCrmAdministrator(a.context)).rejects.toThrow('التحقق')
    expect(a.from).not.toHaveBeenCalled()
  })
  it('older exact RPC signature fallback works only on missing signature', async () => {
    const a = actor({ data: null, error: { code: 'PGRST202' } }, allowed)
    expect(await getLegacyCrmLogStatus(a.context)).toEqual({ disposition: 'held_unverified_scope' })
    expect(a.rpc).toHaveBeenNthCalledWith(2, 'has_role', { _user_id: 'synthetic-id', _role: 'admin' })
    expect(a.from).not.toHaveBeenCalled()
  })
  it('missing verified user cannot check roles or read data', async () => {
    const a = actor(allowed)
    await expect(getLegacyCrmLogStatus({ ...a.context, userId: '' })).rejects.toThrow('صلاحيات المدير')
    expect(a.rpc).not.toHaveBeenCalled()
    expect(a.from).not.toHaveBeenCalled()
  })
})
