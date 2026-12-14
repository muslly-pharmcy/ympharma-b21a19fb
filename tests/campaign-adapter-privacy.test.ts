import { describe, expect, it, vi } from 'vitest'
import { getAdapter } from '@/lib/campaigns/adapters.server'

describe('campaign simulation privacy', () => {
  it.each(['whatsapp', 'sms', 'email', 'push', 'in_app'] as const)('does not log recipient or message data for %s', async (channel) => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const result = await getAdapter(channel)('مرحباً {{name}}', 'موضوع خاص', {
      customerId: 'customer-private', fullName: 'اسم خاص', email: 'private@example.test', phone: '+967700000000',
    })
    expect(result.ok).toBe(true)
    expect(log).not.toHaveBeenCalled()
    log.mockRestore()
  })
})
