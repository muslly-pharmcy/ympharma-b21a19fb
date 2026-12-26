import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { chromium } from '@playwright/test'

assert.equal(process.env.AUTH_RECOVERY_ISOLATED, '1', 'Run only in disconnected test containers')
const auth = 'http://127.0.0.1:9999', mail = 'http://127.0.0.1:8025', app = 'http://127.0.0.1:4175'
assert(process.env.AUTH_FIXTURE_BUNDLE)
const email='reset-fixture@example.test', oldPassword=randomBytes(18).toString('hex')+'!Aa1', newPassword=randomBytes(18).toString('hex')+'!Bb2'
const branch='fixture-branch-a',staffRole='pharmacist'
const api=async (path,data)=>{
  const response=await fetch(auth+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data),redirect:'error'})
  return {ok:response.ok,status:response.status,data:await response.json()}
}
let checks=0;const check=(value,label)=>{assert(value,label);checks++}
// Seed an ordinary confirmed account and an isolated DB membership (not a
// production account or app_metadata-as-authorization shortcut).
const signup=await api('/signup',{email,password:oldPassword})
check(signup.ok,'fixture signup HTTP '+signup.status+' error '+String(signup.data?.error_code??signup.data?.code??'none'))
const userId=signup.data.user?.id??signup.data.id
check(typeof userId==='string'&&/^[0-9a-f-]{36}$/.test(userId),'fixture user identity')
const sql=statement=>execFileSync('docker',['exec','qa-reset-db','psql','-U','postgres','-v','ON_ERROR_STOP=1','-Atc',statement],{encoding:'utf8'}).trim()
sql("create table public.qa_fixture_members(user_id uuid primary key references auth.users(id), branch_id text not null, role text not null); insert into public.qa_fixture_members values ('"+userId+"','fixture-branch-a','pharmacist')")
const membership=()=>sql("select branch_id || ':' || role from public.qa_fixture_members where user_id='"+userId+"'")
const old=await api('/token?grant_type=password',{email,password:oldPassword})
check(old.ok&&old.data.user.id===userId,'initial password works')
check(membership()===branch+':'+staffRole,'initial branch and role')
const script=readFileSync(process.env.AUTH_FIXTURE_BUNDLE),html='<!doctype html><html><body><p id="status">boot</p><input id="password" type="password"><button id="update" disabled>Update</button><button id="recover">Recover</button><script type="module" src="/fixture.js"></script></body></html>'
const server=createServer((req,res)=>{
  if(req.url==='/fixture.js'){res.setHeader('Content-Type','text/javascript');res.end(script)}
  else if(['/','/reset-password'].includes(req.url)){res.setHeader('Content-Type','text/html');res.end(html)}
  else {res.writeHead(404);res.end()}
})
await new Promise(resolve=>server.listen(4175,'127.0.0.1',resolve))
const browser=await chromium.launch({headless:true})
try {
 const page=await browser.newPage()
 await page.route('**/*',route=>{
   const u=new URL(route.request().url())
   return [auth,app].includes(u.origin)?route.continue():route.abort()
 })
 // Invalid direct page must not allow a write.
 await page.goto(app+'/reset-password')
 await page.getByText('invalid',{exact:true}).waitFor()
 check(await page.locator('#update').isDisabled(),'no recovery session denied')
 await page.goto(app+'/')
 await page.locator('#recover').click()
 await page.getByText('requested',{exact:true}).waitFor()
 let messages=[]
 for(let i=0;i<50;i++){
   const r=await fetch(mail+'/api/v1/messages');check(r.ok,'isolated mail API available')
   messages=(await r.json()).messages??[]
   if(messages.length)break
   await new Promise(r=>setTimeout(r,200))
 }
 check(messages.length===1,'exactly one captured recovery message')
 const msg=messages[0]
 check(msg.To?.length===1&&msg.To[0].Address===email&&/reset.*password/i.test(msg.Subject),'recipient and recovery subject')
 const message=await (await fetch(mail+'/api/v1/message/'+encodeURIComponent(msg.ID))).json()
 const urls=[...(message.HTML??'').matchAll(/href=["']([^"']+)["']/gi)].map(m=>m[1].replaceAll('&amp;','&'))
 const link=urls.map(x=>{try{return new URL(x)}catch{return null}}).find(x=>x?.origin===auth&&x.pathname==='/verify')
 check(!!link&&link.searchParams.get('type')==='recovery','real auth verification link')
 check(link.searchParams.get('redirect_to')===app+'/reset-password','exact approved reset origin and path')
 await page.goto(link.href)
 await page.getByText('ready',{exact:true}).waitFor()
 check(new URL(page.url()).origin===app&&new URL(page.url()).pathname==='/reset-password','actual redirect to fixture origin')
 check(new URL(page.url()).hash==='','SDK cleared callback hash without disabling recovery')
 await page.locator('#password').fill(newPassword)
 await page.locator('#update').click()
 await page.getByText('updated',{exact:true}).waitFor()
 check(await page.locator('#update').isDisabled(),'recovery grant consumed after update')
 const newLogin=await api('/token?grant_type=password',{email,password:newPassword})
 check(newLogin.ok&&newLogin.data.user.id===userId,'new password works for same user')
 check(membership()===branch+':'+staffRole,'same synthetic branch and role')
 const rejected=await api('/token?grant_type=password',{email,password:oldPassword})
 check(!rejected.ok,'old password rejected')
 const final=(await (await fetch(mail+'/api/v1/messages')).json()).messages??[]
 check(final.length===1,'no duplicate reset mail')
 console.log(JSON.stringify({synthetic:true,production_touched:false,isolated_auth:true,captured_recovery_messages:1,redirect_verified:true,sdk_hash_cleared:true,new_password_works:true,old_password_rejected:true,branch_role_unchanged:true,checks}))
} finally {await browser.close();await new Promise(resolve=>server.close(resolve))}
