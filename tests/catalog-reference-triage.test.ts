import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'

describe('offline catalogue reference review queue', () => {
  it('covers all candidates, keeps every row unverified and flags explicit form conflicts', () => {
    const report = JSON.parse(execFileSync(process.execPath, ['scripts/audit-catalog-reference-forms.mjs', '--rows'], { encoding: 'utf8' }))
    expect(report.candidates).toBe(report.queue.length)
    expect(Object.values(report.counts).reduce((sum: number, n) => sum + Number(n), 0)).toBe(report.candidates)
    expect(new Set(report.queue.map((row: { productId: string }) => row.productId)).size).toBe(report.candidates)
    expect(report.clinicalVerified).toBe(0)
    expect(report.queue.every((row: { clinicalVerified: boolean; decision: string }) => row.clinicalVerified === false && row.decision === 'hold_for_pharmacist')).toBe(true)
    expect(report.counts.explicit_text_conflict).toBeGreaterThan(0)
    expect(report.queue[0].category).toBe('explicit_text_conflict')
  })
})
