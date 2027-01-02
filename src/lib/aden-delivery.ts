import { PHARMACY_HOURS_LABEL_AR } from '../shared/pharmacy-contact'

// The physical pharmacy is open daily. Delivery hours and cutoff are not
// verified by that fact; the team confirms availability for each request.
export const ADEN_DELIVERY = { facilityHoursLabelAr: PHARMACY_HOURS_LABEL_AR, serviceCutoff: null, requestConfirmationRequired: true } as const
export const ADEN_DELIVERY_DISTRICTS = [
  { name: 'كريتر', note: 'تُؤكَّد التغطية مع الفريق' },
  { name: 'المعلا', note: 'توصيل يومي' },
  { name: 'خورمكسر', note: 'توصيل يومي' },
  { name: 'التواهي', note: 'توصيل يومي' },
  { name: 'الشيخ عثمان', note: 'توصيل يومي' },
  { name: 'المنصورة', note: 'موقع الصيدلية' },
  { name: 'دار سعد', note: 'توصيل يومي' },
  { name: 'البريقة', note: 'حسب توفر المندوب' },
] as const
