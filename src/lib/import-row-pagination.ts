/** Fetch every immutable analyzed row or fail; never report a truncated review as complete. */
export async function readCompleteImportRows<T extends { row_index: number }>(
  expected: number,
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  if (!Number.isInteger(expected) || expected < 1 || expected > 5000) throw new Error('Invalid import row count')
  const rows: T[] = []
  while (rows.length < expected) {
    const from = rows.length
    const to = Math.min(from + 499, expected - 1)
    const { data, error } = await fetchPage(from, to)
    if (error || !data || data.length !== to - from + 1) throw new Error('Incomplete import row page')
    for (const row of data) {
      if (row.row_index !== rows.length) throw new Error('Noncontiguous import rows')
      rows.push(row)
    }
  }
  const { data: extra, error } = await fetchPage(expected, expected)
  if (error || !extra || extra.length !== 0) throw new Error('Unexpected extra import rows')
  return rows
}
