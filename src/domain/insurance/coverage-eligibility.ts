// Local stored coverage is advisory, never an insurer authorization.
type DateBound = string | null
type Provider = { organization_id: string; is_active: boolean }
type Plan = {
  id: string; organization_id: string; provider_id: string; code: string; name: string
  tier: string | null; copay_percent: number; coverage_percent: number; deductible: number
  effective_from: DateBound; effective_to: DateBound; is_active: boolean
  provider: Provider | null
}
export type CoverageRow = {
  id: string; organization_id: string; priority: string; policy_number: string; status: string
  valid_from: DateBound; valid_to: DateBound; plan: Plan | null
}

export function isDateOnly(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false
  const time = Date.parse(value)
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
}
function containsDate(from: DateBound, to: DateBound, date: string): boolean {
  return (from === null || (isDateOnly(from) && from <= date)) &&
    (to === null || (isDateOnly(to) && date <= to))
}
export function evaluateCoverage(rows: CoverageRow[], organizationId: string, onDate: string) {
  if (!isDateOnly(onDate)) throw new Error('Invalid coverage date')
  const matches = rows.filter((row) => row.organization_id === organizationId).map((row) => {
    const inDateRange = containsDate(row.valid_from, row.valid_to, onDate)
    const plan = row.plan
    // Service-role reads can bypass RLS. Never return a foreign plan/provider.
    const sameOrg = plan !== null && plan.organization_id === organizationId &&
      plan.provider?.organization_id === organizationId
    const eligible = row.status === 'active' && inDateRange && sameOrg &&
      plan.is_active === true && plan.provider?.is_active === true &&
      containsDate(plan.effective_from, plan.effective_to, onDate)
    let safePlan: Omit<Plan, 'provider'> | null = null
    if (sameOrg) {
      const { provider: _provider, ...fields } = plan
      safePlan = fields
    }
    return { id: row.id, priority: row.priority, policy_number: row.policy_number,
      inDateRange, eligible, plan: safePlan }
  })
  return { eligible: matches.some((match) => match.eligible), matches }
}
