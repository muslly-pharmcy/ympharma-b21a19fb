import { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Link, useRouterState } from '@tanstack/react-router'
import { Download, Share, X } from 'lucide-react'
import almoslyLogo from '@/assets/almosly-logo-optimized.webp'
import { GlassLogo } from '@/shared/components/GlassLogo'
import {
  PUBLIC_SECTION_GROUPS,
  PUBLIC_SECTION_TILES,
  type PublicSection,
} from '@/lib/public-sections'
import { useInstallPrompt } from '@/lib/pwa/install'

const COPY = {
  ar: {
    trigger: 'أقسام الموقع',
    title: 'أقسام المصلي',
    subtitle: 'تصفّح بدون حساب',
    close: 'إغلاق الأقسام',
    whatsapp: 'واتساب يفتح مسودة على رقم الصيدلية المنشور، ولا يُرسل شيء تلقائيًا.',
    installGroup: 'التثبيت والمساعدة',
    install: 'ثبّت التطبيق',
    iosSteps: 'في متصفح Safari: اضغطي زر المشاركة، ثم اختاري «إضافة إلى الشاشة الرئيسية».',
    installNote: 'اختياري. التصفح والاستفسار والطلبات تحتاج اتصالًا بالإنترنت.',
  },
  en: {
    trigger: 'Site sections',
    title: 'Almosly sections',
    subtitle: 'Browse without an account',
    close: 'Close sections',
    whatsapp: 'WhatsApp opens a draft to the pharmacy’s published number. Nothing is sent automatically.',
    installGroup: 'Install and help',
    install: 'Install the app',
    iosSteps: 'In Safari: tap the Share button, then choose “Add to Home Screen”.',
    installNote: 'Optional. Browsing, inquiries and orders need an internet connection.',
  },
} as const

const focusRing =
  'focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-primary dark:focus-visible:ring-gold'
const tileClass = `flex min-h-[4.75rem] flex-col items-center justify-center gap-1.5 rounded-2xl bg-primary/10 px-1.5 py-2 text-center text-xs font-semibold leading-tight text-primary transition-colors hover:bg-primary/20 active:bg-primary/25 dark:bg-white/10 dark:text-emerald-100 dark:hover:bg-white/20 ${focusRing}`
const rowClass = `flex min-h-11 w-full items-center gap-2 rounded-xl px-2 py-1.5 text-start text-[13px] font-medium leading-tight text-gray-800 transition-colors hover:bg-primary/10 hover:text-primary dark:text-slate-100 dark:hover:bg-white/10 dark:hover:text-white ${focusRing}`
const groupTitle = 'mb-1 px-2 text-xs font-bold text-gray-500 dark:text-slate-400'

/** Guest header button: a compact map of every public customer section. No sign-in. */
export function SectionsMenu() {
  const [open, setOpen] = useState(false)
  const [showIosSteps, setShowIosSteps] = useState(false)
  const { mode, promptInstall } = useInstallPrompt()
  // The storefront's only locale switch today is `?lang=en`; Arabic is the default.
  const lang = useRouterState({
    select: (s) => ((s.location.search as Record<string, unknown>)['lang'] === 'en' ? 'en' : 'ar'),
  })
  const t = COPY[lang]

  const renderItem = (item: PublicSection, className: string, iconClass: string) => {
    const Icon = item.icon
    const body = (
      <>
        <Icon aria-hidden className={iconClass} />
        <span className="min-w-0">{item[lang]}</span>
      </>
    )
    return item.kind === 'route' ? (
      <Dialog.Close asChild>
        <Link
          to={item.to}
          {...(item.to === '/shop' ? { search: { page: 1 } } : {})}
          className={className}
        >
          {body}
        </Link>
      </Dialog.Close>
    ) : (
      <a href={item.href} target="_blank" rel="noopener noreferrer" className={className}>
        {body}
      </a>
    )
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen} modal={false}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          aria-label={t.trigger}
          title={t.trigger}
          className="inline-flex h-11 w-11 shrink-0 flex-col items-start justify-center gap-[5px] rounded-full border border-white/25 bg-slate-900/75 ps-[13px] text-white shadow-lg shadow-slate-900/20 backdrop-blur-md transition-colors hover:bg-slate-900/90 focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-gold focus-visible:ring-offset-2 dark:border-white/40 dark:bg-slate-950/85 dark:hover:bg-slate-950"
        >
          <span aria-hidden className="block h-[3px] w-[18px] rounded-full bg-current" />
          <span aria-hidden className="block h-[3px] w-[11px] rounded-full bg-current" />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        {/* Phones only: a quiet scrim behind the bottom sheet. Desktop has no backdrop. */}
        <div aria-hidden className="fixed inset-0 z-[60] bg-slate-950/35 sm:hidden" />
        {/* Positioned by the page direction so the panel sits under the trigger in RTL and LTR. */}
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[61] sm:inset-x-auto sm:bottom-auto sm:end-4 sm:top-[4.5rem] sm:w-[25.5rem]">
          <Dialog.Content
            dir={lang === 'en' ? 'ltr' : 'rtl'}
            lang={lang}
            className="pointer-events-auto flex max-h-[78dvh] flex-col overflow-hidden rounded-t-3xl border border-primary/15 bg-white shadow-2xl focus:outline-hidden motion-safe:animate-[sections-in_150ms_ease-out] sm:max-h-[calc(100dvh-5.5rem)] sm:rounded-3xl dark:border-white/15 dark:bg-slate-900"
          >
            <div className="flex shrink-0 items-center gap-3 border-b border-primary/10 px-4 py-3 dark:border-white/10">
              <GlassLogo src={almoslyLogo} alt="" className="h-9 w-9 rounded-full bg-white" />
              <div className="min-w-0 flex-1">
                <Dialog.Title className="truncate text-base font-bold text-gray-900 dark:text-white">
                  {t.title}
                </Dialog.Title>
                <Dialog.Description className="truncate text-xs text-gray-600 dark:text-slate-300">
                  {t.subtitle}
                </Dialog.Description>
              </div>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label={t.close}
                  className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-700 hover:bg-gray-100 dark:text-slate-100 dark:hover:bg-white/10 ${focusRing}`}
                >
                  <X aria-hidden className="h-5 w-5" />
                </button>
              </Dialog.Close>
            </div>

            <nav
              aria-label={t.trigger}
              className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-3 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
            >
              <div>
                <ul className="grid grid-cols-3 gap-2">
                  {PUBLIC_SECTION_TILES.map((item) => (
                    <li key={item.kind === 'route' ? item.to : item.href}>
                      {renderItem(item, tileClass, 'h-5 w-5 shrink-0')}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 px-2 text-[11px] leading-5 text-gray-600 dark:text-slate-300">
                  {t.whatsapp}
                </p>
              </div>

              {PUBLIC_SECTION_GROUPS.map((group) => (
                <section key={group.id} aria-labelledby={`sections-${group.id}`}>
                  <h3 id={`sections-${group.id}`} className={groupTitle}>
                    {group[lang]}
                  </h3>
                  <ul className="grid grid-cols-2 gap-x-1">
                    {group.items.map((item) => (
                      <li key={item.kind === 'route' ? item.to : item.href}>
                        {renderItem(
                          item,
                          rowClass,
                          'h-4 w-4 shrink-0 text-primary dark:text-emerald-300',
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}

              {(mode === 'prompt' || mode === 'ios') && (
                <section aria-labelledby="sections-install">
                  <h3 id="sections-install" className={groupTitle}>
                    {t.installGroup}
                  </h3>
                  {mode === 'prompt' ? (
                    <button type="button" onClick={promptInstall} className={rowClass}>
                      <Download aria-hidden className="h-4 w-4 shrink-0 text-primary dark:text-emerald-300" />
                      <span>{t.install}</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        aria-expanded={showIosSteps}
                        aria-controls="install-ios-steps"
                        onClick={() => setShowIosSteps((v) => !v)}
                        className={rowClass}
                      >
                        <Share aria-hidden className="h-4 w-4 shrink-0 text-primary dark:text-emerald-300" />
                        <span>{t.install}</span>
                      </button>
                      {showIosSteps && (
                        <p id="install-ios-steps" className="px-2 pb-1 text-xs leading-6 text-gray-700 dark:text-slate-200">
                          {t.iosSteps}
                        </p>
                      )}
                    </>
                  )}
                  <p className="px-2 text-[11px] leading-5 text-gray-600 dark:text-slate-300">
                    {t.installNote}
                  </p>
                </section>
              )}
            </nav>
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
