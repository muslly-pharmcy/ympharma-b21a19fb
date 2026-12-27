// Only the unpredictable attempt identifier is stored, never contact/health data.
const STORAGE_KEY = 'muslly-medical-inquiry-attempt-v1'
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
type AttemptStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function getOrCreateMedicalRequestId(
  storage: AttemptStorage | null,
  generate: () => string,
): string {
  try {
    const existing = storage?.getItem(STORAGE_KEY)
    if (existing && UUID_V4.test(existing)) return existing
  } catch { /* storage may be unavailable */ }
  const fresh = generate()
  if (!UUID_V4.test(fresh)) throw new Error('Unable to create a secure attempt identifier')
  try { storage?.setItem(STORAGE_KEY, fresh) } catch { /* caller keeps the in-memory id */ }
  return fresh
}

export function clearMedicalRequestId(storage: AttemptStorage | null, confirmedId: string): void {
  try {
    if (storage?.getItem(STORAGE_KEY) === confirmedId) storage.removeItem(STORAGE_KEY)
  } catch { /* storage may be unavailable */ }
}
