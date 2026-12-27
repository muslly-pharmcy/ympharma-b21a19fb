import { afterAll, afterEach, describe, it, expect, vi } from 'vitest'

// Set before importing the code under test. Any unexpected fetch is blocked
// even if the application catches the error; teardown also fails the test.
const outbound = vi.hoisted(() => {
  const fetch = vi.fn(() => { throw new Error('SYNTHETIC_TEST_NETWORK_DENIED') })
  vi.stubGlobal('fetch', fetch)
  return { fetch }
})
afterEach(() => {
  try { expect(outbound.fetch).not.toHaveBeenCalled() }
  finally { outbound.fetch.mockClear() }
})
afterAll(() => {
  try { expect(outbound.fetch).not.toHaveBeenCalled() }
  finally { vi.unstubAllGlobals() }
})
it('enforces the synthetic network denial before transport', () => {
  try {
    expect(() => globalThis.fetch('https://example.invalid/blocked')).toThrow('SYNTHETIC_TEST_NETWORK_DENIED')
    expect(outbound.fetch).toHaveBeenCalledTimes(1)
  } finally { outbound.fetch.mockClear() }
})
const mock = vi.hoisted(() => ({entities: [] as object[], interactions: [] as object[], interactionQueries: 0}))
const fixtureAdmin = vi.hoisted(() => ({
  supabaseAdmin: {
    from(table: string) {
      if (table === 'medical_entities') return {select: () => ({eq: () => ({limit: async () => ({data: mock.entities, error: null})})})}
      if (table !== 'drug_interactions') throw new Error('Unexpected table in synthetic fixture')
      mock.interactionQueries++
      return {select: () => ({in: () => ({in: async () => ({data:mock.interactions,error:null})})})}
    },
  },
}))
vi.mock('@/integrations/supabase/client.server', () => fixtureAdmin)
vi.mock('@/lib/backend/admin.server', () => fixtureAdmin)
import { checkPublicInteractions } from '@/lib/clinical/local-db-provider.server'
const check = (names: string[]) => {
  const fields = { patient: {patientId:'synthetic',knownAllergies:[],activeConditions:[]}, drugs: names.map((name,i)=>({itemId:String(i),name,productId:null,code:null}))}
  return checkPublicInteractions(fields)
}
const a = {id:'a',name_ar:'ألف',name_en:'alpha'}
const b = {id:'b',name_ar:'باء',name_en:'bravo'}
describe('public interaction identity boundary', () => {
  it('rejects token prefix fallback for an unknown formulation', async () => {
    mock.entities = [a,b]; mock.interactions = []; mock.interactionQueries=0
    await expect(check(['alpha 500mg unknown','bravo'])).rejects.toThrow()
    expect(mock.interactionQueries).toBe(0)
  })
  it('rejects ambiguous exact aliases', async () => {
    mock.entities = [a,b,{id:'c',name_en:'alpha',name_ar:null}];mock.interactions=[];mock.interactionQueries=0
    await expect(check(['alpha','bravo'])).rejects.toThrow()
    expect(mock.interactionQueries).toBe(0)
  })
  it('rejects repeated same-ingredient aliases instead of passing a single substance as a pair', async () => {
    mock.entities=[a,b];mock.interactions=[];mock.interactionQueries=0
    await expect(check(['alpha','ألف'])).rejects.toThrow()
    expect(mock.interactionQueries).toBe(0)
  })
  it('keeps recorded exact-pair warnings but does not relay unreviewed treatment instructions', async () => {
    mock.entities=[a,b];mock.interactions=[{drug_a_id:'a',drug_b_id:'b',severity:'major',clinical_effect_ar:'synthetic effect',mechanism:null,recommendation_ar:'synthetic recommendation',evidence_source:'synthetic'}]
    const result=await check(['alpha','bravo'])
    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({severity:'high'})
    expect(JSON.stringify(result)).not.toContain('synthetic recommendation')
  })
})
