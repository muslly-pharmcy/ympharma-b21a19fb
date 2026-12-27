import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { Camera, FileCheck2, Loader2, ScanLine } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/integrations/supabase/client'
import { createVisionUploadUrl } from '@/lib/vision.functions'
import { analyzeLocalOcrInvoice } from '@/lib/local-ocr.functions'
import {
  createDraftPoFromInvoice,
  listInvoiceJobRows,
} from '@/lib/invoice-intake.functions'
import { listSuppliers } from '@/lib/suppliers.functions'
import { listWarehouses } from '@/lib/inventory.functions'

export const Route = createFileRoute('/_authenticated/purchasing/scan-invoice')({
  head: () => ({
    meta: [
      { title: 'مسح فاتورة المورد — صيدلية المصلي' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: ScanInvoicePage,
})

function ScanInvoicePage() {
  const fileRef = useRef<HTMLInputElement | null>(null)
  // Every async upload/OCR receipt belongs to one file selection. A mutation
  // reset does not cancel the old request or its onSuccess/onError callbacks.
  const selection = useRef<{ generation: number; storagePath: string | null }>({ generation: 0, storagePath: null })
  const previewUrl = useRef<string | null>(null)
  useEffect(() => () => {
    selection.current = { generation: selection.current.generation + 1, storagePath: null }
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current)
    previewUrl.current = null
  }, [])
  const [preview, setPreview] = useState<string | null>(null)
  const [jobId, setJobId] = useState<string | null>(null)
  const [supplierId, setSupplierId] = useState('')
  const [warehouseId, setWarehouseId] = useState('')
  const [uploadedPath, setUploadedPath] = useState<string | null>(null)
  const [localOcrText, setLocalOcrText] = useState<string | null>(null)
  const [currency, setCurrency] = useState<'YER' | 'SAR' | 'USD' | ''>('')

  const uploadFn = useServerFn(createVisionUploadUrl)
  const localOcrFn = useServerFn(analyzeLocalOcrInvoice)
  const draftFn = useServerFn(createDraftPoFromInvoice)

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers', 'active'],
    queryFn: () => listSuppliers(),
  })
  const { data: warehouses = [] } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => listWarehouses(),
  })
  const { data: rows = [], isFetching: rowsLoading } = useQuery({
    queryKey: ['invoice-job-rows', jobId],
    queryFn: () => listInvoiceJobRows({ data: { jobId: jobId as string } }),
    enabled: Boolean(jobId),
  })

  const scan = useMutation({
    mutationFn: async ({ file, generation }: { file: File; generation: number }) => {
      if (generation !== selection.current.generation) return null
      const signed = await uploadFn({
        data: { bucket: 'invoice-uploads', filename: file.name },
      })
      // A delayed mint receipt must not transmit bytes for a superseded or
      // unmounted selection. An already-started upload is not deleted.
      if (generation !== selection.current.generation) return null
      const { error } = await supabase.storage
        .from(signed.bucket)
        .uploadToSignedUrl(signed.path, signed.token, file)
      if (error) throw new Error(error.message)
      return signed.path
    },
    onSuccess: (path, { generation }) => {
      if (path === null || generation !== selection.current.generation) return
      selection.current = { generation, storagePath: path }
      setUploadedPath(path)
      toast.success('تم رفع الصورة الخاصة فقط؛ لم تُحلّل ولم تُنشأ مسودة شراء.')
    },
    onError: (e: Error, { generation }) => {
      if (generation === selection.current.generation) toast.error(e.message)
    },
  })

  // Optional read-only OCR preview from the Windows computer's D: drive.
  // It cannot approve inventory, create a purchase order or post accounting entries.
  const localOcr = useMutation({
    mutationFn: async ({ storagePath }: { generation: number; storagePath: string }) => {
      const result = await localOcrFn({ data: { storagePath } })
      if (!result.ok) throw new Error(result.error)
      return result.rawText
    },
    onSuccess: (text, { generation, storagePath }) => {
      const current = selection.current
      if (generation === current.generation && storagePath === current.storagePath) setLocalOcrText(text)
    },
    onError: (error: Error, { generation, storagePath }) => {
      const current = selection.current
      if (generation === current.generation && storagePath === current.storagePath) toast.error(error.message)
    },
  })

  const draft = useMutation({
    mutationFn: () => {
      if (!currency) throw new Error('اختر عملة الفاتورة أولاً')
      return draftFn({
        data: { jobId: jobId as string, supplierId, warehouseId, currency },
      })
    },
    onSuccess: (res) => {
      if (!res.ok) {
        toast.error(res.error ?? 'تعذّر إنشاء أمر الشراء')
        return
      }
      toast.success(`${res.reused ? 'تم استرجاع' : 'تم إنشاء'} أمر شراء ${res.code} بعدد ${res.linesCreated} صنف`)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  function onPick(file: File | undefined): void {
    if (!file) return
    const generation = selection.current.generation + 1
    selection.current = { generation, storagePath: null }
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current)
    previewUrl.current = URL.createObjectURL(file)
    setPreview(previewUrl.current)
    setJobId(null)
    setUploadedPath(null)
    setLocalOcrText(null)
    localOcr.reset()
    scan.mutate({ file, generation })
  }

  const matchedCount = rows.filter((r) => r.decision === 'matched').length
  const unmatchedCount = rows.length - matchedCount
  const incompleteMatchedCount = rows.filter((r) => r.decision === 'matched' &&
    (r.quantity == null || !Number.isFinite(r.quantity) || r.quantity <= 0 ||
     r.unit_cost == null || !Number.isFinite(r.unit_cost) || r.unit_cost <= 0)).length

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 pt-24 md:p-8 md:pt-24" dir="rtl">
      <header className="flex items-center gap-3">
        <ScanLine className="h-6 w-6 text-primary" />
        <div>
          <h1 className="text-2xl font-bold text-gray-900">مسح فاتورة المورد</h1>
          <p className="text-sm text-gray-500">
            ارفع الفاتورة للمراجعة الخاصة. التحليل الخارجي متوقف ولن تُنشأ أي مسودة تلقائيًا.
          </p>
        </div>
      </header>

      <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        تحقق من القيم يدويًا، أو استخدم القراءة المحلية عند توفر خادم Windows المهيّأ.{' '}
        <Link to="/purchase-orders" className="underline">أوامر الشراء</Link>{' · '}
        <Link to="/sbdma-import" className="underline">مراجعة الاستيرادات الموجودة</Link>
      </p>
      <section className="rounded-2xl border border-gray-200 bg-white/80 p-4 shadow-sm backdrop-blur">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => onPick(e.target.files?.[0])}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={scan.isPending}
          className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {scan.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Camera className="h-4 w-4" />
          )}
          التقاط / رفع صورة الفاتورة
        </button>
        {preview && (
          <img
            src={preview}
            alt="معاينة الفاتورة"
            className="mt-4 max-h-64 rounded-xl border border-gray-200 object-contain"
          />
        )}
      </section>

      {uploadedPath && (
        <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
          <h2 className="mb-2 text-base font-semibold text-gray-900">OCR المحلي — قراءة نص الفاتورة</h2>
          <p className="mb-3 text-sm text-gray-600">
            استخراج النص من محرك Tesseract على جهاز Windows. النص للمراجعة فقط؛ لا يغيّر المخزون أو القيود المالية.
          </p>
          <button
            type="button"
            onClick={() => {
              const current = selection.current
              // Use the synchronous selection receipt, not an old rendered
              // storagePath captured by a stale click before React re-renders.
              if (current.storagePath) localOcr.mutate({ generation: current.generation, storagePath: current.storagePath })
            }}
            disabled={scan.isPending || localOcr.isPending}
            className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-semibold disabled:opacity-50"
          >
            {localOcr.isPending ? 'جارٍ استخراج النص...' : 'استخراج محلي بالعربية والإنجليزية'}
          </button>
          {localOcrText !== null && (
            <label className="mt-3 flex flex-col gap-2 text-sm text-gray-700">
              النص المستخرج — طابق القيم مع الصورة قبل الاعتماد
              <textarea
                readOnly
                dir="auto"
                value={localOcrText}
                rows={8}
                className="w-full rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm"
                aria-label="نتيجة OCR المحلي للفاتورة"
              />
            </label>
          )}
        </section>
      )}

      {jobId && (
        <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-sm font-semibold text-gray-900">
            الأصناف المستخرجة {rowsLoading && <Loader2 className="inline h-3 w-3 animate-spin" />}
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="text-xs text-gray-500">
                <tr>
                  <th className="p-2">#</th>
                  <th className="p-2">الصنف</th>
                  <th className="p-2">الكمية</th>
                  <th className="p-2">التكلفة</th>
                  <th className="p-2">الانتهاء</th>
                  <th className="p-2">الحالة</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-gray-100">
                    <td className="p-2 text-gray-400">{r.row_index + 1}</td>
                    <td className="p-2 font-medium text-gray-800">{r.name}</td>
                    <td className="p-2">{r.quantity ?? '—'}</td>
                    <td className="p-2">{r.unit_cost ?? '—'}</td>
                    <td className="p-2">{r.expiry_date ?? '—'}</td>
                    <td className="p-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs ${
                          r.decision === 'matched'
                            ? 'bg-emerald-50 text-emerald-700'
                            : r.decision === 'new'
                              ? 'bg-sky-50 text-sky-700'
                              : r.decision === 'ambiguous'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {r.decision}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {unmatchedCount > 0 && (
            <p role="alert" className="mt-3 text-sm text-amber-900">توجد {unmatchedCount} أصناف غير مطابقة. راجعها ثم أعد التحليل؛ لا تُنشأ مسودة جزئية.</p>
          )}
          {incompleteMatchedCount > 0 && (
            <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="alert">
              توجد {incompleteMatchedCount} أصناف مطابقة بدون كمية أو تكلفة موثوقة.
              لا ينشئ النظام قيماً افتراضية؛ صحح الصورة أو البيانات في مسار المراجعة قبل إنشاء المسودة.
            </p>
          )}
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="rounded-xl border border-gray-200 px-3 py-2 text-sm"
            >
              <option value="">اختر المورد…</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={warehouseId}
              onChange={(e) => setWarehouseId(e.target.value)}
              className="rounded-xl border border-gray-200 px-3 py-2 text-sm"
            >
              <option value="">اختر المستودع…</option>
              {(warehouses as Array<{ id: string; name: string }>).map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
            <label className="flex flex-col gap-1 text-sm text-gray-700">
              عملة أمر الشراء
              <select
                aria-label="عملة أمر الشراء"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as 'YER' | 'SAR' | 'USD')}
                className="rounded-xl border border-gray-200 px-3 py-2 text-sm"
              >
                <option value="" disabled>اختر عملة الفاتورة بعد مراجعة الصورة…</option>
                <option value="YER">ريال يمني (YER)</option>
                <option value="SAR">ريال سعودي (SAR)</option>
                <option value="USD">دولار أمريكي (USD)</option>
              </select>
            </label>
            <button
              type="button"
              onClick={() => draft.mutate()}
              disabled={!supplierId || !warehouseId || !currency || matchedCount === 0 || unmatchedCount > 0 || rowsLoading || incompleteMatchedCount > 0 || draft.isPending}
              className="flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {draft.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileCheck2 className="h-4 w-4" />
              )}
              إنشاء أمر شراء مسودة ({matchedCount})
            </button>
          </div>
        </section>
      )}
    </div>
  )
}
