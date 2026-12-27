import { Link } from '@tanstack/react-router'
import { BookOpen } from 'lucide-react'
import { PRODUCT_GUIDE_ANCHOR } from '@/lib/ai/product-guide-anchor'

export function ProductGuideLink({ productId, name, medicalCandidate = false }: { productId: string; name: string; medicalCandidate?: boolean }) {
  const label = medicalCandidate ? 'دليل الصنف' : 'معلومات الصنف'
  return (
    <Link
      to="/product/$productId"
      params={{ productId }}
      hash={PRODUCT_GUIDE_ANCHOR}
      aria-label={label + ': ' + name}
      className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-primary/20 px-2 text-center text-xs font-bold text-primary hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary dark:text-emerald-200"
    >
      <BookOpen aria-hidden="true" className="h-4 w-4 shrink-0" />
      {label}
    </Link>
  )
}
