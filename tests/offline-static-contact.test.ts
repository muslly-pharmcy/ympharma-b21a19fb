// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { PHARMACY_LANDLINE } from '@/shared/pharmacy-contact'
const html=readFileSync('public/offline.html','utf8')
const worker=readFileSync('public/sw.js','utf8')
const oldOffline='muslly-offline-v4-ybhrmcdlgyccywpmiucz'
const oldAsset='muslly-assets-v4-ybhrmcdlgyccywpmiucz'
describe('static offline pharmacy contact',()=>{
 it('includes the confirmed manual landline and preserves mobile and retry',()=>{
  const doc=new DOMParser().parseFromString(html,'text/html')
  const links=[...doc.querySelectorAll('a')]
  const landline=links.find(a=>a.getAttribute('href')===PHARMACY_LANDLINE.telUri)
  expect(landline?.textContent).toContain(PHARMACY_LANDLINE.display)
  expect(landline?.textContent).toContain('الهاتف الأرضي')
  expect(links.some(a=>a.getAttribute('href')==='tel:+967782878280')).toBe(true)
  expect(links.some(a=>a.getAttribute('href')==='/')).toBe(true)
  expect(doc.querySelectorAll('script, form, iframe')).toHaveLength(0)
 })
 it('installs the changed offline document in a new cache and leaves current assets intact',async()=>{
  type Listener=(event:{waitUntil:(p:Promise<unknown>)=>void})=>void
  const events:Record<string,Listener>={}
  const opened:string[]=[], added:string[]=[], removed:string[]=[]
  const caches={
   open:async(name:string)=>{opened.push(name);return {add:async(path:string)=>{added.push(path)}}},
   keys:async()=>[oldOffline,oldAsset,opened[0]],
   delete:async(name:string)=>{removed.push(name);return true},
  }
  const self={addEventListener:(name:string,handler:Listener)=>{events[name]=handler},skipWaiting:async()=>{},clients:{claim:async()=>{}}}
  runInNewContext(worker,{self,caches})
  const trigger=async(name:string)=>{const pending:Promise<unknown>[]=[];events[name]({waitUntil:p=>pending.push(p)});await Promise.all(pending)}
  await trigger('install')
  expect(opened).toHaveLength(1)
  expect(opened[0]).toMatch(/^muslly-offline-/)
  expect(opened[0]).not.toBe(oldOffline)
  expect(added).toEqual(['/offline.html'])
  await trigger('activate')
  expect(removed).toEqual([oldOffline])
 })
})
