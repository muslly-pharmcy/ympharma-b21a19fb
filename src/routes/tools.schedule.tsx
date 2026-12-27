import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { CalendarClock, Plus, Trash2 } from 'lucide-react'
import { Reveal } from '@/shared/components/motion/Reveal'

export const Route = createFileRoute('/tools/schedule')({
  head: () => {
    const title = 'مخطط جدول الأدوية — صيدلية المصلي'
    const description = 'دوّن المواعيد التي حددها الطبيب أو الصيدلي بنفسك؛ لا تقترح الأداة جرعات أو فواصل ولا ترسل تنبيهات.'
    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:type', content: 'website' },
        { name: 'twitter:card', content: 'summary' },
      ],
      links: [{ rel: 'canonical', href: 'https://muslly.com/tools/schedule' }],
    }
  },
  component: SchedulePlanner,
})

type Reminder = { id: number; label: string; time: string; instructions: string }
const validTime = (v: string) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v)

function SchedulePlanner() {
  const [reminders, setReminders] = useState<Reminder[]>([])
  const [label, setLabel] = useState('')
  const [time, setTime] = useState('')
  const [instructions, setInstructions] = useState('')
  const [oldStoragePresent, setOldStoragePresent] = useState(false)
  const [storageError, setStorageError] = useState(false)
  useEffect(() => {
    // Never reinterpret generated legacy times as prescribed times.
    try { setOldStoragePresent(window.localStorage.getItem('ym_med_schedule_v1') !== null) } catch { /* storage disabled */ }
  }, [])
  const clearLegacy = () => {
    try {
      window.localStorage.removeItem('ym_med_schedule_v1')
      setOldStoragePresent(false)
      setStorageError(false)
    } catch { setStorageError(true) }
  }
  const add = () => {
    if (!label.trim() || !validTime(time)) return
    setReminders(prev => [...prev, { id: Math.max(0, ...prev.map(r => r.id)) + 1, label: label.trim(), time, instructions: instructions.trim() }])
    setLabel('')
    setTime('')
    setInstructions('')
  }

  return (
    <div dir="rtl" className="mx-auto max-w-3xl px-4 py-10">
      <Reveal className="mb-6 text-center">
        <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600"><CalendarClock className="h-6 w-6" aria-hidden /></span>
        <h1 className="text-fluid-title font-black text-gray-900">مخطط جدول الأدوية</h1>
        <p className="mt-2 text-sm leading-7 text-gray-600">
          انسخ مواعيد وتعليمات الوصفة المؤكدة إلى جدولك. لا تحسب الأداة مواعيد أو جرعات ولا ترسل تنبيهات أو تصدّر تقويمًا.
          يبقى الجدول الجديد في هذه الصفحة فقط ويفقد عند إعادة التحميل.
        </p>
      </Reveal>
      {oldStoragePresent && (
        <section role="alert" className="mb-4 rounded-xl bg-amber-50 p-4 text-sm leading-7 text-amber-900">
          توجد بيانات مخطط قديم على هذا المتصفح؛ لم نعرض مواعيده المحسوبة تلقائيًا.
          راجع الوصفة مع مختص وأدخل المواعيد المؤكدة فقط. يمكنك حذف النسخة القديمة من المتصفح.
          <button onClick={clearLegacy} className="mt-2 block rounded-xl border border-amber-200 px-4 py-2 font-semibold">حذف بيانات المخطط القديم</button>
          {storageError && <p>تعذر الحذف؛ يمكنك إزالة بيانات هذا الموقع من إعدادات المتصفح.</p>}
        </section>
      )}
      <div className="glass-card space-y-3 p-5">
        <label className="block text-sm font-semibold">
          اسم أو رمز الدواء
          <input value={label} onChange={e => setLabel(e.target.value)} maxLength={120} className="mt-1 block w-full rounded-xl border border-gray-200 p-3" />
        </label>
        <label className="block text-sm font-semibold">
          الموعد المحدد في الوصفة
          <input type="time" value={time} onChange={e => setTime(e.target.value)} className="mt-1 block w-full rounded-xl border border-gray-200 p-3" />
        </label>
        <label className="block text-sm font-semibold">
          تعليمات الوصفة كما وردت (اختياري)
          <input value={instructions} onChange={e => setInstructions(e.target.value)} maxLength={240} className="mt-1 block w-full rounded-xl border border-gray-200 p-3" />
        </label>
        <button onClick={add} disabled={!label.trim() || !validTime(time) || reminders.length >= 100} className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-bold text-white disabled:opacity-40"><Plus className="h-4 w-4" aria-hidden /> أضف الموعد المؤكد</button>
      </div>
      <section className="glass-card mt-5 p-5">
        <h2 className="font-bold">المواعيد التي أدخلتها</h2>
        {reminders.length === 0 && <p className="mt-2 text-sm text-gray-600">لا توجد مواعيد مدخلة.</p>}
        <ul className="mt-3 space-y-2">
          {[...reminders].sort((a,b) => a.time.localeCompare(b.time)).map(r => (
            <li key={r.id} className="flex items-center justify-between gap-2 rounded-xl bg-white/70 p-3">
              <span className="min-w-0 break-words text-sm"><span dir="ltr" className="font-semibold">{r.time}</span> · {r.label}{r.instructions ? ' · ' + r.instructions : ''}</span>
              <button aria-label={'حذف موعد ' + r.label} onClick={() => setReminders(prev => prev.filter(m => m.id !== r.id))}><Trash2 className="h-4 w-4 text-red-600" aria-hidden /></button>
            </li>
          ))}
        </ul>
        {reminders.length > 0 && <button onClick={() => setReminders([])} className="mt-3 rounded-xl border border-red-200 px-4 py-2 text-sm text-red-700">مسح كل المواعيد</button>}
      </section>
      <p className="mt-5 text-sm leading-7 text-gray-600">إذا لم تحدد الوصفة المواعيد بوضوح أو فاتك موعد، اسأل الطبيب أو الصيدلي ولا تغيّر الجرعة من تلقاء نفسك.</p>
      <Link to="/request" className="mt-3 inline-block rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white">تواصل مع الصيدلية</Link>
    </div>
  )
}
