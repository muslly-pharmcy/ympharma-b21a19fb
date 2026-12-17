import { lazy, Suspense, useState, type ReactNode } from 'react'
import { AnimatePresence } from 'framer-motion'
import { MessageSquareHeart } from 'lucide-react'
import Navbar from '@/shared/components/Navbar'
import { Footer } from '@/shared/components/Footer'
import { FloatingMenu } from '@/shared/components/FloatingMenu'
import { ExitIntentModal } from '@/shared/components/engage/ExitIntentModal'
import { ScrollDepthPrompt } from '@/shared/components/engage/ScrollDepthPrompt'
import { AuthenticityBadge } from '@/components/store/AuthenticityBadge'
import { SystemBanner } from '@/shared/components/SystemBanner'

const ChatWidget = lazy(() => import('@/shared/components/ChatWidget').then((module) => ({ default: module.ChatWidget })))

interface MainLayoutProps {
  children?: ReactNode
}

export default function MainLayout({ children }: MainLayoutProps) {
  const [chatOpen, setChatOpen] = useState(false)

  return (
    <div className="musally-shell min-h-screen flex flex-col safe-area-x safe-area-top">
      <Navbar />
      {/* pb keeps content clear of the mobile bottom nav + speed dial */}
      <main id="main-content" role="main" className="pt-16 pb-24 md:pb-0 flex-1">
        <SystemBanner />
        {children}
      </main>


      {/* Site-wide order safety strip. Supplier and cold-chain details must come from live data. */}
      <section dir="rtl" className="px-4 pb-8 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <AuthenticityBadge />
        </div>
      </section>

      <Footer />
      <FloatingMenu />

      {/* Engagement layer */}
      <ExitIntentModal />
      <ScrollDepthPrompt />

      <AnimatePresence>
        {chatOpen && (
          <Suspense fallback={<p role="status" dir="rtl" className="fixed bottom-24 left-4 z-50 rounded-xl bg-slate-950 px-4 py-2 text-sm text-white">جارٍ فتح المساعد…</p>}>
            <ChatWidget onClose={() => setChatOpen(false)} />
          </Suspense>
        )}
      </AnimatePresence>
      {!chatOpen && (
        <button
          type="button"
          onClick={() => setChatOpen(true)}
          aria-label="افتح المساعد الصحي الذكي"
          className="press-scale safe-area-bottom fixed bottom-24 left-4 z-40 musally-assistant flex h-12 min-w-12 items-center justify-center gap-2 rounded-2xl border px-3 shadow-lg backdrop-blur-xl md:bottom-6"
        >
          <MessageSquareHeart aria-hidden="true" className="h-5 w-5 shrink-0" />
          <span aria-hidden="true" className="hidden text-sm font-bold md:inline">مساعد المصلي</span>
        </button>
      )}
    </div>
  )
}
