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
