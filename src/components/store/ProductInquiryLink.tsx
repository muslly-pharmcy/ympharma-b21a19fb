import { MessageCircle } from 'lucide-react'
import { GUEST_INQUIRY_CONTACTS, guestInquiryUrl } from '@/lib/guest-inquiry'

/** A guest contact action only: it never creates a cart line or an order. */
export function ProductInquiryLink({ productName }: { productName: string }) {
  return (
    <div className="space-y-1">
    <a
      href={guestInquiryUrl([productName], undefined, 'primary')}
      aria-label={'اسأل عن السعر والتوفر: ' + productName + ' عبر واتساب، ' + GUEST_INQUIRY_CONTACTS.primary.labelAr}
      className="inline-flex min-h-11 w-full flex-wrap items-center justify-center gap-2 rounded-xl bg-emerald-700 px-3 text-center text-sm font-bold text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <MessageCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
      اسأل عن السعر والتوفر عبر واتساب
      <span className="text-xs">{GUEST_INQUIRY_CONTACTS.primary.labelAr}</span>
      <bdi className="text-xs">+{GUEST_INQUIRY_CONTACTS.primary.number}</bdi>
    </a>
    <a
      href={guestInquiryUrl([productName], undefined, 'secondary')}
      aria-label={'استفسار عن ' + productName + ' عبر واتساب، ' + GUEST_INQUIRY_CONTACTS.secondary.labelAr}
      className="flex min-h-11 w-full flex-wrap items-center justify-center gap-1 rounded-xl border border-emerald-700 px-2 text-center text-xs font-semibold text-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      واتساب · {GUEST_INQUIRY_CONTACTS.secondary.labelAr} <bdi>+{GUEST_INQUIRY_CONTACTS.secondary.number}</bdi>
    </a>
    <a href="/contact#contact-options" className="flex min-h-9 items-center justify-center text-center text-xs font-medium text-foreground underline underline-offset-2">
      لم يفتح واتساب؟ تواصل بطريقة أخرى
    </a>
    </div>
  )
}
