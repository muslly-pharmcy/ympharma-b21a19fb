interface PageReply<T> {
  data: T[] | null
  error: { code?: string } | null
  count: number | null
}
// A successful range response is not a proof of zero products when its
// exact count is absent. Only a confirmed out-of-range response may be
// recovered by a second, count-only read using the identical filters.
export async function readPublicCatalogPage<T>(
  reply: PageReply<T>,
  from: number,
  pageSize: number,
  countOnly: () => PromiseLike<{ error: unknown; count: number | null }>,
): Promise<{ rows: T[]; total: number; unavailable?: true }> {
  const unavailable = { rows: [] as T[], total: 0, unavailable: true as const }
  const exact = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
  if (!Number.isSafeInteger(from) || from < 0 || !Number.isSafeInteger(pageSize) || pageSize < 1) return unavailable
  if (reply.error) {
    if (reply.error.code !== 'PGRST103' || from === 0) return unavailable
    try {
      const retry = await countOnly()
      if (retry.error || !exact(retry.count) || retry.count > from) return unavailable
      return { rows: [], total: retry.count }
    } catch {
      return unavailable
    }
  }
  if (!exact(reply.count) || !Array.isArray(reply.data) ||
      reply.data.length !== Math.max(0, Math.min(pageSize, reply.count - from))) return unavailable
  return { rows: reply.data, total: reply.count }
}
