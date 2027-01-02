import { createFileRoute } from '@tanstack/react-router'
import Storefront from '@/pages/Storefront'
import { PHARMACY_ADDRESS_SCHEMA, PHARMACY_GEO_SCHEMA, PHARMACY_ENTITY_ID } from '@/shared/pharmacy-location'
import { PHARMACY } from '@/shared/branding'
import { listProducts, listCategories } from '@/lib/catalog.functions'
import { loadStorefrontCatalog } from '@/lib/storefront-catalog-loader'

export const Route = createFileRoute('/')({
  loader: () => loadStorefrontCatalog(
    () => listProducts({ data: { page: 1, pageSize: 8 } }),
    () => listCategories(),
    { unavailableProducts: { items: [], total: 0, page: 1, pageSize: 8, unavailable: true } },
  ),
  head: () => ({
    meta: [
      { title: 'صيدلية المصلي — المنصورة، عدن | توصيل الأدوية' },
      {
        name: 'description',
        content:
          'تصفّح المنتجات، واسأل الصيدلي عن طريقة مراجعة الوصفة وتأكيد السعر وموعد التوصيل من صيدلية المصلي',
      },
      { property: 'og:title', content: 'صيدلية المصلي — دواؤك يصلك بثقة' },
      {
        property: 'og:description',
        content: 'صيدلية إلكترونية لتصفح المنتجات، مراجعة الوصفات، وطلب التوصيل داخل عدن.',
      },
      { property: 'og:type', content: 'website' },
      { property: 'og:url', content: 'https://muslly.com/' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
    links: [{ rel: 'canonical', href: 'https://muslly.com/' }],
    scripts: [
      {
        type: 'application/ld+json',
        children: JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'Pharmacy',
          '@id': PHARMACY_ENTITY_ID,
          name: PHARMACY.nameAr,
          alternateName: [PHARMACY.nameEn, 'AL-MOSALI Pharmacy', 'Al Musali Pharmacy'],
          description: PHARMACY.description,
          url: 'https://muslly.com/',
          telephone: PHARMACY.phone,
          email: PHARMACY.email,
          hasMap: PHARMACY.mapsUrl,
          address: PHARMACY_ADDRESS_SCHEMA,
          geo: PHARMACY_GEO_SCHEMA,
          image: 'https://muslly.com/icon-512.png',
          areaServed: { '@type': 'City', name: 'عدن' },
          openingHoursSpecification: [
            {
              '@type': 'OpeningHoursSpecification',
              dayOfWeek: [
                'Saturday',
                'Sunday',
                'Monday',
                'Tuesday',
                'Wednesday',
                'Thursday',
              ],
              opens: '08:00',
              closes: '23:00',
            },
            {
              '@type': 'OpeningHoursSpecification',
              dayOfWeek: 'Friday',
              opens: '16:00',
              closes: '23:00',
            },
          ],
        }),
      },
    ],
  }),
  component: StorefrontRoute,
})

function StorefrontRoute() {
  return <Storefront initial={Route.useLoaderData()} />
}
