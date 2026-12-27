import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { AmbientBackdrop } from '@/shared/components/AmbientBackdrop'
import { WEBSITE_BRAND } from '@/shared/branding'

const spring = { type: 'spring', stiffness: 260, damping: 20 } as const

/** Meta-style glassmorphic hero with a live WebGL ambient backdrop. */
export function GlassHero({ search }: { search: ReactNode }) {
  const reduce = useReducedMotion()
  const hover = reduce ? undefined : { scale: 1.03 }
  const tap = reduce ? undefined : { scale: 0.96 }

  return (
    <section aria-labelledby="storefront-hero-title" className="musally-hero musally-hero-signature relative isolate overflow-hidden rounded-[2rem] border">
      <AmbientBackdrop className="musally-hero-motion" />

      <motion.div
        className="relative grid items-center gap-6 p-5 sm:p-7 md:grid-cols-[1.05fr_minmax(0,1fr)] md:gap-8 lg:p-10"
        initial={false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 110, damping: 20 }}
      >
        <div className="min-w-0 text-start">
            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <div className="musally-hero-lockup">
                <img src={WEBSITE_BRAND.glassLockup} alt="" width={559} height={379} className="h-full w-full object-contain" />
              </div>
              <p className="musally-kicker text-sm font-bold">صيدلية المصلي · عدن</p>
            </div>
            <h1 id="storefront-hero-title" className="musally-display musally-signature-title mt-4 font-bold leading-[1.1]">
              صحتك تبدأ من المصلي
            </h1>
            <p className="musally-copy mt-3 max-w-xl text-base leading-relaxed">
              تصفّح الأصناف واستفسر عن السعر والتوفر قبل الطلب.
            </p>
            {search}

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <motion.div whileHover={hover} whileTap={tap} transition={spring}>
                <Link
                  to="/shop"
                  search={{ page: 1 }}
                  className="musally-action musally-action-primary pulse-glow"
                >
                  تصفّح الأصناف
                </Link>
              </motion.div>

              <motion.div whileHover={hover} whileTap={tap} transition={spring}>
                <Link
                  to="/contact"
                  className="musally-action"
                >
                  اسأل الصيدلي
                </Link>
              </motion.div>

              <motion.div whileHover={hover} whileTap={tap} transition={spring}>
                <a
                  href="https://guide.muslly.com/" target="_blank" rel="noopener noreferrer"
                  className="musally-action"
                >
                  دليل الدواء اليمني
                </a>
              </motion.div>
              <motion.div whileHover={hover} whileTap={tap} transition={spring}>
                <Link to="/ai-chat" className="musally-action">
                  المساعد الصيدلاني
                </Link>
              </motion.div>
            </div>
        </div>
        <figure className="musally-hero-art musally-signature-art musally-symbol-panel aspect-[16/10] md:aspect-square">
          <img
            src={WEBSITE_BRAND.symbol}
            alt=""
            width={422}
            height={199}
            fetchPriority="high"
            className="musally-symbol-mark"
          />
          <figcaption className="musally-signature-title musally-symbol-caption font-bold leading-[1.1]">
            صيدلية{' '}<span className="musally-symbol-caption-accent">المصلي</span>
          </figcaption>
        </figure>
      </motion.div>
    </section>
  )
}

export default GlassHero
