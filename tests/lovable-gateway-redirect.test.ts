import {afterEach,describe,expect,it,vi} from 'vitest'
import {generateText} from 'ai'
import {createServer,type Server} from 'node:http'
import type {AddressInfo} from 'node:net'
import {createLovableAiGatewayProvider} from '../src/lib/ai/gateway.server'

const realFetch=globalThis.fetch
const servers:Server[]=[]
async function listen(server:Server){
  servers.push(server)
  await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)})
  return 'http://127.0.0.1:'+(server.address() as AddressInfo).port
}
afterEach(async()=>{
  vi.unstubAllGlobals()
  await Promise.all(servers.splice(0).map(s=>new Promise<void>(resolve=>{s.close(()=>resolve());s.closeAllConnections()})))
})
const completion={id:'qa',object:'chat.completion',created:1,model:'qa-model',choices:[{index:0,message:{role:'assistant',content:'synthetic response'},finish_reason:'stop'}],usage:{prompt_tokens:2,completion_tokens:3,total_tokens:5}}
function sendJson(res:import('node:http').ServerResponse){
  res.setHeader('Content-Type','application/json')
  res.end(JSON.stringify(completion))
}
function installLocalTransport(origin:string){
  vi.stubGlobal('fetch',async(input:RequestInfo|URL,init?:RequestInit)=>{
    const url=new URL(input instanceof Request?input.url:String(input))
    expect(url.origin).toBe('https://ai.gateway.lovable.dev')
    return realFetch(origin+url.pathname,{...init})
  })
}
describe('Lovable-compatible gateway credential boundary',()=>{
  it.each([301,302,303,307,308])('does not follow HTTP %s to another origin with the synthetic credential',async(status)=>{
    let received=0
    const other=await listen(createServer((req,res)=>{
      if(req.headers['lovable-api-key']==='synthetic-fixture-key')received++
      sendJson(res)
    }))
    let first=0
    const origin=await listen(createServer((req,res)=>{
      expect(req.headers['lovable-api-key']).toBe('synthetic-fixture-key')
      first++
      req.resume();res.writeHead(status,{Location:other+'/sink'});res.end()
    }))
    installLocalTransport(origin)
    const gateway=createLovableAiGatewayProvider('synthetic-fixture-key')
    // Disable SDK retry only for local test isolation.
    const result=await Promise.allSettled([generateText({model:gateway('qa-model'),prompt:'synthetic',maxRetries:0})])
    expect(first).toBe(1)
    expect(received).toBe(0)
    expect(result[0].status).toBe('rejected')
  })
  it('preserves ordinary successful generation and run-id continuity',async()=>{
    const runIds:(string|undefined)[]=[]
    const origin=await listen(createServer((req,res)=>{
      expect(req.headers['lovable-api-key']).toBe('synthetic-fixture-key')
      runIds.push(req.headers['x-lovable-aig-run-id'] as string|undefined)
      req.resume();res.setHeader('X-Lovable-AIG-Run-ID','qa-run-id');sendJson(res)
    }))
    installLocalTransport(origin)
    const gateway=createLovableAiGatewayProvider('synthetic-fixture-key')
    expect((await generateText({model:gateway('qa-model'),prompt:'synthetic',maxRetries:0})).text).toBe('synthetic response')
    expect(gateway.getRunId()).toBe('qa-run-id')
    expect((await generateText({model:gateway('qa-model'),prompt:'synthetic',maxRetries:0})).text).toBe('synthetic response')
    expect(runIds).toEqual([undefined,'qa-run-id'])
  })
})
