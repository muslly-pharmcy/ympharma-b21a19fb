// Review-only explicit denial. There is deliberately no environment, browser
// payload or permissive default that can enable paid generation. Replacing
// this hold requires a reviewed server-only integration of the v3 reservation
// helper with an authenticated provider-specific reservation/usage contract.
export class ProviderAdmissionRequired extends Error {
  readonly code = 'provider_admission_required'
  constructor() {
    super('تشغيل الوكيل الخارجي غير متاح حتى اعتماد حجز الميزانية ومزوّد الخدمة. لم تُنفّذ أي عملية.')
    this.name = 'ProviderAdmissionRequired'
  }
}

// The reservation request may have committed even when its receipt was lost.
// No provider invocation is authorized and blind retry is unsafe.
export class BudgetReservationUnconfirmed extends Error {
  readonly code = 'budget_reservation_unconfirmed'
  constructor() {
    super('AIR budget reservation not confirmed')
    this.name = 'BudgetReservationUnconfirmed'
  }
}

// Unlike the pre-invocation hold, an uncertain settlement may be billable.
// Keep the reservation and require reconciliation before another invocation.
export class ProviderSettlementReviewRequired extends Error {
  readonly code = 'provider_settlement_review_required'
  constructor() {
    super('AIR provider settlement not confirmed')
    this.name = 'ProviderSettlementReviewRequired'
  }
}
