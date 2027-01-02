import { lazy, Suspense, useEffect, useId, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { MessageCircle, Bot, FileImage, X, Phone, ScanLine, Clock, Stethoscope, ClipboardList } from 'lucide-react'
import { PHARMACY } from '@/shared/branding'
import { GlassMenuGlyph } from '@/shared/components/GlassMenuGlyph'
const AiHealthBot = lazy(() => import('@/components/store/AiHealthBot').then((module) => ({ default: module.AiHealthBot })))
const PrescriptionUploadModal = lazy(() => import('@/components/store/PrescriptionUploadModal').then((module) => ({ default: module.PrescriptionUploadModal })))
const AiPrescriptionScanner = lazy(() => import('@/components/store/AiPrescriptionScanner').then((module) => ({ default: module.AiPrescriptionScanner })))
const EmergencyOrderModal = lazy(() => import('@/components/store/EmergencyOrderModal').then((module) => ({ default: module.EmergencyOrderModal })))


/**
 * Single consolidated speed-dial, anchored bottom-right, sitting above the
 * customer bottom nav. Replaces the old multi-button floating dock so the
 * mobile viewport never stacks overlapping floating controls.
 */
export function FloatingMenu() {
  const [open, setOpen] = useState(false)
  // The SSR button is visible before React can handle clicks. Do not accept
  // pointer or keyboard input until this instance is mounted.
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])
  const [botOpen, setBotOpen] = useState(false)
  const [rxOpen, setRxOpen] = useState(false)
  const [scanOpen, setScanOpen] = useState(false)
  const [sosOpen, setSosOpen] = useState(false)
  const reduce = useReducedMotion()
  const quickLinksId = useId()

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const items = [
    {
      key: 'wa',
      label: 'واتساب',
      Icon: MessageCircle,
      className: 'bg-[#25D366] text-white',
      href: `${PHARMACY.whatsappUrl}?text=${encodeURIComponent('مرحباً، أحتاج استشارة من صيدلية المصلي')}`,
    },
    {
      key: 'bot',
      label: 'المساعد الذكي',
      Icon: Bot,
      className: 'bg-primary text-primary-foreground',
      onClick: () => setBotOpen(true),
    },
    {
      key: 'health-tools',
      label: 'الأدوات الطبية',
      Icon: Stethoscope,
      className: 'bg-teal-700 text-white',
      href: '/tools',
    },
    {
      key: 'request',
      label: 'طلب دواء أو استشارة',
      Icon: ClipboardList,
      className: 'bg-emerald-800 text-white',
      href: '/request',
    },
    {
      key: 'rx',
      label: 'مراجعة الوصفة الطبية',
      Icon: FileImage,
      className: 'bg-white text-primary ring-1 ring-primary/20 dark:bg-slate-900',
      onClick: () => setRxOpen(true),
    },
    {
      key: 'scan',
      label: 'مراجعة الوصفات والتحاليل',
      Icon: ScanLine,
      className: 'bg-sky-600 text-white',
      onClick: () => setScanOpen(true),
    },
    {
      key: 'sos',
      label: 'استفسار دواء عاجل',
      Icon: Clock,
      className: 'bg-amber-700 text-white',
      onClick: () => setSosOpen(true),
    },
    {
      key: 'call',
      label: 'اتصال',
      Icon: Phone,
      className: 'bg-slate-900 text-white dark:bg-slate-700',
      href: `tel:${PHARMACY.phone.replace(/\s/g, '')}`,
    },
  ] as const

  return (
    <>
      <div
        dir="rtl"
        className="fixed bottom-24 right-4 z-40 flex flex-col items-end gap-2 md:bottom-6"
      >
        <div id={quickLinksId} role="group" aria-label="روابط الخدمات السريعة" className="max-h-[calc(100dvh-10rem)] space-y-2 overflow-y-auto overscroll-contain p-1 empty:hidden">
        <AnimatePresence>
          {open &&
            items.map((it, i) => {
              const content = (
                <>
                  <span className="rounded-lg bg-slate-900/85 px-2 py-1 text-[11px] font-bold text-white shadow-md backdrop-blur">
                    {it.label}
                  </span>
                  <span
                    className={`flex h-11 w-11 items-center justify-center rounded-2xl shadow-lg ${it.className}`}
                  >
                    <it.Icon className="h-5 w-5" />
                  </span>
                </>
              )
              const common = {
                key: it.key,
                initial: reduce ? undefined : { opacity: 0, y: 12, scale: 0.9 },
                animate: { opacity: 1, y: 0, scale: 1 },
                exit: reduce ? undefined : { opacity: 0, y: 12, scale: 0.9 },
                transition: { delay: reduce ? 0 : i * 0.04, type: 'spring' as const, stiffness: 320, damping: 22 },
                className: 'flex items-center gap-2',
                'aria-label': it.label,
              }
              return 'href' in it ? (
                <motion.a
                  {...common}
                  href={it.href}
                  target={it.href.startsWith('http') ? '_blank' : undefined}
                  rel="noopener noreferrer"
                  onClick={() => setOpen(false)}
                >
                  {content}
                </motion.a>
              ) : (
                <motion.button
                  {...common}
                  type="button"
                  onClick={() => {
                    it.onClick()
                    setOpen(false)
                  }}
                >
                  {content}
                </motion.button>
              )
            })}
        </AnimatePresence>
        </div>

        <motion.button
          type="button"
          disabled={!ready}
          aria-busy={!ready}
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls={quickLinksId}
          aria-label={open ? 'إغلاق قائمة الخدمات' : 'فتح قائمة الخدمات السريعة'}
          whileTap={!ready || reduce ? undefined : { scale: 0.92 }}
          className="musally-glass-menu h-14 w-14 rounded-full"
        >
          <motion.span animate={{ rotate: open ? 135 : 0 }} transition={{ type: 'spring', stiffness: 300, damping: 20 }}>
            {open ? <X aria-hidden="true" className="h-6 w-6" /> : <GlassMenuGlyph />}
          </motion.span>
        </motion.button>
      </div>

      <Suspense fallback={<p role="status" dir="rtl" className="fixed bottom-44 right-4 z-50 rounded-xl bg-slate-950 px-4 py-2 text-sm text-white">جارٍ فتح الخدمة…</p>}>
        {botOpen && <AiHealthBot onClose={() => setBotOpen(false)} />}
        {rxOpen && <PrescriptionUploadModal open onClose={() => setRxOpen(false)} />}
        {scanOpen && <AiPrescriptionScanner open onClose={() => setScanOpen(false)} />}
        {sosOpen && <EmergencyOrderModal open onClose={() => setSosOpen(false)} />}
      </Suspense>
    </>
  )
}

export default FloatingMenu
