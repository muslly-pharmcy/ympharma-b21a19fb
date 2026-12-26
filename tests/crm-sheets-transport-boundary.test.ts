import {afterEach,describe,expect,it,vi} from 'vitest'
import {createServer,type Server} from 'node:http'
import type {AddressInfo} from 'node:net'
import {appendSheetRow} from '../src/lib/integrations/google-sheets/client.server'
const actualFetch=globalThis.fetch
const servers:Server[]=[]
const row={fullName:'=1+2',phone:'001234',details:'synthetic detail',category:'test',at:'2026-12-26T12:00:00Z'}
function credentials(){vi.stubEnv('LOVABLE_API_KEY','synthetic-lovable');vi.stubEnv('GOOGLE_SHEETS_API_KEY','synthetic-connector')}
async function listen(s:Server){servers.push(s);await new Promise<void>((resolve,reject)=>{s.once('error',reject);s.listen(0,'127.0.0.1',resolve)});return 'http://127.0.0.1:'+(s.address() as AddressInfo).port}
afterEach(async()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();await Promise.all(servers.splice(0).map(s=>new Promise<void>(resolve=>{s.close(()=>resolve());s.closeAllConnections()})))})
function mapGateway(origin:string){vi.stubGlobal('fetch',async(input:RequestInfo|URL,init?:RequestInit)=>{const u=new URL(input instanceof Request?input.url:String(input));expect(u.origin).toBe('https://connector-gateway.lovable.dev');return actualFetch(origin+u.pathname+u.search,{...init})})}
describe('CRM Sheets transport boundary',()=>{
 it.each([301,302,303,307,308])('rejects connector redirect %s rather than disclosing custom connection credential',async status=>{
  credentials();let received=0,first=0,credentialCopies=0
  const second=await listen(createServer((req,res)=>{received++;if(req.headers['x-connection-api-key']==='synthetic-connector')credentialCopies++;req.resume();res.end('{}')}))
  const origin=await listen(createServer((req,res)=>{expect(req.headers['x-connection-api-key']).toBe('synthetic-connector');first++;req.resume();res.writeHead(status,{Location:second+'/sink'});res.end()}))
  mapGateway(origin)
  const r=await appendSheetRow(row,{spreadsheetId:'synthetic-sheet',range:'Sheet1!A:E'})
  expect(first).toBe(1);expect(credentialCopies).toBe(0);expect(received).toBe(0);expect(r.ok).toBe(false)
 })
 it.each([307,308])('refuses configured webhook redirect %s rather than sending CRM row to another origin',async status=>{
  let received=0,first=0,payloadCopies=0
  const second=await listen(createServer((req,res)=>{received++;let body='';req.on('data',x=>body+=String(x));req.on('end',()=>{if(body.includes(row.details)&&body.includes(row.phone))payloadCopies++;res.end('{}')})}))
  const origin=await listen(createServer((req,res)=>{first++;req.resume();res.writeHead(status,{Location:second+'/sink'});res.end()}))
  const r=await appendSheetRow(row,{webhookUrl:origin+'/inbox'})
  expect(first).toBe(1);expect(payloadCopies).toBe(0);expect(received).toBe(0);expect(r.ok).toBe(false)
 })
 it('preserves formula-looking text and leading-zero phone via raw input',async()=>{
  credentials();let sent:URL|undefined,body=''
  const origin=await listen(createServer((req,res)=>{sent=new URL(req.url??'/','http://127.0.0.1');req.on('data',x=>body+=String(x));req.on('end',()=>res.end('{}'))}))
  mapGateway(origin)
  const r=await appendSheetRow(row,{spreadsheetId:'synthetic-sheet',range:"'Care & Support'!A:E"})
  expect(r.ok).toBe(true)
  expect(sent?.searchParams.get('valueInputOption')).toBe('RAW')
  expect(sent?.searchParams.get('insertDataOption')).toBe('INSERT_ROWS')
  expect(decodeURIComponent(sent?.pathname??'')).toContain("/values/'Care & Support'!A:E:append")
  expect(JSON.parse(body).values[0].slice(0,4)).toEqual([row.fullName,row.phone,row.details,row.category])
 })
 it('does not interpolate an unvalidated spreadsheet identifier into a request',async()=>{
  credentials();const fn=vi.fn(async()=>new Response('{}'));vi.stubGlobal('fetch',fn)
  const r=await appendSheetRow(row,{spreadsheetId:'../synthetic?x=1'})
  expect(r.ok).toBe(false);expect(fn).not.toHaveBeenCalled()
 })
 it('returns a constant error on upstream failure; does not echo response or private details',async()=>{
  credentials();const origin=await listen(createServer((req,res)=>{req.resume();res.writeHead(400);res.end('synthetic confidential contact detail')}));mapGateway(origin)
  const r=await appendSheetRow(row,{spreadsheetId:'synthetic-sheet'})
  expect(r.ok).toBe(false);expect(r.status).toBe(400);expect(r.error).not.toContain('synthetic confidential')
 })
 it('keeps a direct webhook success with the same synthetic payload',async()=>{
  let body='';const origin=await listen(createServer((req,res)=>{req.on('data',x=>body+=String(x));req.on('end',()=>res.end('{}'))}))
  const r=await appendSheetRow(row,{webhookUrl:origin+'/inbox'})
  expect(r.ok).toBe(true);expect(r.via).toBe('webhook');expect(JSON.parse(body).row).toEqual(row)
 })
})
