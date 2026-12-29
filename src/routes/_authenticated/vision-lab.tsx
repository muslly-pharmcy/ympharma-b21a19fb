import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { Camera, FileText, Loader2, Sparkles, Package, AlertTriangle, CheckCircle2, Link as LinkIcon } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import {
  uploadProductImageByBarcode,
} from '@/lib/vision.functions'

export const Route = createFileRoute('/_authenticated/vision-lab')({
  head: () => ({
    meta: [
      { title: 'مختبر الرؤية الذكي — MUSLLY AI OS' },
      { name: 'description', content: 'تحليل الروشتات، فواتير الموردين، وربط صور المنتجات بالباركود.' },
    ],
  }),
  component: VisionLab,
  errorComponent: ({ error }) => (
    <div className="p-8 text-center text-red-600">فشل التحميل: {(error instanceof Error ? error.message : 'حدث خطأ غير متوقع')}</div>
  ),
  notFoundComponent: () => <div className="p-8 text-center">غير موجود</div>,
})

type Tab = 'prescription' | 'invoice' | 'media'

function VisionLab() {
  const [tab, setTab] = useState<Tab>('prescription')

  return (
    <div dir="rtl" className="min-h-screen bg-gradient-to-b from-slate-950 to-slate-900 text-slate-100 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex items-center gap-3">
          <Sparkles className="text-teal-400 w-8 h-8" />
          <div>
            <h1 className="text-2xl font-bold">مختبر الرؤية الذكي</h1>
            <p className="text-sm text-slate-400">
              مراجعة المستندات وربط صور المنتجات. التحليل الخارجي بالذكاء الاصطناعي غير متاح حاليًا.
            </p>
          </div>
        </header>

        <nav className="flex gap-2 border-b border-slate-800">
          {(
            [
              { key: 'prescription', label: 'تحليل روشتة', icon: FileText },
              { key: 'invoice', label: 'تحليل فاتورة مورد', icon: Camera },
              { key: 'media', label: 'ربط صور المنتجات', icon: LinkIcon },
            ] as const
          ).map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex items-center gap-2 px-4 py-2 border-b-2 transition ${
                tab === key
                  ? 'border-teal-400 text-teal-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </nav>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          {tab === 'prescription' && <PrescriptionPanel />}
          {tab === 'invoice' && <InvoicePanel />}
          {tab === 'media' && <MediaPanel />}
        </div>
      </div>
    </div>
  )
}

// Do not collect sensitive images for a known-unavailable external OCR.
function PrescriptionPanel() {
  return (
    <div role="status" className="rounded-lg bg-amber-950/40 p-4 text-amber-200 text-sm space-y-3">
      <p>القراءة الآلية للروشتات غير متاحة حاليًا. لم تُرسل أي صورة أو بيانات إلى مزوّد خارجي.</p>
      <p>يرجى مراجعة الروشتة مع الصيدلي المخوّل في المسار السريري الآمن.</p>
      <Link to="/prescriptions" className="text-teal-300 underline">مسار الوصفات الطبية</Link>
    </div>
  )
}

function InvoicePanel() {
  return (
    <div role="status" className="rounded-lg bg-amber-950/40 p-4 text-amber-200 text-sm space-y-3">
      <p>التحليل الخارجي للفواتير غير متاح حاليًا؛ لن تُنشأ وظيفة استيراد أو مسودة شراء تلقائيًا.</p>
      <Link to="/purchasing/scan-invoice" className="block text-teal-300 underline">الرفع الخاص وخيار المراجعة المحلية</Link>
      <Link to="/sbdma-import" className="block text-teal-300 underline">مراجعة الاستيرادات الموجودة</Link>
    </div>
  )
}

// ─── S4: MEDIA LINK PANEL ────────────────────────────────────────────────

function MediaPanel() {
  const upload = useServerFn(uploadProductImageByBarcode)
  const qc = useQueryClient()
  const [file, setFile] = useState<File | null>(null)
  const [barcode, setBarcode] = useState('')

  const mut = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('اختر ملف صورة')
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        throw new Error('اختر صورة JPEG أو PNG أو WebP')
      }
      if (file.size === 0 || file.size > 5 * 1024 * 1024) {
        throw new Error('حجم الصورة يجب أن يكون بين 1 بايت و5 ميغابايت')
      }
      let bc = barcode.trim()
      if (!bc) {
        // Derive barcode from filename: "6221234567890.jpg" → "6221234567890"
        bc = file.name.replace(/\.[^.]+$/, '').replace(/[^0-9]/g, '')
      }
      if (!bc) throw new Error('لم يتم العثور على باركود')
      const form = new FormData()
      form.set('barcode', bc)
      form.set('kind', 'primary')
      form.set('file', file)
      return upload({ data: form })
    },
    onSuccess: (result) => {
      if (!result.ok) return
      void qc.invalidateQueries({ queryKey: ['catalog'] })
      void qc.invalidateQueries({ queryKey: ['admin-inventory'] })
      void qc.invalidateQueries({ queryKey: ['storefront'] })
    },
  })

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-400">
        ارفع صورة المنتج — يتم ربطها تلقائيًا بالباركود. إذا سُميت الصورة برقم الباركود
        (مثلاً <code className="bg-slate-800 px-1 rounded">6221234567890.jpg</code>) فلا حاجة لإدخال الباركود يدويًا.
      </p>
      <p className="text-xs text-slate-400">JPEG أو PNG أو WebP، حتى 5 ميغابايت. تظهر الصورة للزوار بعد اعتمادها.</p>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <input
          type="text"
          placeholder="الباركود (اختياري إن كان اسم الملف = الباركود)"
          value={barcode}
          onChange={(e) => setBarcode(e.target.value)}
          className="px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm"
        />
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="text-sm text-slate-300"
        />
        <button
          disabled={!file || mut.isPending}
          onClick={() => mut.mutate()}
          className="bg-teal-600 hover:bg-teal-500 text-white px-5 py-2 rounded-xl font-bold flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {mut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Package className="w-4 h-4" />}
          رفع وربط
        </button>
      </div>

      {mut.error && (
        <div className="p-3 rounded-lg bg-red-950/50 text-red-300 text-sm flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" /> {(mut.error as Error).message}
        </div>
      )}

      {mut.data && mut.data.ok && (
        <div className="p-3 rounded-lg bg-emerald-950/40 text-emerald-200 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>
            تم رفع الصورة وربطها بالمنتج: {mut.data.product_name}
            {' · '}{mut.data.status === 'approved' ? 'الصورة معتمدة' : 'بانتظار المراجعة والاعتماد'}
          </span>
        </div>
      )}
      {mut.data && !mut.data.ok && (
        <div className="p-3 rounded-lg bg-amber-950/40 text-amber-200 text-sm">{mut.data.error}</div>
      )}
    </div>
  )
}
