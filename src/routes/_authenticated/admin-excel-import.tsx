import { createFileRoute } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { FileUp, Loader2, CheckCircle2, XCircle, Download } from 'lucide-react'
type XLSXModule = typeof import('xlsx')
let _xlsx: XLSXModule | null = null
const loadXLSX = async (): Promise<XLSXModule> => {
  if (!_xlsx) _xlsx = await import('xlsx')
  return _xlsx
}
import { bulkImportExcel, type ExcelProductRow } from '@/lib/excel-import.functions'
import { mapExcelRow } from '@/lib/excel-row-mapping'
import { createExcelImportSelection, validateExcelImportFile } from '@/lib/excel-import-selection'
import { SHOP_SECTION_LABELS, isShopSectionSlug } from '@/lib/product-use-sections'
import { SHOP_SECTION_ORDER } from '@/lib/shop-sections'

export const Route = createFileRoute('/_authenticated/admin-excel-import')({
  head: () => ({
    meta: [
      { title: 'مراجعة استيراد Excel — لوحة التحكم' },
      { name: 'description', content: 'إدخال أصناف غير منشورة للمراجعة من Excel، دون تعديل المخزون والأسعار المعتمدة.' },
    ],
  }),
  component: AdminExcelImport,
  errorComponent: ({ error }) => (
    <div className="p-8 text-red-600" dir="rtl">فشل: {(error instanceof Error ? error.message : 'حدث خطأ غير متوقع')}</div>
  ),
  notFoundComponent: () => <div className="p-8" dir="rtl">غير موجود</div>,
})

type Result = Awaited<ReturnType<typeof bulkImportExcel>>

function AdminExcelImport() {
  const selection = useRef(createExcelImportSelection())
  const [isParsing, setIsParsing] = useState(false)
  const [rows, setRows] = useState<ExcelProductRow[]>([])
  const [fileName, setFileName] = useState<string | null>(null)
  const [parseError, setParseError] = useState<string | null>(null)
  const [result, setResult] = useState<Result | null>(null)

  const importMut = useMutation({
    mutationFn: async (payload: ExcelProductRow[]) => {
      // Bounded requests: no import exceeds the 500-row server limit.
      const aggregate: Result = {
        inserted: 0, updated: 0, skipped: 0, total: 0,
        errors: [], staged: true, deferredStockRows: 0,
      }
      for (let start = 0; start < payload.length; start += 200) {
        const part = await bulkImportExcel({ data: { rows: payload.slice(start, start + 200) } })
        aggregate.inserted += part.inserted
        aggregate.updated += part.updated
        aggregate.skipped += part.skipped
        aggregate.total += part.total
        aggregate.deferredStockRows += part.deferredStockRows
        aggregate.errors.push(...part.errors.slice(0, Math.max(0, 200 - aggregate.errors.length)))
      }
      return aggregate
    },
    onSuccess: setResult,
  })

  const sectioned = rows.filter((r) => r.category_slug).length
  const setSection = (index: number, slug: string) =>
    setRows((current) =>
      current.map((row, i) =>
        i === index ? { ...row, category_slug: isShopSectionSlug(slug) ? slug : null } : row,
      ),
    )

  const onFile = async (file: File) => {
    const token = selection.current.begin()
    setRows([])
    setParseError(null)
    setResult(null)
    importMut.reset()
    setFileName(file.name)
    setIsParsing(true)
    try {
      validateExcelImportFile(file)
      const XLSX = await loadXLSX()
      const buf = await file.arrayBuffer()
      if (!selection.current.isCurrent(token)) return
      const wb = XLSX.read(buf, { type: 'array' })
      const sheet = wb.Sheets[wb.SheetNames[0]]
      const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' })
      const mapped: ExcelProductRow[] = []
      let skipped = 0
      for (const r of json) {
        const n = mapExcelRow(r)
        if (n) mapped.push(n)
        else skipped++
      }
      if (!selection.current.isCurrent(token)) return
      setRows(mapped)
      if (mapped.length === 0) setParseError(`لم يتم التعرف على أي صف صالح (${skipped} صف مُتجاهل)`)
    } catch (e) {
      if (selection.current.isCurrent(token)) {
        setRows([])
        setParseError(e instanceof Error ? e.message : 'تعذرت قراءة الملف')
      }
    } finally {
      if (selection.current.isCurrent(token)) setIsParsing(false)
    }
  }

  const downloadTemplate = async () => {
    const XLSX = await loadXLSX()
    const ws = XLSX.utils.json_to_sheet([
      {
        store_code: 'DEMO-001',
        name_ar: 'باراسيتامول 500 ملغ',
        name_en: 'Paracetamol 500mg',
        brand: 'Panadol',
        manufacturer: 'GSK',
        barcode: '6221234567890',
        strength: '500mg',
        dosage_form: 'قرص',
        price: 250,
        qty: 100,
        category_slug: 'pain-fever',
      },
    ])
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'products')
    XLSX.writeFile(wb, 'excel-template.xlsx')
  }

  return (
    <div dir="rtl" className="mx-auto max-w-5xl space-y-6 p-6 pt-24">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold text-gray-900">إدخال أصناف Excel للمراجعة</h1>
        <p className="text-sm text-gray-600">
          ارفع ملف Excel لإضافة أصناف جديدة بحالة «بانتظار المراجعة» فقط. تُحفظ الأسعار والكميات كمقترحات ولا تُعتمد أو تُرحّل للمخزون. الأعمدة المدعومة:
          <code className="mx-1 rounded bg-gray-100 px-1 text-xs">
            store_code, name_ar, name_en, brand, manufacturer, barcode, strength, dosage_form,
            price, qty, category_slug
          </code>
          ويُقرأ تصدير نظام الصيدلية بعناوينه العربية (الكود، اسم الصنف، الرصيد) كما هو.
        </p>
      </header>

      <p role="note" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        الاستيراد لا ينشر أصنافًا ولا يحدّث أسعارًا رسمية أو أرصدة أو دفعات. مراجعة الصنف وتصنيف الوصفة والسعر والاستلام المخزني إجراءات مستقلة إلزامية.
      </p>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-90">
          <FileUp className="h-4 w-4" />
          اختر ملف .xlsx / .xls
          <input
            type="file"
            className="hidden"
            accept=".xlsx,.xls,.csv"
            disabled={importMut.isPending}
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f && !importMut.isPending) void onFile(f)
              e.target.value = ''
            }}
          />
        </label>
        <button
          onClick={downloadTemplate}
          className="inline-flex items-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
        >
          <Download className="h-4 w-4" /> حمّل قالب نموذجي
        </button>
        {fileName && <span className="text-sm text-gray-500">📄 {fileName}</span>}
      </div>

      {isParsing && <p role="status" className="text-sm text-muted-foreground">جارٍ قراءة الملف…</p>}

      {parseError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {parseError}
        </div>
      )}

      {importMut.isError && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800">
          تعذر إرسال إحدى دفعات المراجعة. ربما حُفظت دفعات سابقة بنجاح؛ أعد الإرسال بأمان، إذ تُتجاهل الأكواد الموجودة ولا يُنشأ مخزون.
        </div>
      )}

      {rows.length > 0 && !isParsing && !parseError && (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
            <div>
              <p className="text-sm text-gray-500">صفوف جاهزة للإرسال للمراجعة</p>
              <p className="text-2xl font-bold text-primary">{rows.length.toLocaleString('ar-EG')}</p>
              <p className="mt-1 text-xs text-gray-600" data-testid="section-summary">
                اقتُرح قسم حسب الاستخدام لـ {sectioned.toLocaleString('ar-EG')} صنف، و
                {(rows.length - sectioned).toLocaleString('ar-EG')} بلا قسم يحدده المراجع.
              </p>
            </div>
            <button
              disabled={importMut.isPending || isParsing || !!parseError}
              onClick={() => { if (!isParsing && !parseError) importMut.mutate(rows) }}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
            >
              {importMut.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> جارٍ إرسال أصناف المراجعة…
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" /> إرسال للمراجعة
                </>
              )}
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
            <table className="w-full text-right text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500">
                <tr>
                  <th className="p-3">الكود</th>
                  <th className="p-3">الاسم</th>
                  <th className="p-3">الماركة</th>
                  <th className="p-3">السعر</th>
                  <th className="p-3">الكمية</th>
                  <th className="p-3">القسم المقترح</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 20).map((r, i) => (
                  <tr key={i} className="border-t border-gray-100">
                    <td className="p-3 font-mono text-xs">{r.store_code}</td>
                    <td className="p-3">{r.name_ar}</td>
                    <td className="p-3">{r.brand ?? '—'}</td>
                    <td className="p-3">{r.price ?? '—'}</td>
                    <td className="p-3">{r.qty ?? '—'}</td>
                    <td className="p-3">
                      <select
                        aria-label={`قسم الصنف: ${r.name_ar}`}
                        value={r.category_slug ?? ''}
                        onChange={(e) => setSection(i, e.target.value)}
                        className="min-h-10 rounded-lg border border-gray-300 bg-white px-2 text-sm text-gray-900 focus-visible:outline-2 focus-visible:outline-primary"
                      >
                        <option value="">بدون قسم</option>
                        {SHOP_SECTION_ORDER.map((slug) => (
                          <option key={slug} value={slug}>{SHOP_SECTION_LABELS[slug]}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length > 20 && (
              <p className="p-3 text-center text-xs text-gray-500">
                … {(rows.length - 20).toLocaleString('ar-EG')} صف إضافي
              </p>
            )}
          </div>
        </div>
      )}

      {result && (
        <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-6">
          <div className="flex items-center gap-2 text-amber-900">
            <CheckCircle2 className="h-5 w-5" />
            <h2 className="text-lg font-bold">اكتمل إرسال الأصناف الجديدة للمراجعة</h2>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="إجمالي" value={result.total} />
            <Stat label="بانتظار المراجعة" value={result.inserted} />
            <Stat label="معدّل في الإنتاج" value={result.updated} />
            <Stat label="متجاوز أو مكرر" value={result.skipped} />
          </div>
          <p role="status" className="text-sm text-amber-900">
            {result.deferredStockRows} صف احتوى كميات مقترحة؛ لم تُرحّل أي كمية إلى المخزون. لا تُعتمد الأسعار أو الوصفات إلا بعد مراجعة منفصلة.
          </p>
          {result.errors.length > 0 && (
            <details className="rounded-xl bg-white p-4">
              <summary className="cursor-pointer text-sm font-semibold text-red-700">
                {result.errors.length} خطأ — عرض التفاصيل
              </summary>
              <ul className="mt-2 space-y-1 text-xs text-gray-700">
                {result.errors.map((e, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <XCircle className="mt-0.5 h-3 w-3 shrink-0 text-red-500" />
                    <span>
                      <b>{e.store_code}</b>: {e.error}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-white p-3 text-center">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="text-xl font-bold text-primary">{value.toLocaleString('ar-EG')}</p>
    </div>
  )
}
