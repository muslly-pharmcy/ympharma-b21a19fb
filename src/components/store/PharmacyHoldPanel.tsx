import { useEffect, useMemo, useRef, useState } from 'react'
import { Clock, RefreshCw, ShieldCheck, XCircle } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { supabase } from '@/integrations/supabase/client'
import { PUBLIC_BACKEND } from '../../../config/public-backend'
import {
  HOLD_FUNCTION,
  buildHoldItems,
  buildReserveBody,
  clearHoldMemo,
  ensureHoldRequestId,
  holdCartFingerprint,
  holdMemoKey,
  parseHeldReservation,
  parseHoldQuote,
  parseHoldStatus,
  quoteCanBeHeld,
  readHoldMemo,
  rememberHeldReservation,
  type HeldReservation,
  type HoldQuote,
  type HoldStatus,
} from '@/lib/store/pharmacy-hold'

type Row = {
  product_id: string
  quantity: number
  product?: { id?: string | null; status?: string | null; is_public?: boolean | null; name_ar?: string | null; requires_prescription?: boolean | null } | null
}
type Props = { userId: string; rows: readonly Row[]; cartReady: boolean }
type Phase = 'idle' | 'quoting' | 'reserving' | 'checking' | 'cancelling'
type Notice = { kind: 'error' | 'info'; text: string }
type Held = HeldReservation & { status: HoldStatus['status']; fresh: boolean }

const FALLBACK =
  'تعذّر الحجز المؤقت لهذه السلة الآن؛ قد يكون أحد الأصناف غير متوفر، أو غير مرتبط بمخزون الصيدلية، أو يحتاج وصفة. لم يُحجز شيء. يمكنك متابعة الاستفسار عبر واتساب.'
const SIGN_IN_AGAIN = 'انتهت جلسة الدخول. سجّل الدخول من جديد ثم أعد المحاولة. لم يُحجز شيء.'
const STATUS_LABEL: Record<HoldStatus['status'], string> = {
  held: 'محجوز مؤقتًا',
  cancelled: 'أُلغي الحجز',
  expired: 'انتهت مدة الحجز',
  unknown: 'حالة غير مؤكدة — تواصل مع الصيدلية',
}
const button =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50'

function formatWhen(iso: string): string {
  const time = Date.parse(iso)
  if (!Number.isFinite(time)) return '—'
  return new Intl.DateTimeFormat('ar', { dateStyle: 'medium', timeStyle: 'short' }).format(time)
}

export function PharmacyHoldPanel({ userId, rows, cartReady }: Props) {
  const { session } = useAuth()
  const memoKey = holdMemoKey(PUBLIC_BACKEND.projectId, userId)
  const items = useMemo(() => (cartReady ? buildHoldItems(rows) : null), [rows, cartReady])
  const fingerprint = items ? holdCartFingerprint(userId, items) : null
  const [quote, setQuote] = useState<{ fingerprint: string; value: HoldQuote } | null>(null)
  const [held, setHeld] = useState<Held | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [notice, setNotice] = useState<Notice | null>(null)
  const busy = useRef(false)

  // A hold made earlier by this user on this device stays reachable after reload.
  useEffect(() => {
    const saved = readHoldMemo(window.localStorage, memoKey)?.reservation
    if (saved) setHeld({ ...saved, status: 'held', fresh: false })
  }, [memoKey])

  // A quote answers one exact cart of one user; anything else makes it stale.
  const activeQuote = quote && quote.fingerprint === fingerprint ? quote.value : null
  const names = new Map(rows.map((row) => [row.product_id, row.product?.name_ar ?? 'صنف']))
  const signedIn = session?.user.id === userId

  async function call(body: Record<string, unknown>): Promise<{ data: unknown } | { failed: number | null }> {
    if (!signedIn) return { failed: 401 }
    try {
      const { data, error } = await supabase.functions.invoke(HOLD_FUNCTION, { body })
      if (!error) return { data }
      const context: unknown = (error as { context?: unknown }).context
      return { failed: context instanceof Response ? context.status : null }
    } catch {
      return { failed: null }
    }
  }

  async function run(next: Phase, work: () => Promise<void>) {
    if (busy.current) return
    busy.current = true
    setPhase(next)
    setNotice(null)
    try {
      await work()
    } finally {
      busy.current = false
      setPhase('idle')
    }
  }

  const fail = (status: number | null) =>
    setNotice({ kind: 'error', text: status === 401 ? SIGN_IN_AGAIN : FALLBACK })

  const requestQuote = () =>
    run('quoting', async () => {
      if (!items || !fingerprint) return
      setQuote(null)
      const result = await call({ action: 'quote', items })
      if ('failed' in result) return fail(result.failed)
      const parsed = parseHoldQuote(result.data, items)
      if (!parsed) return fail(null)
      setQuote({ fingerprint, value: parsed })
    })

  const confirmHold = () =>
    run('reserving', async () => {
      if (!items || !fingerprint || !activeQuote || !quoteCanBeHeld(activeQuote)) return
      const requestId = ensureHoldRequestId(window.localStorage, memoKey, fingerprint, () => crypto.randomUUID())
      const result = await call(buildReserveBody(items, activeQuote, requestId))
      if ('failed' in result) return fail(result.failed)
      const reservation = parseHeldReservation(result.data)
      if (!reservation) return fail(null)
      rememberHeldReservation(window.localStorage, memoKey, fingerprint, requestId, reservation)
      setQuote(null)
      setHeld({ ...reservation, status: 'held', fresh: true })
    })

  const applyStatus = (current: Held, status: HoldStatus) => {
    if (status.status === 'cancelled' || status.status === 'expired') clearHoldMemo(window.localStorage, memoKey)
    setHeld({ ...current, status: status.status, expiresAt: status.expiresAt ?? current.expiresAt, fresh: true })
  }

  const refreshStatus = () =>
    run('checking', async () => {
      if (!held) return
      const result = await call({ action: 'status', reservation_id: held.reservationId })
      const status = 'data' in result ? parseHoldStatus(result.data, held.reservationId) : null
      if (!status) {
        return setNotice({
          kind: 'error',
          text: 'failed' in result && result.failed === 401 ? SIGN_IN_AGAIN : 'تعذّر تحديث حالة الحجز. الحالة المعروضة هي آخر ما سُجّل على هذا الجهاز.',
        })
      }
      applyStatus(held, status)
    })

  const cancelHold = () =>
    run('cancelling', async () => {
      if (!held) return
      const result = await call({ action: 'cancel', reservation_id: held.reservationId })
      const status = 'data' in result ? parseHoldStatus(result.data, held.reservationId) : null
      if (!status || status.status !== 'cancelled') {
        return setNotice({
          kind: 'error',
          text: 'failed' in result && result.failed === 401 ? SIGN_IN_AGAIN : 'لم يتأكد إلغاء الحجز. حدّث الحالة أو تواصل مع الصيدلية.',
        })
      }
      applyStatus(held, status)
    })

  const working = phase !== 'idle'
  const holdOpen = held?.status === 'held' || held?.status === 'unknown'

  return (
    <section id="pharmacy-hold" aria-labelledby="pharmacy-hold-title" className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <h2 id="pharmacy-hold-title" className="flex items-center gap-2 text-lg font-bold">
        <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" /> حجز مؤقت من مخزون الصيدلية
      </h2>
      <p className="text-sm leading-6 text-muted-foreground">
        خيار اختياري: نحجز لك الكمية مؤقتًا إلى أن تؤكّد مع الصيدلية. الحجز ليس دفعًا ولا فاتورة ولا طلب شراء، ولا تُرسل أي رسالة تلقائيًا.
      </p>

      {held ? (
        <div className="space-y-3">
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
            <dt className="text-muted-foreground">رقم المرجع</dt>
            <dd className="break-all font-mono" dir="ltr">{held.reservationId}</dd>
            <dt className="text-muted-foreground">الحالة</dt>
            <dd className="font-semibold">
              {STATUS_LABEL[held.status]}
              {!held.fresh && <span className="font-normal text-muted-foreground"> (آخر حالة مسجّلة — حدّثها)</span>}
            </dd>
            <dt className="text-muted-foreground">ينتهي الحجز</dt>
            <dd className="flex items-center gap-1"><Clock className="h-4 w-4 shrink-0" aria-hidden="true" /> {formatWhen(held.expiresAt)}</dd>
          </dl>
          {held.status === 'held' && held.fresh && (
            <p className="text-sm">لم يُدفع شيء ولم تصدر فاتورة. أكّد السعر والاستلام مع الصيدلية قبل انتهاء المدة.</p>
          )}
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={refreshStatus} disabled={working} className={`${button} border border-border`}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" /> {phase === 'checking' ? 'جارٍ التحديث…' : 'تحديث حالة الحجز'}
            </button>
            {holdOpen ? (
              <button type="button" onClick={cancelHold} disabled={working} className={`${button} border border-destructive text-destructive`}>
                <XCircle className="h-4 w-4" aria-hidden="true" /> {phase === 'cancelling' ? 'جارٍ الإلغاء…' : 'إلغاء حجزي'}
              </button>
            ) : (
              <button type="button" onClick={() => { setHeld(null); setNotice(null) }} disabled={working} className={`${button} border border-border`}>
                حجز جديد
              </button>
            )}
          </div>
        </div>
      ) : !cartReady ? null : !items ? (
        <p className="text-sm">
          الحجز المؤقت غير متاح لهذه السلة: تشمل صنفًا يحتاج وصفة أو كمية غير صالحة. تابع بالاستفسار من الصيدلية.
        </p>
      ) : activeQuote ? (
        <div className="space-y-3">
          <ul className="space-y-1 text-sm">
            {activeQuote.lines.map((line) => (
              <li key={line.productId} className="flex flex-wrap gap-x-2">
                <span className="min-w-0 font-medium">{names.get(line.productId)}</span>
                <span className="text-muted-foreground">×{line.quantity}{line.unit ? ` ${line.unit}` : ''}</span>
                <span>{line.available === true ? 'متوفر للحجز' : line.available === false ? 'غير متوفر للحجز' : 'التوفر غير مؤكّد'}</span>
              </li>
            ))}
          </ul>
          {quoteCanBeHeld(activeQuote) ? (
            <>
              <p className="text-sm">بتأكيدك تُحجز هذه الكميات مؤقتًا فقط. لا دفع ولا فاتورة، والسعر يُؤكَّد من الصيدلية.</p>
              <button type="button" onClick={confirmHold} disabled={working} className={`${button} bg-primary text-primary-foreground`}>
                {phase === 'reserving' ? 'جارٍ الحجز…' : 'أؤكّد الحجز المؤقت'}
              </button>
            </>
          ) : (
            <p className="text-sm">{activeQuote.lines.some((line) => line.available === false)
              ? 'أحد الأصناف غير متوفر للحجز الآن. لم يُحجز شيء؛ تابع بالاستفسار عبر واتساب.'
              : 'لم يتأكد توفر جميع الأصناف للحجز. لم يُطلب حجز هذه الكميات؛ تابع بالاستفسار عبر واتساب.'}</p>
          )}
        </div>
      ) : (
        <button type="button" onClick={requestQuote} disabled={working || !signedIn} className={`${button} border border-primary text-primary`}>
          {phase === 'quoting' ? 'جارٍ التحقق من التوفر…' : 'تحقّق من التوفر للحجز المؤقت'}
        </button>
      )}

      {notice && (
        <p role={notice.kind === 'error' ? 'alert' : 'status'} className="rounded-xl bg-muted p-3 text-sm leading-6">{notice.text}</p>
      )}
    </section>
  )
}
