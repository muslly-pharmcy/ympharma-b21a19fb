// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider, focusManager, onlineManager } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { shouldPersistPublicQuery } from '../src/lib/public-query-cache'
import { GuideReferenceReview } from '../src/components/catalog/GuideReferenceReview'

const fixture=vi.hoisted(()=>({
  session:{user:{id:'synthetic-a'},access_token:'must-not-enter-query-key'} as {user:{id:string},access_token:string}|null,
  scope:vi.fn(), review:vi.fn(), summary:vi.fn(),
}))
vi.mock('@/context/AuthContext',()=>({useAuth:()=>({session:fixture.session,isLoading:false,user:fixture.session?.user??null})}))
vi.mock('@/lib/guide-reference-review.functions',()=>({
  readGuideReferenceScope:fixture.scope,readGuideReferenceReview:fixture.review,readGuideReferenceSummary:fixture.summary,
}))
const scopeA='a'.repeat(64),scopeB='b'.repeat(64),scopeC='c'.repeat(64),otherScope='d'.repeat(64)
const counters={total:1,invalid_name:0,new_reference_only:1,review_name_or_conflicting_fields:0,exact_reference_fields_review:0,available_reference:0,missing_or_nonpositive:1,conflict:0,verified_identity:0,auto_publish:0}
const data=(scopeKey:string,name:string)=>({scopeKey,batch:{id:'batch-'+scopeKey,expected_rows:1,source_retrieved_on:'synthetic-date',sealed_at:'synthetic'},count:1,page:1,pageSize:50,summary:counters,anomaly:null,rows:[{source_id:1,name,scientific_name:null,manufacturer:null,concentration:null,packaging:null,agent_name:null,source_item_code:null,reference_price_yer:null,price_status:'missing_or_nonpositive',decision:'new_reference_only',candidates_count:0}]})
function deferred<T>() {let resolve!:(v:T)=>void;let reject!:(reason:unknown)=>void;const promise=new Promise<T>((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}}
let client:QueryClient
function mount() {
  const view=render(<QueryClientProvider client={client}><GuideReferenceReview/></QueryClientProvider>)
  const open=()=>fireEvent.click(screen.getByRole('button',{name:/دليل الدواء اليمني/}))
  return {...view,open,rerenderSession:()=>view.rerender(<QueryClientProvider client={client}><GuideReferenceReview/></QueryClientProvider>)}
}
describe('guide panel revalidates and retires scope/session cache',()=>{
  beforeEach(()=>{
    vi.resetAllMocks()
    fixture.session={user:{id:'synthetic-a'},access_token:'must-not-enter-query-key'}
    fixture.scope.mockResolvedValue({scopeKey:scopeA})
    fixture.review.mockResolvedValue(data(scopeA,'Reference Organization A'))
    fixture.summary.mockResolvedValue({batchId:'batch-'+scopeA,expectedRows:1,summary:counters})
    client=new QueryClient({defaultOptions:{queries:{retry:false}}})
    vi.stubGlobal('fetch',vi.fn(()=>Promise.reject(new Error('No external network'))))
  })
  afterEach(()=>{cleanup();client.clear();focusManager.setFocused(undefined);onlineManager.setOnline(true);expect(globalThis.fetch).not.toHaveBeenCalled();vi.unstubAllGlobals()})
  it('same-user organization or role change hides prior rows while scope is revalidated, then retires the old data cache',async()=>{
    const view=mount();view.open()
    await screen.findByText('Reference Organization A')
    expect(JSON.stringify(client.getQueryCache().getAll().map(q=>q.queryKey))).not.toContain('must-not-enter-query-key')
    const next=deferred<{scopeKey:string}>()
    fixture.scope.mockReturnValue(next.promise)
    fixture.review.mockResolvedValue(data(scopeB,'Reference Organization B'))
    await act(async()=>{void client.invalidateQueries({predicate:q=>q.queryKey.includes('scope')})})
    await waitFor(()=>expect(screen.queryByText('Reference Organization A')).toBeNull())
    await act(async()=>next.resolve({scopeKey:scopeB}))
    await screen.findByText('Reference Organization B')
    await waitFor(()=>expect(client.getQueryCache().getAll().some(q=>JSON.stringify(q.queryKey).includes(scopeA))).toBe(false))
  })
  it('same-user scope revocation hides data and denies further reference view',async()=>{
    const view=mount();view.open();await screen.findByText('Reference Organization A')
    fixture.scope.mockRejectedValue(new Error('role revoked'))
    await act(async()=>{void client.invalidateQueries({predicate:q=>q.queryKey.includes('scope')})})
    await waitFor(()=>expect(screen.queryByText('Reference Organization A')).toBeNull())
    await screen.findByRole('alert')
    expect(screen.queryByLabelText('حالة مراجعة الدفعة')).toBeNull()
  })
  it('new session immediately hides the old rows before the new scope response',async()=>{
    const view=mount();view.open();await screen.findByText('Reference Organization A')
    const next=deferred<{scopeKey:string}>()
    fixture.session={user:{id:'synthetic-a'},access_token:'different-session-sensitive'}
    fixture.scope.mockReturnValue(next.promise)
    fixture.review.mockResolvedValue(data(scopeC,'Reference Session C'))
    view.rerenderSession()
    expect(screen.queryByText('Reference Organization A')).toBeNull()
    await act(async()=>next.resolve({scopeKey:scopeC}))
    await screen.findByText('Reference Session C')
    expect(JSON.stringify(client.getQueryCache().getAll().map(q=>q.queryKey))).not.toContain('different-session-sensitive')
  })
  it('same-scope revalidation hides while pending without repeating the row/count read',async()=>{
    const view=mount();view.open();await screen.findByText('Reference Organization A')
    const next=deferred<{scopeKey:string}>()
    fixture.scope.mockReturnValue(next.promise)
    await act(async()=>{void client.invalidateQueries({predicate:q=>q.queryKey.includes('scope')})})
    await waitFor(()=>expect(screen.queryByText('Reference Organization A')).toBeNull())
    await act(async()=>next.resolve({scopeKey:scopeA}))
    await screen.findByText('Reference Organization A')
    expect(fixture.review).toHaveBeenCalledTimes(1)
  })
  it.each(['focus','reconnect'] as const)('hides prior scope while %s revalidation is pending',async(event)=>{
    const view=mount();view.open();await screen.findByText('Reference Organization A')
    expect(client.getQueryCache().getAll().every(q=>!shouldPersistPublicQuery(q))).toBe(true)
    const next=deferred<{scopeKey:string}>()
    fixture.scope.mockReturnValue(next.promise)
    await act(async()=>{
      if(event==='focus'){focusManager.setFocused(false);focusManager.setFocused(true)}
      else {onlineManager.setOnline(false);onlineManager.setOnline(true)}
    })
    await waitFor(()=>expect(screen.queryByText('Reference Organization A')).toBeNull())
    await act(async()=>next.resolve({scopeKey:scopeA}))
    await screen.findByText('Reference Organization A')
  })
  it('malformed or missing scope fails closed before the rows request',async()=>{
    fixture.scope.mockResolvedValue({scopeKey:'malformed'})
    const view=mount();view.open()
    await screen.findByRole('alert')
    expect(fixture.review).not.toHaveBeenCalled()
    expect(screen.queryByText('Reference Organization A')).toBeNull()
  })
  it('quarantined response matching current scope still hides rows and totals',async()=>{
    fixture.review.mockResolvedValue({...data(scopeA,'Quarantined'),anomaly:'EXPECTED_ROWS_MISMATCH',summary:null})
    const view=mount();view.open()
    await screen.findByRole('alert')
    expect(screen.queryByText('Quarantined')).toBeNull()
    expect(screen.queryByLabelText('حالة مراجعة الدفعة')).toBeNull()
  })
  it('does not render mismatched scope or anomalous sealed source rows',async()=>{
    fixture.review.mockResolvedValue({...data(otherScope,'Must Not Render'),anomaly:'NON_REFERENCE_FLAGS',summary:null})
    const view=mount();view.open()
    await waitFor(()=>expect(fixture.review).toHaveBeenCalled())
    expect(screen.queryByText('Must Not Render')).toBeNull()
    expect(screen.queryByLabelText('حالة مراجعة الدفعة')).toBeNull()
  })
})
