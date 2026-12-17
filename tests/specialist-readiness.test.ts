import { describe, expect, it } from 'vitest'
import { specialistReadiness } from '@/lib/ai/runtime/specialist-readiness'

describe('specialist readiness is evidence not authorization', () => {
  it('separates designed customer from configured roles without claiming live readiness', () => {
    const roles = specialistReadiness([
      { key: 'pharmacy_assistant', allowed_tools: ['search_products'] },
      { key: 'inventory_analyst', allowed_tools: ['list_low_stock'] },
      { key: 'executive_assistant', allowed_tools: ['ops_snapshot'] },
    ])
    expect(roles).toHaveLength(4)
    expect(roles.find(({ key }) => key === 'customer_agent')?.status).toBe('design_only')
    expect(roles.find(({ key }) => key === 'inventory_analyst')?.missingTools).toEqual(['list_expiring_soon'])
    expect(roles.every(({ runtimeVerified, productionReady }) => !runtimeVerified && !productionReady)).toBe(true)
  })
})
