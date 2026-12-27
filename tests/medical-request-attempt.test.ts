import { describe, expect, it, vi } from 'vitest'
import { getOrCreateMedicalRequestId, clearMedicalRequestId } from '@/lib/medical-request-attempt'
const first='40d33b09-c987-4909-bad0-fc805f41f0aa'
const second='7725b752-2f41-417e-9d0b-1a2759f17d89'
function fixture(){
 const map=new Map<string,string>()
 return {getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>{map.set(k,v)},removeItem:(k:string)=>{map.delete(k)},map}
}
describe('guest medical request attempt identifier',()=>{
 it('reuses the same identifier across attempts, storing no contact or notes',()=>{
  const storage=fixture(), generate=vi.fn(()=>first)
  expect(getOrCreateMedicalRequestId(storage,generate)).toBe(first)
  expect(getOrCreateMedicalRequestId(storage,generate)).toBe(first)
  expect(generate).toHaveBeenCalledTimes(1)
  expect([...storage.map.values()]).toEqual([first])
 })
 it('clears it only when the confirmed receipt matches, allowing the next request',()=>{
  const storage=fixture()
  getOrCreateMedicalRequestId(storage,()=>first)
  clearMedicalRequestId(storage,second)
  expect(getOrCreateMedicalRequestId(storage,()=>second)).toBe(first)
  clearMedicalRequestId(storage,first)
  expect(getOrCreateMedicalRequestId(storage,()=>second)).toBe(second)
 })
 it('invalid stored value is not reused',()=>{
  const storage=fixture()
  getOrCreateMedicalRequestId(storage,()=>first)
  for(const k of storage.map.keys())storage.map.set(k,'not-a-uuid')
  expect(getOrCreateMedicalRequestId(storage,()=>second)).toBe(second)
 })
})
