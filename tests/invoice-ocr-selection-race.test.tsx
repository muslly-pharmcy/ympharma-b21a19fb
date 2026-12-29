// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ComponentType, ReactNode } from 'react'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
const fx = vi.hoisted(() => {
  const deny = vi.fn(async () => { throw Error('SYNTHETIC_NETWORK_DENIED') })
  vi.stubGlobal('fetch', deny)
  return { deny, sign: vi.fn(), upload: vi.fn(), ocr: vi.fn(), draft: vi.fn(), rows: vi.fn(), success: vi.fn(), error: vi.fn(), createUrl: vi.fn(), revokeUrl: vi.fn() }
})
vi.mock('@tanstack/react-router', async importOriginal => {
  const actual = await importOriginal<typeof import('@tanstack/react-router')>()
  return { ...actual, createFileRoute: () => (options: unknown) => options, Link: ({ children }: { children: ReactNode }) => <span>{children}</span> }
})
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }))
vi.mock('sonner', () => ({ toast: { success: fx.success, error: fx.error } }))
vi.mock('@/lib/vision.functions', () => ({ createVisionUploadUrl: fx.sign }))
vi.mock('@/lib/local-ocr.functions', () => ({ analyzeLocalOcrInvoice: fx.ocr }))
vi.mock('@/lib/invoice-intake.functions', () => ({ createDraftPoFromInvoice: fx.draft, listInvoiceJobRows: fx.rows }))
vi.mock('@/lib/suppliers.functions', () => ({ listSuppliers: async () => [] }))
vi.mock('@/lib/inventory.functions', () => ({ listWarehouses: async () => [] }))
vi.mock('@/integrations/supabase/client', () => ({ supabase: { storage: { from: () => ({ uploadToSignedUrl: fx.upload }) } } }))
vi.mock('@/lib/backend/client', () => ({ supabase: { storage: { from: () => ({ uploadToSignedUrl: fx.upload }) } } }))
import { Route } from '../src/routes/_authenticated/purchasing.scan-invoice'
const Page = (Route as unknown as { component: ComponentType & { preload?: () => Promise<unknown> } }).component
// Real router compiler lazily splits the route component; preload that module.
await Page.preload?.()
const pickLabel = 'التقاط / رفع صورة الفاتورة'
const ocrLabel = 'استخراج محلي بالعربية والإنجليزية'
const textLabel = 'نتيجة OCR المحلي للفاتورة'
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
function page() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(<QueryClientProvider client={qc}><Page /></QueryClientProvider>)
}
function choose(container: HTMLElement, name: string) {
  fireEvent.change(container.querySelector<HTMLInputElement>('input[type="file"]')!, { target: { files: [new File(['synthetic'], name, { type: 'image/png' })] } })
}
async function ready() {
  const button = await screen.findByRole('button', { name: ocrLabel })
  await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false))
  return button
}
async function flush() { await act(async () => { await new Promise(resolve => setTimeout(resolve, 15)) }) }
beforeEach(() => {
  vi.clearAllMocks()
  fx.sign.mockImplementation(async ({ data }: { data: { filename: string } }) => ({ bucket: 'invoice-uploads', path: 'synthetic/' + data.filename, token: 'synthetic-token' }))
  fx.upload.mockResolvedValue({ error: null })
  fx.ocr.mockReset()
  fx.createUrl.mockImplementation((file: File) => 'blob:synthetic-' + file.name)
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: fx.createUrl })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: fx.revokeUrl })
})
afterEach(() => { cleanup(); expect(fx.deny).not.toHaveBeenCalled(); expect(fx.draft).not.toHaveBeenCalled(); expect(fx.rows).not.toHaveBeenCalled() })
afterAll(() => vi.unstubAllGlobals())
describe('invoice OCR deferred selection race', () => {
  it('late A success never appears under B; current B result works', async () => {
    const a = deferred<{ ok: true; rawText: string }>()
    const b = deferred<{ ok: true; rawText: string }>()
    fx.ocr.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise)
    const { container } = page()
    choose(container, 'A.png'); fireEvent.click(await ready())
    await waitFor(() => expect(fx.ocr).toHaveBeenCalledWith({ data: { storagePath: 'synthetic/A.png' } }))
    expect((screen.getByRole('button', { name: pickLabel }) as HTMLButtonElement).disabled).toBe(false)
    choose(container, 'B.png'); await ready()
    await act(async () => { a.resolve({ ok: true, rawText: 'STALE_SYNTHETIC_A' }); await a.promise }); await flush()
    expect(screen.queryByLabelText(textLabel)).toBeNull()
    fireEvent.click(await ready())
    await waitFor(() => expect(fx.ocr).toHaveBeenCalledWith({ data: { storagePath: 'synthetic/B.png' } }))
    await act(async () => { b.resolve({ ok: true, rawText: 'CURRENT_SYNTHETIC_B' }); await b.promise })
    await waitFor(() => expect((screen.getByLabelText(textLabel) as HTMLTextAreaElement).value).toBe('CURRENT_SYNTHETIC_B'))
  })
  it('late A error does not toast under B, while current B error remains visible', async () => {
    const a = deferred<{ ok: true; rawText: string }>()
    const b = deferred<{ ok: false; error: string }>()
    fx.ocr.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise)
    const { container } = page()
    choose(container, 'A.png'); fireEvent.click(await ready())
    await waitFor(() => expect(fx.ocr).toHaveBeenCalledTimes(1))
    choose(container, 'B.png'); fireEvent.click(await ready())
    await waitFor(() => expect(fx.ocr).toHaveBeenCalledTimes(2))
    await act(async () => { a.reject(new Error('STALE_SYNTHETIC_A_ERROR')); await a.promise.catch(() => {}) })
    await act(async () => { b.resolve({ ok: false, error: 'CURRENT_SYNTHETIC_B_ERROR' }); await b.promise })
    await waitFor(() => expect(fx.error).toHaveBeenCalledWith('CURRENT_SYNTHETIC_B_ERROR'))
    expect(fx.error).not.toHaveBeenCalledWith('STALE_SYNTHETIC_A_ERROR')
  })
  it('late A signed upload mint cannot transmit A bytes, relabel B OCR path or toast a second upload', async () => {
    const a = deferred<{ bucket: string; path: string; token: string }>()
    fx.sign.mockReturnValueOnce(a.promise)
    fx.ocr.mockResolvedValueOnce({ ok: true, rawText: 'CURRENT_SYNTHETIC_B' })
    const { container } = page()
    choose(container, 'A.png')
    await waitFor(() => expect(fx.sign).toHaveBeenCalledTimes(1))
    expect((screen.getByRole('button', { name: pickLabel }) as HTMLButtonElement).disabled).toBe(true)
    // Simulate an already-open native picker delivering a second selection
    // before the previous upload completes, despite the disabled launch button.
    choose(container, 'B.png')
    await ready()
    await act(async () => { a.resolve({ bucket: 'invoice-uploads', path: 'synthetic/A.png', token: 'synthetic-token' }); await a.promise })
    await flush()
    expect(fx.success).toHaveBeenCalledTimes(1)
    expect(fx.upload).toHaveBeenCalledTimes(1)
    expect(fx.upload).toHaveBeenCalledWith('synthetic/B.png', 'synthetic-token', expect.objectContaining({ name: 'B.png' }))
    fireEvent.click(await ready())
    await waitFor(() => expect(fx.ocr).toHaveBeenCalledExactlyOnceWith({ data: { storagePath: 'synthetic/B.png' } }))
    await waitFor(() => expect((screen.getByLabelText(textLabel) as HTMLTextAreaElement).value).toBe('CURRENT_SYNTHETIC_B'))
  })
  it('unmount before signed upload mint completes never transfers selected bytes', async () => {
    const pending = deferred<{ bucket: string; path: string; token: string }>()
    fx.sign.mockReturnValueOnce(pending.promise)
    const { container, unmount } = page()
    choose(container, 'A.png')
    await waitFor(() => expect(fx.sign).toHaveBeenCalledTimes(1))
    unmount()
    await act(async () => { pending.resolve({ bucket: 'invoice-uploads', path: 'synthetic/A.png', token: 'synthetic-token' }); await pending.promise })
    await flush()
    expect(fx.upload).not.toHaveBeenCalled()
    expect(fx.success).not.toHaveBeenCalled()
    expect(fx.error).not.toHaveBeenCalled()
  })
  it('revokes replaced and unmounted preview URLs, drops pending OCR on unmount', async () => {
    const b = deferred<{ ok: true; rawText: string }>()
    fx.ocr.mockReturnValueOnce(b.promise)
    const { container, unmount } = page()
    choose(container, 'A.png'); await ready()
    choose(container, 'B.png'); fireEvent.click(await ready())
    await waitFor(() => expect(fx.ocr).toHaveBeenCalledTimes(1))
    expect(fx.revokeUrl).toHaveBeenCalledWith('blob:synthetic-A.png')
    unmount()
    expect(fx.revokeUrl).toHaveBeenCalledWith('blob:synthetic-B.png')
    await act(async () => { b.resolve({ ok: true, rawText: 'UNMOUNTED_SYNTHETIC_B' }); await b.promise })
    expect(fx.error).not.toHaveBeenCalled()
  })
})
