import React from 'react'
import { afterEach, afterAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
vi.mock('@tanstack/react-start',()=>({
 createServerFn:()=>{
  const builder={validator:()=>builder,handler:(fn:unknown)=>fn}
  return builder
 }
}))
vi.mock('@/integrations/supabase/client.server',()=>{throw new Error('SYNTHETIC_DATABASE_DENIED')})
vi.mock('@/lib/integrations/google-sheets/sync.server',()=>{throw new Error('SYNTHETIC_INTEGRATION_DENIED')})
import { submitPrescriptionUpload } from '@/lib/store-requests.functions'
import { PrescriptionUploadModal } from '@/components/store/PrescriptionUploadModal'
const outbound=vi.fn(()=>{throw new Error('SYNTHETIC_TEST_NETWORK_DENIED')})
vi.stubGlobal('fetch',outbound)
afterEach(()=>{cleanup();expect(outbound).not.toHaveBeenCalled();vi.clearAllMocks()})
afterAll(()=>vi.unstubAllGlobals())
describe('Held public prescription intake',()=>{
 it('shows a privacy handoff only, no file picker, preview, identity form or submit',()=>{
  const close=vi.fn()
  render(<PrescriptionUploadModal open onClose={close}/>)
  const dialog=screen.getByRole('dialog')
  expect(dialog.querySelector('input,textarea,form,img')).toBeNull()
  expect(screen.getByText(/رفع الوصفات والتحاليل من المتجر غير متاحين/)).toBeTruthy()
  expect(screen.getByRole('link',{name:'طرق التواصل مع الصيدلية'}).getAttribute('href')).toBe('/contact#contact-options')
  fireEvent.click(screen.getByRole('button',{name:'إغلاق'}));expect(close).toHaveBeenCalledOnce()
 })
 it('legacy handler remains non-writing and rejects without accessing integrations',async()=>{
  await expect(submitPrescriptionUpload({data:{fullName:'synthetic',phone:'000000'}})).rejects.toThrow('رفع الوصفات غير متاح حاليًا')
 })
})
