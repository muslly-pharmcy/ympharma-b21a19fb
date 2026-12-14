/** Encode one CSV cell and neutralize spreadsheet formulas in text values. */
export function csvCell(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  let text = value == null ? '' : String(value)
  // eslint-disable-next-line no-control-regex -- Detect formula markers even after leading ASCII controls.
  if (/^[\s\u0000-\u001f]*[=+\-@]/u.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

export function csvRow(values: readonly unknown[]): string {
  return values.map(csvCell).join(',')
}
