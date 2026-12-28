const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Hydrated cart product must match the requested ID and be explicitly non-restricted.
export function cartProductEligible(id: unknown, product: unknown): boolean {
  if (typeof id !== 'string' || !UUID.test(id) || !product || typeof product !== 'object' || Array.isArray(product)) return false
  const row = product as Record<string, unknown>
  return row.id === id && row.requires_prescription === false
}

export function publicCartProductEligible(id: unknown, product: unknown): boolean {
  if (!cartProductEligible(id, product)) return false
  const row = product as Record<string, unknown>
  return row.status === 'approved' && row.is_public === true
}

export function cartHydrationReady(state: { isSuccess?: unknown; isFetching?: unknown; isError?: unknown; fetchStatus?: unknown } | null | undefined): boolean {
  return state?.isSuccess === true && state.isFetching === false && state.isError === false && state.fetchStatus === 'idle'
}
