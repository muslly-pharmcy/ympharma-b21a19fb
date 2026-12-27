import { createFileRoute, Link } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { CheckCircle2, Loader2, Send } from 'lucide-react'
import { submitMedicalRequest } from '@/lib/medical-requests.functions'
import { clearMedicalRequestId, getOrCreateMedicalRequestId } from '@/lib/medical-request-attempt'
import { PHARMACY } from '@/shared/branding'

export const Route = createFileRoute('/request')({
  head: () => ({
    meta: [
      { title: 'اطلب دواء أو استشارة — صيدلية المصلي' },
      {
        name: 'description',
        content:
          'أرسل طلب دواء أو حجز استشارة صيدلانية من صيدلية المصلي في عدن. يُراجع الفريق طلبك قبل تأكيد أي تفاصيل.',
      },
      { property: 'og:title', content: 'اطلب دواء أو استشارة — صيدلية المصلي' },
      { property: 'og:description', content: 'طلب دواء أو استشارة صيدلانية عبر الإنترنت.' },
      { property: 'og:url', content: 'https://muslly.com/request' },
    ],
    links: [{ rel: 'canonical', href: 'https://muslly.com/request' }],
  }),
  component: RequestPage,
})

function RequestPage() {
  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    request_type: 'medication' as 'medication' | 'consultation' | 'delivery' | 'other',
    note: '',
  })
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const attempt = useRef<string | null>(null)
  const inFlight = useRef(false)
  const [attemptId, setAttemptId] = useState<string | null>(null)
  const [previousAttemptId, setPreviousAttemptId] = useState<string | null>(null)
  const [confirmDifferent, setConfirmDifferent] = useState(false)
  const attemptStorage = () => {
    try { return window.sessionStorage } catch { return null }
  }

  const mut = useMutation({
    mutationFn: (payload: typeof form & { request_id: string }) => submitMedicalRequest({ data: payload }),
    retry: false,
    onSuccess: (receipt, variables) => {
      if (receipt.ok !== true || receipt.id !== variables.request_id) {
        setErrorMsg('تعذر تأكيد تسجيل الطلب. احتفظ برقم المتابعة وتواصل مع الصيدلية.')
        return
      }
      clearMedicalRequestId(attemptStorage(), receipt.id)
      attempt.current = null
    },
    onError: () => setErrorMsg('تعذر تأكيد تسجيل الطلب. يمكنك إعادة المحاولة بنفس رقم المتابعة أو التواصل مع الصيدلية.'),
    onSettled: () => { inFlight.current = false },
  })

  const submitted = mut.data?.ok === true && mut.data.id === attemptId

  return (
    <div dir="rtl" className="mx-auto max-w-2xl px-4 py-10">
      <div className="rounded-3xl border border-primary/15 bg-white/70 p-6 shadow-sm md:p-10">
        <h1 className="text-2xl font-black text-gray-900 md:text-3xl">
          اطلب دواء أو استشارة
        </h1>
        <p className="mt-2 text-sm text-gray-600">
          املأ النموذج ليُسجَّل طلبك لدى {PHARMACY.nameAr}. بعد المراجعة، قد يتواصل معك الفريق عبر واتساب أو الاتصال؛ لا يوجد وقت رد مضمون.
        </p>

        {submitted ? (
          <div className="mt-8 flex flex-col items-center gap-3 rounded-2xl bg-primary/10 p-8 text-center">
            <CheckCircle2 className="h-12 w-12 text-primary" />
            <h2 className="text-lg font-bold text-primary">تم تسجيل طلبك</h2>
            <p className="text-sm text-gray-700">
              رقم المتابعة: <b dir="ltr" className="break-all">{attemptId}</b>. احتفظ به عند التواصل. تسجيل الطلب لا يؤكد توفر الدواء أو موعد الرد.
            </p>
            <div className="mt-3 flex gap-2">
              <Link
                to="/"
                className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white"
              >
                العودة للرئيسية
              </Link>
              <a
                href={`https://wa.me/${PHARMACY.whatsapp.replace(/\D/g, '')}`}
                target="_blank"
                rel="noreferrer"
                className="rounded-xl border border-primary/30 px-4 py-2 text-sm font-semibold text-primary"
              >
                واتساب مباشر
              </a>
            </div>
          </div>
        ) : (
          <form
            className="mt-6 grid gap-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (inFlight.current) return
              setErrorMsg(null)
              setConfirmDifferent(false)
              try {
                const id = attempt.current ?? getOrCreateMedicalRequestId(attemptStorage(), () => crypto.randomUUID())
                attempt.current = id
                setAttemptId(id)
                inFlight.current = true
                mut.mutate({ ...form, request_id: id })
              } catch {
                inFlight.current = false
                setErrorMsg('تعذر تجهيز رقم متابعة آمن. حدّث الصفحة أو تواصل مع الصيدلية.')
              }
            }}
          >
            <label className="grid gap-1.5 text-sm">
              <span className="font-semibold text-gray-800">الاسم الكامل *</span>
              <input
                required
                minLength={2}
                maxLength={120}
                value={form.full_name}
                autoComplete="name"
                disabled={mut.isPending}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="rounded-xl border border-gray-300 bg-white px-3 py-2.5 focus:border-primary focus:outline-none"
                placeholder="مثال: محمد أحمد"
              />
            </label>

            <label className="grid gap-1.5 text-sm">
              <span className="font-semibold text-gray-800">رقم الهاتف / واتساب *</span>
              <input
                required
                minLength={5}
                maxLength={40}
                inputMode="tel"
                autoComplete="tel"
                disabled={mut.isPending}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="rounded-xl border border-gray-300 bg-white px-3 py-2.5 focus:border-primary focus:outline-none"
                placeholder="+967 777 000 000"
              />
            </label>

            <label className="grid gap-1.5 text-sm">
              <span className="font-semibold text-gray-800">نوع الطلب *</span>
              <select
                value={form.request_type}
                disabled={mut.isPending}
                onChange={(e) =>
                  setForm({ ...form, request_type: e.target.value as typeof form.request_type })
                }
                className="rounded-xl border border-gray-300 bg-white px-3 py-2.5 focus:border-primary focus:outline-none"
              >
                <option value="medication">طلب دواء</option>
                <option value="consultation">استشارة صيدلانية</option>
                <option value="delivery">توصيل طلب سابق</option>
                <option value="other">استفسار آخر</option>
              </select>
            </label>

            <label className="grid gap-1.5 text-sm">
              <span className="font-semibold text-gray-800">
                تفاصيل إضافية <span className="font-normal text-gray-500">(اختياري)</span>
                <span className="block text-xs text-gray-600">لا تكتب تشخيصًا أو جرعة أو بيانات مريض أو عنوانًا تفصيليًا هنا.</span>
              </span>
              <textarea
                rows={4}
                maxLength={500}
                value={form.note}
                disabled={mut.isPending}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                className="rounded-xl border border-gray-300 bg-white px-3 py-2.5 focus:border-primary focus:outline-none"
                placeholder="الغرض العام من الاستفسار أو المديرية فقط"
              />
            </label>

            {previousAttemptId && (
              <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                الطلب السابق قد يكون مسجلًا. احتفظ برقم متابعته: <b dir="ltr" className="break-all">{previousAttemptId}</b>. لا تُعد إرساله هنا.
              </p>
            )}
            {errorMsg && (
              <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                {errorMsg}
                {attemptId && <p className="mt-2">رقم المتابعة: <b dir="ltr" className="break-all">{attemptId}</b></p>}
                {attemptId && !mut.isPending && !confirmDifferent && (
                  <button type="button" onClick={() => setConfirmDifferent(true)} className="mt-2 min-h-11 font-semibold underline">
                    ابدأ طلبًا مختلفًا
                  </button>
                )}
                {attemptId && !mut.isPending && confirmDifferent && (
                  <div className="mt-3 space-y-2 rounded-lg border border-red-200 p-3">
                    <p>قد يكون الطلب السابق وصل بالفعل؛ لا تستخدم هذا الخيار لإعادة إرساله. احتفظ برقمه وتابع مع الصيدلية. اختره فقط لاستفسار آخر مختلف.</p>
                    <div className="flex flex-wrap gap-3">
                      <button type="button" className="min-h-11 rounded-lg border px-3 font-semibold" onClick={() => {
                        clearMedicalRequestId(attemptStorage(), attemptId)
                        setPreviousAttemptId(attemptId)
                        attempt.current = null
                        setAttemptId(null)
                        setForm({ full_name: '', phone: '', request_type: 'medication', note: '' })
                        setErrorMsg(null)
                        setConfirmDifferent(false)
                        mut.reset()
                      }}>تأكيد طلب مختلف</button>
                      <button type="button" className="min-h-11 px-3 underline" onClick={() => setConfirmDifferent(false)}>إلغاء</button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={mut.isPending}
              className="mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white shadow-md shadow-primary/20 transition hover:bg-primary/90 disabled:opacity-60"
            >
              {mut.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> جاري الإرسال...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" /> إرسال الطلب
                </>
              )}
            </button>
          </form>
        )}
      </div>

      <section className="mt-6 rounded-2xl border border-primary/15 bg-white p-5 text-right">
        <h2 className="text-lg font-bold text-gray-900">كيف يُراجع طلب الدواء؟</h2>
        <ol className="mt-3 list-decimal space-y-2 pr-5 text-sm leading-7 text-gray-700">
          <li>اكتب الغرض العام من الاستفسار دون إدخال وصفة أو بيانات صحية. يوضح لك الفريق قناة المتابعة المناسبة.</li>
          <li>يتواصل الفريق لمراجعة البيانات والتأكد من توفر الصنف والتفاصيل المطلوبة.</li>
          <li>عند الحاجة إلى وصفة طبية، تُراجع الوصفة قبل الموافقة على صرف الدواء.</li>
          <li>يُؤكّد السعر النهائي وخيارات التسليم قبل استكمال الطلب؛ الإرسال ليس شراءً نهائياً.</li>
        </ol>
        <p className="mt-3 text-xs leading-6 text-gray-600">
          هذه الخدمة مخصّصة للطلبات والاستفسارات غير الطارئة. عند وجود أعراض خطرة
          أو حالة إسعافية توجّه إلى أقرب مرفق طبي، ولا تنتظر الرد على النموذج.
        </p>
      </section>
    </div>
  )
}
