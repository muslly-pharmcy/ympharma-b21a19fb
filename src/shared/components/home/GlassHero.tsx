import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { AmbientBackdrop } from '@/shared/components/AmbientBackdrop'
import heroVisual from '@/assets/musally-home-hero-2026.webp'

const spring = { type: 'spring', stiffness: 260, damping: 20 } as const

/** Meta-style glassmorphic hero with a live WebGL ambient backdrop. */
export function GlassHero({ search }: { search: ReactNode }) {
  const reduce = useReducedMotion()
  const hover = reduce ? undefined : { scale: 1.03 }
  const tap = reduce ? undefined : { scale: 0.96 }

  return (
    <section aria-labelledby="storefront-hero-title" className="musally-hero relative isolate overflow-hidden rounded-[2rem] border">
      <AmbientBackdrop />

      <motion.div
        className="relative grid items-center gap-5 p-4 sm:p-6 md:grid-cols-2 md:gap-8 md:p-8 lg:p-10"
        initial={false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 110, damping: 20 }}
      >
        <div className="order-2 min-w-0 text-start md:order-1">
            <p className="musally-kicker text-sm font-bold">صيدلية المصلي · عدن</p>
            <h1 id="storefront-hero-title" className="musally-display mt-2 text-4xl font-bold leading-[1.15] sm:text-5xl lg:text-6xl">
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
                <Link
                  to="/ai-chat"
                  className="musally-action"
                >
                  دليل الأدوية
                </Link>
              </motion.div>
            </div>
        </div>
        <figure className="musally-hero-art order-1 overflow-hidden rounded-3xl md:order-2">
          <img
            src={heroVisual}
            alt=""
            width={768}
            height={768}
            fetchPriority="high"
            className="aspect-[4/3] w-full object-cover md:aspect-square"
          />
        </figure>
      </motion.div>
    </section>
  )
}

export default GlassHero
