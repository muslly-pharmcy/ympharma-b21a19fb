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
const mock = vi.hoisted(() => ({entities: [] as object[], interactions: [] as object[], interactionQueries: 0, entityCount: undefined as number | undefined, pairCount: undefined as number | undefined}))
const fixtureAdmin = vi.hoisted(() => ({
  supabaseAdmin: {
    from(table: string) {
      if (table === 'medical_entities') return {select: () => ({eq: () => ({limit: async () => ({data: mock.entities, error: null, count: mock.entityCount ?? mock.entities.length})})})}
      if (table !== 'drug_interactions') throw new Error('Unexpected table in synthetic fixture')
      mock.interactionQueries++
      return {select: () => ({in: () => ({in: async () => ({data:mock.interactions,error:null,count:mock.pairCount ?? mock.interactions.length})})})}
    },
  },
}))
vi.mock('@/integrations/supabase/client.server', () => fixtureAdmin)
vi.mock('@/lib/backend/admin.server', () => fixtureAdmin)
import { checkPublicInteractions, localDbProvider } from '@/lib/clinical/local-db-provider.server'
const check = (names: string[], internal = false) => {
  const fields = { patient: {patientId:'synthetic',knownAllergies:[],activeConditions:[]}, drugs: names.map((name,i)=>({itemId:String(i),name,productId:null,code:null}))}
  return internal ? localDbProvider.interaction.check(fields) : checkPublicInteractions(fields)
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

describe('complete synthetic lookup and deterministic local identity', () => {
  afterEach(() => { mock.entityCount = undefined; mock.pairCount = undefined })
  it('does not accept an unresolved or ambiguous name for either caller', async () => {
    const other={id:'c',name_en:'alpha',name_ar:null}
    for (const rows of [[a,b,other],[other,b,a]]) {
      mock.entities=rows;mock.interactions=[];mock.interactionQueries=0
      await expect(check(['alpha','bravo'],true)).rejects.toThrow('CLINICAL_INGREDIENT_NOT_RECOGNIZED')
      await expect(check(['alpha','bravo'])).rejects.toThrow('CLINICAL_INGREDIENT_NOT_RECOGNIZED')
      expect(mock.interactionQueries).toBe(0)
    }
  })
  it('rejects incomplete entity lookups without performing a pair check', async () => {
    mock.entities=[a,b];mock.entityCount=3;mock.interactions=[];mock.interactionQueries=0
    await expect(check(['alpha','bravo'])).rejects.toThrow('CLINICAL_KNOWLEDGE_INCOMPLETE')
    expect(mock.interactionQueries).toBe(0)
  })
  it('rejects incomplete pair lookup rather than interpreting a partial result', async () => {
    mock.entities=[a,b];mock.interactions=[];mock.pairCount=1
    await expect(check(['alpha','bravo'])).rejects.toThrow('CLINICAL_KNOWLEDGE_INCOMPLETE')
  })
  it('keeps deterministic warnings across record order', async () => {
    const high={drug_a_id:'a',drug_b_id:'b',severity:'major',clinical_effect_ar:'synthetic A',mechanism:null,recommendation_ar:null,evidence_source:'synthetic'}
    const low={...high,severity:'minor',clinical_effect_ar:'synthetic B'}
    mock.entities=[a,b];mock.interactions=[low,high]
    const first=await check(['alpha','bravo'])
    mock.entities=[b,a];mock.interactions=[high,low]
    const second=await check(['alpha','bravo'])
    expect(first).toEqual(second)
    expect(first.map(x=>x.severity)).toEqual(['high','low'])
  })
})
