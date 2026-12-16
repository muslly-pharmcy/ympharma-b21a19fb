import { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Link } from '@tanstack/react-router'
import { Download, ExternalLink, Share, X } from 'lucide-react'
import { PUBLIC_SECTION_GROUPS } from '@/lib/public-sections'
import { useInstallPrompt } from '@/lib/pwa/install'

const itemClass =
  'flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-start text-sm font-medium text-gray-800 transition hover:bg-primary/10 hover:text-primary focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-primary dark:text-slate-100 dark:hover:bg-white/10 dark:hover:text-white dark:focus-visible:ring-gold'

/** Guest header button: a map of every public customer section. No sign-in. */
export function SectionsMenu() {
  const [open, setOpen] = useState(false)
  const [showIosSteps, setShowIosSteps] = useState(false)
  const { mode, promptInstall } = useInstallPrompt()
  const dir =
    open && typeof document !== 'undefined' && document.documentElement.dir === 'ltr'
      ? 'ltr'
      : 'rtl'

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          aria-label="أقسام الموقع"
          title="أقسام الموقع"
          className="inline-flex h-11 w-11 shrink-0 flex-col items-start justify-center gap-[5px] rounded-full border border-white/25 bg-slate-900/75 ps-[13px] text-white shadow-lg shadow-slate-900/20 backdrop-blur-md transition hover:bg-slate-900/90 focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-gold focus-visible:ring-offset-2 dark:border-white/30 dark:bg-white/15 dark:hover:bg-white/25"
        >
          <span aria-hidden className="block h-[3px] w-[18px] rounded-full bg-current" />
          <span aria-hidden className="block h-[3px] w-[11px] rounded-full bg-current" />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-slate-950/50 backdrop-blur-sm" />
        <Dialog.Content
          dir={dir}
          className="fixed inset-x-3 top-20 z-[61] mx-auto max-h-[calc(100dvh-6rem)] max-w-3xl overflow-y-auto rounded-3xl border border-primary/15 bg-white p-4 shadow-2xl focus:outline-hidden sm:p-6 dark:border-white/15 dark:bg-slate-900"
        >
          <div className="mb-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Dialog.Title className="text-lg font-bold text-gray-900 dark:text-white">
                أقسام الموقع
              </Dialog.Title>
              <Dialog.Description className="text-xs text-gray-600 dark:text-slate-300">
                كل الأقسام متاحة للتصفح دون حساب · Browse every section without an account
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="إغلاق أقسام الموقع"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-700 hover:bg-gray-100 focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-primary dark:text-slate-100 dark:hover:bg-white/10 dark:focus-visible:ring-gold"
              >
                <X aria-hidden className="h-5 w-5" />
              </button>
            </Dialog.Close>
          </div>

          <nav aria-label="أقسام الموقع" className="grid gap-4 sm:grid-cols-2">
            {PUBLIC_SECTION_GROUPS.map((group) => (
              <section key={group.id} aria-labelledby={`sections-${group.id}`}>
                <h3
                  id={`sections-${group.id}`}
                  className="mb-1 px-3 text-xs font-bold text-primary dark:text-emerald-300"
                >
                  {group.ar} <span className="font-normal opacity-80">· {group.en}</span>
                </h3>
                <ul>
                  {group.items.map((item) => (
                    <li key={item.kind === 'route' ? item.to : item.href}>
                      {item.kind === 'route' ? (
                        <Dialog.Close asChild>
                          <Link
                            to={item.to}
                            {...(item.to === '/shop' ? { search: { page: 1 } } : {})}
                            className={itemClass}
                          >
                            <span className="min-w-0 truncate">{item.ar}</span>
                            <span lang="en" dir="ltr" className="shrink-0 text-xs font-normal opacity-70">
                              {item.en}
                            </span>
                          </Link>
                        </Dialog.Close>
                      ) : (
                        <a href={item.href} target="_blank" rel="noopener noreferrer" className={itemClass}>
                          <span className="min-w-0">
                            <span className="block truncate">{item.ar}</span>
                            <span className="block text-xs font-normal opacity-80">{item.noteAr}</span>
                          </span>
                          <ExternalLink aria-hidden className="h-4 w-4 shrink-0" />
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </nav>

          {(mode === 'prompt' || mode === 'ios') && (
            <div className="mt-4 border-t border-gray-200 pt-3 dark:border-white/15">
              {mode === 'prompt' ? (
                <button type="button" onClick={promptInstall} className={itemClass}>
                  <span>ثبّت التطبيق</span>
                  <Download aria-hidden className="h-4 w-4 shrink-0" />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    aria-expanded={showIosSteps}
                    aria-controls="install-ios-steps"
                    onClick={() => setShowIosSteps((v) => !v)}
                    className={itemClass}
                  >
                    <span>ثبّت التطبيق</span>
                    <Share aria-hidden className="h-4 w-4 shrink-0" />
                  </button>
                  {showIosSteps && (
                    <p id="install-ios-steps" className="px-3 pb-1 text-xs leading-6 text-gray-700 dark:text-slate-200">
                      في متصفح Safari: اضغطي زر المشاركة، ثم اختاري «إضافة إلى الشاشة الرئيسية».
                    </p>
                  )}
                </>
              )}
              <p className="px-3 text-xs text-gray-600 dark:text-slate-300">
                اختياري. التصفح والاستفسار والطلبات تحتاج اتصالًا بالإنترنت.
              </p>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
