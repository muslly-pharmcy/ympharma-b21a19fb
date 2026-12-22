import { motion } from 'framer-motion'
import { PackageCheck } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { ProductInquiryLink } from './ProductInquiryLink'
import { listHealthBundles } from '@/lib/store-requests.functions'

type Bundle = {
  id: string
  slug: string
  title_ar: string
  description_ar: string | null
  items: Array<{ id: string; label_ar: string; quantity: number }>
}

/** Curated health bundles with direct guest inquiries. */
export function HealthBundles() {
  const bundlesFn = useServerFn(listHealthBundles)
  const { data } = useQuery({
    queryKey: ['storefront', 'bundles'],
    queryFn: () => bundlesFn(),
    staleTime: 10 * 60_000,
  })

  const bundles = (data ?? []) as unknown as Bundle[]
  if (!bundles.length) return null

  return (
    <section className="px-4 pb-8 sm:px-6 lg:px-8" id="bundles">
      <div className="mx-auto max-w-6xl">
        <h2 className="mb-3 text-lg font-bold text-foreground">باقات صحية</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {bundles.map((b, i) => (
            <motion.article
              key={b.id}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: Math.min(i, 4) * 0.05 }}
              className="glass-card flex flex-col gap-3 rounded-3xl border border-white/40 p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <PackageCheck className="h-5 w-5" />
                </span>
              </div>
              <div>
                <h3 className="text-base font-bold text-foreground">{b.title_ar}</h3>
                {b.description_ar && (
                  <p className="mt-1 text-xs leading-6 text-muted-foreground">{b.description_ar}</p>
                )}
              </div>
              <ul className="space-y-1 text-xs text-muted-foreground">
                {b.items.map((it) => (
                  <li key={it.id}>• {it.label_ar}</li>
                ))}
              </ul>
              <ProductInquiryLink productName={b.title_ar} />
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  )
}
