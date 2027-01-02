// Owner-confirmed storefront opening hours and landline, for the physical
// pharmacy in Mansoura. These are not delivery hours or a live availability guarantee.
export const PHARMACY_HOURS_LABEL_AR = 'على مدار 24 ساعة يوميًا'
export const PHARMACY_FACILITY_HOURS_AR = [
  { day: 'كل أيام الأسبوع', time: PHARMACY_HOURS_LABEL_AR },
] as const

// Google Search LocalBusiness convention for a location open 24 hours:
// https://developers.google.com/search/docs/appearance/structured-data/local-business
export const PHARMACY_OPENING_HOURS_SCHEMA = [
  {
    '@type': 'OpeningHoursSpecification',
    dayOfWeek: [
      'Saturday',
      'Sunday',
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
    ],
    opens: '00:00',
    closes: '23:59',
  },
] as const

const LANDLINE_E164 = '+9672358921'
export const PHARMACY_LANDLINE = {
  number: LANDLINE_E164,
  display: '+967 2 358 921',
  telUri: `tel:${LANDLINE_E164}`,
} as const

// Preserve the existing primary telephone in the Pharmacy entity. The
// additional landline is a separate published contact point, not WhatsApp.
export const PHARMACY_LANDLINE_SCHEMA = {
  '@type': 'ContactPoint',
  telephone: PHARMACY_LANDLINE.number,
  contactType: 'customer inquiries',
} as const
