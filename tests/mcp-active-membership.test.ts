import { beforeEach, describe, expect, it, vi } from 'vitest'

const membershipQuery = {
  select: vi.fn(),
  eq: vi.fn(),
  limit: vi.fn(),
  order: vi.fn(),
  maybeSingle: vi.fn(),
}
const roleQuery = { select: vi.fn(), eq: vi.fn() }

vi.mock('@/integrations/supabase/client.server', () => ({
  supabaseAdmin: {
    from: vi.fn((table: string) => table === 'organization_members' ? membershipQuery : roleQuery),
  },
}))

import { actorFromToken } from '@/lib/mcp/actor.server'

function chain(query: Record<string, ReturnType<typeof vi.fn>>, result: unknown) {
  query.select.mockReturnValue(query)
  query.eq.mockReturnValue(query)
  query.limit?.mockReturnValue(query)
  query.order?.mockReturnValue(query)
  query.maybeSingle?.mockResolvedValue(result)
}

describe('MCP organization membership', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    chain(membershipQuery, { data: { organization_id: 'org-a', role: 'pharmacist', branch_scope: [] }, error: null })
    roleQuery.select.mockReturnValue(roleQuery)
    roleQuery.eq.mockResolvedValue({ data: [], error: null })
  })

  it('accepts only an active organization membership for patient-aware tools', async () => {
    const ctx = { getUserId: () => 'user-a' } as Parameters<typeof actorFromToken>[0]
    await expect(actorFromToken(ctx)).resolves.toMatchObject({ organizationId: 'org-a' })
    expect(membershipQuery.eq).toHaveBeenCalledWith('user_id', 'user-a')
    expect(membershipQuery.eq).toHaveBeenCalledWith('status', 'active')
  })

  it('preserves a scoped branch and denies malformed or missing branch scope', async () => {
    const branch='44444444-4444-4444-8444-444444444444'
    const ctx={getUserId:()=> 'user-a'} as Parameters<typeof actorFromToken>[0]
    membershipQuery.maybeSingle.mockResolvedValueOnce({data:{organization_id:'org-a',role:'pharmacist',branch_scope:[branch]},error:null})
    await expect(actorFromToken(ctx)).resolves.toMatchObject({branchId:branch})
    for(const branch_scope of [undefined,null,'all',['bad']]){
      membershipQuery.maybeSingle.mockResolvedValueOnce({data:{organization_id:'org-a',role:'pharmacist',branch_scope},error:null})
      await expect(actorFromToken(ctx)).rejects.toThrow('Invalid organization branch scope')
    }
  })
  it('rejects unavailable role lookup',async()=>{
    roleQuery.eq.mockResolvedValueOnce({data:null,error:{message:'private'}})
    const ctx={getUserId:()=> 'user-a'} as Parameters<typeof actorFromToken>[0]
    await expect(actorFromToken(ctx)).rejects.toThrow('Organization membership or roles unavailable')
  })
  it('rejects a caller without an active membership', async () => {
    membershipQuery.maybeSingle.mockResolvedValue({ data: null, error: null })
    const ctx = { getUserId: () => 'user-a' } as Parameters<typeof actorFromToken>[0]
    await expect(actorFromToken(ctx)).rejects.toThrow('User has no organization membership')
  })
})
