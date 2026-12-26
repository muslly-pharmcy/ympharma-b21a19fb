import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { motion } from 'framer-motion'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { toast } from 'sonner'
import { ShoppingCart, Loader2 } from 'lucide-react'
import { addToCart } from '@/lib/cart.functions'
import { useAuth } from '@/context/AuthContext'
import { addGuestLine } from '@/lib/guest-cart-store'
import { ProductImage } from './ProductImage'
import { ProductInquiryLink } from './ProductInquiryLink'
import { publicProductPresentation } from '@/lib/public-product-presentation'
import { ProductGuideLink } from './ProductGuideLink'

export interface StoreProduct {
  id: string
  name_ar?: string | null
  name_en?: string | null
  brand?: string | null
  generic_name?: string | null
  active_ingredients?: unknown
  manufacturer?: string | null
  dosage_form?: string | null
  strength?: string | null
  description_ar?: string | null
  category_id?: string | null
  image_url?: string | null
  primary_image_url?: string | null
  requires_prescription?: boolean | null
}

interface ProductCardProps {
  product: StoreProduct
  index?: number
  featured?: boolean
}

const cardVariants = {
  hidden: { opacity: 0, y: 22 },
  show: { opacity: 1, y: 0, transition: { type: 'spring' as const, stiffness: 140, damping: 20 } },
}

function catalogForm(p: StoreProduct): string {
  const form = p.dosage_form ?? ''
  const strength = p.strength ?? ''
  if (form || strength) return `${form} ${strength}`.trim()
  return 'اسأل الصيدلية عن تفاصيل الصنف'
}

export function ProductCard({ product, index = 0, featured = false }: ProductCardProps) {
  const [ripple, setRipple] = useState(0)
  const { isAuthenticated, isLoading: authLoading } = useAuth()
  const presentation = publicProductPresentation(product)
  const reviewOnly = presentation.reviewOnly
  const addFn = useServerFn(addToCart)
  const queryClient = useQueryClient()
  const name = product.name_ar ?? product.name_en ?? 'منتج'

  const mutation = useMutation({
    mutationFn: () => addFn({ data: { productId: product.id, quantity: 1 } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['cart'] })
      toast.success(`تمت إضافة ${name} إلى السلة 🛒`)
    },
    onError: (e: unknown) => {
      const msg = e instanceof Error ? e.message : 'تعذّر إضافة المنتج'
      toast.error(/unauthor|401/i.test(msg) ? 'سجّل الدخول لإتمام الطلب' : msg)
    },
  })

  return (
    <motion.article
      variants={cardVariants}
      whileHover={{ y: -6 }}
      transition={{ type: 'spring', stiffness: 300, damping: 22 }}
      dir="rtl"
      className={`group relative isolate flex flex-col overflow-hidden rounded-3xl border border-white/30 bg-white/80 shadow-md dark:bg-slate-900/80 md:shadow-2xl md:backdrop-blur-xl ${
        featured ? 'sm:col-span-2' : ''
      }`}
    >
      <Link
        to="/product/$productId"
        params={{ productId: product.id }}
        className="block"
        aria-label={name}
      >
        <div className="relative">
          <ProductImage
            product={product}
            alt={name}
            rounded="rounded-none"
            className="aspect-square w-full"
            priority={index < 2}
            approvedOnly
          />

          <span className="pointer-events-none absolute left-3 top-3 rounded-full border border-white/50 bg-white/80 px-2.5 py-1 text-[10px] font-bold text-emerald-700 shadow-sm backdrop-blur-md dark:bg-slate-900/70 dark:text-emerald-300">
            يُؤكّد التوفر عند الطلب
          </span>
        </div>
      </Link>

      <div className="flex flex-1 flex-col gap-1.5 p-3.5">
        <Link to="/product/$productId" params={{ productId: product.id }}>
          <h3 className="line-clamp-2 text-sm font-black leading-snug text-foreground">{name}</h3>
        </Link>

        <p className="line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
          {catalogForm(product)}
        </p>
        <ProductGuideLink productId={product.id} name={name} medicalCandidate={presentation.medicalCandidate} />

        {reviewOnly ? (
          <div className="mt-auto space-y-2 pt-2">
            <p className="rounded-lg bg-amber-50 px-2 py-2 text-xs font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">{presentation.notice}</p>
            <ProductInquiryLink productName={name} />
          </div>
        ) : (
          <div className="mt-auto flex items-center justify-between gap-2 pt-2">
            <span className="rounded-2xl border border-primary/20 bg-primary/10 px-3 py-1.5 text-sm font-black text-primary">
              اسأل عن السعر
            </span>

            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              disabled={authLoading || mutation.isPending || reviewOnly}
              onClick={() => {
                setRipple((r) => r + 1)
                if (isAuthenticated) mutation.mutate()
                else if (addGuestLine(product)) toast.success('أُضيف إلى قائمة تأكيد السعر والتوفر')
                else toast.error('تعذّرت الإضافة. تحقق من حدود القائمة.')
              }}
              aria-label={reviewOnly ? undefined : (isAuthenticated ? "إضافة " + name + " للسلة" : "إضافة " + name + " لقائمة التأكيد")}
              className="relative isolate overflow-hidden rounded-2xl bg-primary px-3 py-2 text-xs font-black text-primary-foreground shadow-lg shadow-primary/25 transition disabled:opacity-70"
            >
              {ripple > 0 && (
                <span
                  key={ripple}
                  className="ripple-out pointer-events-none absolute inset-0 -z-10 rounded-2xl bg-white"
                />
              )}
              {mutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <span className="flex items-center gap-1">
                  <ShoppingCart className="h-3.5 w-3.5" /> {reviewOnly ? 'يتطلب مراجعة' : isAuthenticated ? 'أضف للسلة' : 'أضف لقائمة التأكيد'}
                </span>
              )}
            </motion.button>
          </div>
        )}
      </div>
    </motion.article>
  )
}

export default ProductCard
