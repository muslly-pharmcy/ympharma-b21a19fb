// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createElement, type ComponentType, type ReactNode } from 'react'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
const { submit } = vi.hoisted(()=>({submit:vi.fn()}))
vi.mock('@tanstack/react-router',()=>({createFileRoute:()=> (opts:unknown)=>opts,Link:({children}: {children:ReactNode})=>createElement('a',{href:'#'},children)}))
vi.mock('@/lib/medical-requests.functions',()=>({submitMedicalRequest:submit}))
vi.mock('@/shared/branding',()=>({PHARMACY:{nameAr:'Synthetic Pharmacy',whatsapp:'+967777000000'}}))
import { Route } from '@/routes/request'
const Component=(Route as unknown as {component:ComponentType}).component
const first='40d33b09-c987-4909-bad0-fc805f41f0aa'
const second='7725b752-2f41-417e-9d0b-1a2759f17d89'
function start(){
 render(createElement(QueryClientProvider,{client:new QueryClient({defaultOptions:{mutations:{retry:false}}})},createElement(Component)))
}
function fill(){
 fireEvent.change(screen.getByLabelText('الاسم الكامل *'),{target:{value:'Synthetic Person'}})
 fireEvent.change(screen.getByLabelText('رقم الهاتف / واتساب *'),{target:{value:'777000000'}})
}
beforeEach(()=>{
 sessionStorage.clear();submit.mockReset()
 vi.stubGlobal('crypto',{randomUUID:vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second)})
})
afterEach(()=>{cleanup();vi.unstubAllGlobals()})
describe('actual request page retry and recovery',()=>{
 it('does not silently rotate a possibly committed request UUID; a verified matching receipt enables success',async()=>{
  submit.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce({id:first,ok:true})
  start();fill();fireEvent.click(screen.getByRole('button',{name:'إرسال الطلب'}))
  await screen.findByRole('alert')
  expect(screen.getByRole('alert').textContent).toContain(first)
  fireEvent.click(screen.getByRole('button',{name:'إرسال الطلب'}))
  await screen.findByText('تم تسجيل طلبك')
  expect(submit.mock.calls.map(c=>c[0].data.request_id)).toEqual([first,first])
 })
 it('only an explicit second confirmation can discard the uncertain attempt for a different request',async()=>{
  submit.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce({id:second,ok:true})
  start();fill();fireEvent.click(screen.getByRole('button',{name:'إرسال الطلب'}))
  await screen.findByRole('alert')
  fireEvent.click(screen.getByRole('button',{name:'ابدأ طلبًا مختلفًا'}))
  await screen.findByRole('button',{name:'تأكيد طلب مختلف'})
  expect(submit).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByRole('button',{name:'تأكيد طلب مختلف'}))
  expect(screen.getByLabelText('الاسم الكامل *')).toHaveProperty('value','')
  expect(screen.getByText(first,{exact:true})).toBeTruthy()
  fill();fireEvent.click(screen.getByRole('button',{name:'إرسال الطلب'}))
  await waitFor(()=>expect(submit.mock.calls[1]?.[0].data.request_id).toBe(second))
  await screen.findByText('تم تسجيل طلبك')
 })
})
