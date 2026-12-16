/** Supabase mutations can resolve with an error, or with no matching row. */
export function requireKernelWriteReceipt(
  result: { data: { id: string } | null; error: unknown },
  operation: 'run create' | 'run success' | 'run failure' | 'audit write',
  expectedId?: string,
): string {
  const id = result.data?.id
  if (result.error || !id || (expectedId !== undefined && id !== expectedId)) {
    throw new Error(`AIR ${operation} was not confirmed`)
  }
  return id
}
