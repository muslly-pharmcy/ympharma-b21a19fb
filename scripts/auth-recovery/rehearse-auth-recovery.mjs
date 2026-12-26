import assert from 'node:assert/strict'
import { createHmac, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { chromium } from '@playwright/test'

assert.equal(process.env.AUTH_RECOVERY_ISOLATED, '1', 'Run only in disconnected test containers')
const auth = 'http://127.0.0.1:9999', mail = 'http://127.0.0.1:8025', app = 'http://127.0.0.1:4175'
const secret = process.env.AUTH_FIXTURE_JWT_SECRET
assert(secret && secret.length >= 32 && process.env.AUTH_FIXTURE_BUNDLE)
const time=Math.floor(Date.now()/1000),encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url')
const body=encode({alg:'HS256',typ:'JWT'})+'.'+encode({role:'service_role',iss:'supabase',iat:time,exp:time+300})
const jwt=body+'.'+createHmac('sha256',secret).update(body).digest('base64url')
const email='reset-fixture@example.test', oldPassword=randomBytes(18).toString('hex')+'!Aa1', newPassword=randomBytes(18).toString('hex')+'!Bb2'
const branch='fixture-branch-a',staffRole='pharmacist'
const api=async (path,data,admin=false)=>{
  const response=await fetch(auth+path,{method:'POST',headers:{'content-type':'application/json',...(admin?{authorization:'Bearer '+jwt}:{})},body:JSON.stringify(data),redirect:'error'})
  return {ok:response.ok,status:response.status,data:await response.json()}
}
let checks=0;const check=(value,label)=>{assert(value,label);checks++}
const signup=await api('/admin/users',{email,password:oldPassword,email_confirm:true,app_metadata:{branch_id:branch,staff_role:staffRole}},true)
check(signup.ok,'fixture account creation');const userId=signup.data.id
const old=await api('/token?grant_type=password',{email,password:oldPassword})
check(old.ok&&old.data.user.id===userId,'initial password works')
check(old.data.user.app_metadata.branch_id===branch&&old.data.user.app_metadata.staff_role===staffRole,'initial branch and role')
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
 check(newLogin.data.user.app_metadata.branch_id===branch&&newLogin.data.user.app_metadata.staff_role===staffRole,'same synthetic branch and role')
 const rejected=await api('/token?grant_type=password',{email,password:oldPassword})
 check(!rejected.ok,'old password rejected')
 const final=(await (await fetch(mail+'/api/v1/messages')).json()).messages??[]
 check(final.length===1,'no duplicate reset mail')
 console.log(JSON.stringify({synthetic:true,production_touched:false,isolated_auth:true,captured_recovery_messages:1,redirect_verified:true,sdk_hash_cleared:true,new_password_works:true,old_password_rejected:true,branch_role_unchanged:true,checks}))
} finally {await browser.close();await new Promise(resolve=>server.close(resolve))}
