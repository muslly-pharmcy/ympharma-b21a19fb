import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createHmac } from 'node:crypto'
import { handleInboundPost, handleVerification, persistEvents, toEventRows, verifySignature } from '../src/lib/whatsapp/webhook.server'

const from = vi.hoisted(() => vi.fn())
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: {from} }))
const secret='synthetic-secret'
const account='123456789012'
const sender='123456789013'
const sample=(waba=account,phone=sender)=>({
 object:'whatsapp_business_account',entry:[{id:waba,changes:[{field:'messages',value:{
 messaging_product:'whatsapp',metadata:{phone_number_id:phone},messages:[{id:'wamid.synthetic',from:'967700000001',type:'text',text:{body:'synthetic-private-body'}}],
 }}]}],
})
const sign=(body:string|Uint8Array)=>'sha256='+createHmac('sha256',secret).update(body).digest('hex')
function req(body:string|Uint8Array,signature=sign(body)) {
 return new Request('https://synthetic.example/api/public/hooks/whatsapp',{method:'POST',body:typeof body==='string'?body:Buffer.from(body),headers:{'x-hub-signature-256':signature,'content-type':'application/json','x-forwarded-for':'untrusted'}})
}
beforeEach(()=>{
 vi.stubEnv('WHATSAPP_APP_SECRET',secret)
 vi.stubEnv('WHATSAPP_WABA_ID',account)
 vi.stubEnv('WHATSAPP_PHONE_NUMBER_ID',sender)
 from.mockReset().mockReturnValue({upsert:()=>({select:async()=>({data:null,error:{message:'synthetic-private-error'}})})})
})
afterEach(()=>{vi.unstubAllEnvs();vi.clearAllMocks()})
describe('inbound webhook refuses unscoped persistence and false acknowledgements',()=>{
 it('does not acknowledge a delivery without the app secret',async()=>{
  vi.stubEnv('WHATSAPP_APP_SECRET','')
  expect((await handleInboundPost(req(JSON.stringify(sample())),'test')).status).toBe(503)
  expect(from).not.toHaveBeenCalled()
 })
 it.each(['WHATSAPP_WABA_ID','WHATSAPP_PHONE_NUMBER_ID'])('requires explicit account/sender configuration %s',async key=>{
  vi.stubEnv(key,'')
  expect((await handleInboundPost(req(JSON.stringify(sample())),'test')).status).toBe(503)
  expect(from).not.toHaveBeenCalled()
 })
 it.each([['123456789099',sender],[account,'123456789099']])('rejects signed but different account or sender [case %#]',async(waba,phone)=>{
  expect((await handleInboundPost(req(JSON.stringify(sample(waba,phone))),'test')).status).toBe(403)
  expect(from).not.toHaveBeenCalled()
 })
 it('a signed mixed-account batch is not partly acknowledged',async()=>{
  const envelope=sample()
  envelope.entry.push(sample('123456789099',sender).entry[0]!)
  expect((await handleInboundPost(req(JSON.stringify(envelope)),'test')).status).toBe(403)
  expect(from).not.toHaveBeenCalled()
 })
 it('an exact valid signed message remains unacknowledged while tenant-scoped persistence is unverified',async()=>{
  const body=JSON.stringify(sample())
  const res=await handleInboundPost(req(body),'test')
  expect(res.status).toBe(503)
  expect(await res.text()).not.toContain('synthetic-private')
  expect(from).not.toHaveBeenCalled()
 })
 it('rejects the malformed hex suffix instead of truncating it',()=>{
  const body=JSON.stringify(sample())
  expect(verifySignature(body,sign(body)+'zz',secret)).toBe(false)
  expect(verifySignature(body,sign(body)+'00',secret)).toBe(false)
 })
 it('authenticates raw bytes not a reconstructed decoded body',async()=>{
  const body=Buffer.concat([Buffer.from([0xef,0xbb,0xbf]),Buffer.from(JSON.stringify(sample()))])
  expect((await handleInboundPost(req(body),'test')).status).toBe(503)
  expect(from).not.toHaveBeenCalled()
 })
 it.each(['{invalid','null','{"object":"whatsapp_business_account","entry":{}}','{"object":"other","entry":[]}'])('does not acknowledge malformed signed payload %s',async body=>{
  expect((await handleInboundPost(req(body),'test')).status).toBe(400)
  expect(from).not.toHaveBeenCalled()
 })
 it('rejects invalid UTF8 with valid signature',async()=>{
  expect((await handleInboundPost(req(Buffer.from([0xff,0x00])),'test')).status).toBe(400)
  expect(from).not.toHaveBeenCalled()
 })
 it('bounds an oversized signed request and does not retain/process it',async()=>{
  const body=' '.repeat(1_048_577)
  expect((await handleInboundPost(req(body),'test')).status).toBe(413)
  expect(from).not.toHaveBeenCalled()
 })
 it('does not expose message body in the legacy row projection',()=>{
  const rows=toEventRows(sample(),'test')
  expect(rows).toHaveLength(1)
  expect(JSON.stringify(rows)).not.toContain('synthetic-private-body')
 })
 it('never calls the old global store or reports fabricated duplicates',async()=>{
  const result=await persistEvents(sample(),'test')
  expect(result).toMatchObject({ disposition:'held_unscoped',inserted:0,duplicates:0 })
  expect(from).not.toHaveBeenCalled()
 })
 it('preserves the verification handshake while distinguishing it from successful event storage',()=>{
  vi.stubEnv('WHATSAPP_VERIFY_TOKEN','synthetic-verify')
  const url='https://synthetic.example/api/public/hooks/whatsapp?hub.mode=subscribe&hub.verify_token=synthetic-verify&hub.challenge=12345'
  expect(handleVerification(new Request(url)).status).toBe(200)
  expect(handleVerification(new Request(url.replace('synthetic-verify','other'))).status).toBe(403)
 })
})
