import { describe, expect, it } from 'vitest'
import { classifySkillSignal, createSkillSignalInbox } from '@/lib/ai/runtime/project-skill-signals'

describe('project Skill Creator cross-route signals', () => {
  it.each([
    ['/product/item-id', 'medicine'], ['/orders/o123', 'customer'],
    ['/admin-inventory', 'inventory'], ['/analytics', 'executive'],
    ['/search', 'catalog'], ['/purchasing/scan-invoice', 'import'],
    ['/women-care', 'content'], ['/insurance/claims', 'finance'],
    ['/control-tower/site-health', 'release'], ['/control-tower/audit', 'access'],
  ])('maps %s to its review area', (path, area) => {
    expect(classifySkillSignal(path, 'server')).toEqual({ area, reason: 'unknown_outcome' })
  })

  it('ignores routine denial, bad input, expected not found and offline signals', () => {
    for (const kind of ['auth', 'permission', 'validation', 'notfound', 'network', 'rate_limit']) {
      expect(classifySkillSignal('/shop', kind)).toBeNull()
    }
  })

  it('deduplicates bursts, drafts after two separate events, and does not retain raw URLs', () => {
    let now = 0
    const inbox = createSkillSignalInbox(() => now)
    inbox.record('/orders/customer-private-id?bearer=private-token', 'server')
    now += 500
    inbox.record('/orders/customer-private-id', 'server')
    expect(inbox.getSnapshot()).toEqual([])
    now += 2000
    inbox.record('/orders/another-private-id', 'server')
    expect(inbox.getSnapshot()).toMatchObject([{ occurrences: 2, draft: { area: 'customer', canExecute: false, canDeploy: false } }])
    expect(JSON.stringify(inbox.getSnapshot())).not.toMatch(/private-id|private-token/)
    inbox.reset()
    expect(inbox.getSnapshot()).toEqual([])
  })

  it('does not aggregate events across the observation window', () => {
    let now = 0
    const inbox = createSkillSignalInbox(() => now)
    inbox.record('/product/test', 'server')
    now += 301_000
    inbox.record('/product/test', 'server')
    expect(inbox.getSnapshot()).toEqual([])
  })
})
