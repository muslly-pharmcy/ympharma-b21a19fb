import { createProjectSkillDraft, type ProjectSkillDraft, type SkillArea, type SkillReason } from './project-skill-creator'

const routeAreas: readonly (readonly [RegExp, SkillArea])[] = [
  [/^\/(?:product|guides|tools|medical-directory|prescriptions|dispenses|doctors|patient-profile|patients|family-health|admin\/medication-inspector|admin\/prescriptions)(?:\/|$)/, 'medicine'],
  [/^\/(?:women-care|campaigns|promotions|marketing|seedance-studio)(?:\/|$)/, 'content'],
  [/^\/(?:orders|cart|checkout|request|delivery|delivery\/aden|contact|customers|control-tower\/whatsapp|loyalty|rewards|coupons)(?:\/|$)/, 'customer'],
  [/^\/(?:inventory-chat|admin-inventory|admin-reorder|purchase-orders|warehouses|suppliers)(?:\/|$)/, 'inventory'],
  [/^\/(?:search|shop|catalog|admin-image-queue|admin-storefront|store)(?:\/|$)/, 'catalog'],
  [/^\/(?:admin-excel-import|sbdma-import|purchasing|vision-lab)(?:\/|$)/, 'import'],
  [/^\/(?:insurance|finance|accounting)(?:\/|$)/, 'finance'],
  [/^\/(?:analytics|mission-control)(?:\/|$)/, 'executive'],
  [/^\/(?:auth|reset-password|control-tower\/audit)(?:\/|$)/, 'access'],
]

type Signal = { area: SkillArea; reason: SkillReason }
export type SkillSuggestion = { draft: ProjectSkillDraft; occurrences: number }

export function classifySkillSignal(path: string | undefined, kind: string): Signal | null {
  // Expected validation/auth/not-found failures should never open a draft automatically.
  const reason = kind === 'server' ? 'unknown_outcome' : kind === 'chunk' || kind === 'unknown' ? 'other' : null
  if (!reason) return null
  const clean = (path ?? '').split(/[?#]/, 1)[0] ?? ''
  const area = routeAreas.find(([rule]) => rule.test(clean))?.[1] ?? 'release'
  return { area, reason }
}

const WINDOW_MS = 5 * 60_000
const MIN_GAP_MS = 2000
const MAX_ENTRIES = 20
const EMPTY: readonly SkillSuggestion[] = []

export function createSkillSignalInbox(now: () => number = Date.now) {
  // Only enum-derived keys and counters in memory; never retain URL segments or error objects.
  const counts = new Map<string, { time: number; count: number }>()
  const subscribers = new Set<() => void>()
  let snapshot = EMPTY
  const notify = () => { for (const listener of subscribers) listener() }
  return {
    record(path: string | undefined, kind: string) {
      const signal = classifySkillSignal(path, kind)
      if (!signal) return
      const draft = createProjectSkillDraft(signal)
      if (!draft) return
      const time = now()
      for (const [key, value] of counts) {
        if (time - value.time > WINDOW_MS) counts.delete(key)
      }
      const fresh = snapshot.filter(({ draft: item }) => counts.has(item.key))
      const old = counts.get(draft.key)
      if (old && time - old.time < MIN_GAP_MS) return
      const count = (old?.count ?? 0) + 1
      counts.delete(draft.key)
      counts.set(draft.key, { time, count })
      if (counts.size > MAX_ENTRIES) {
        const oldest = counts.keys().next().value
        if (oldest !== undefined) counts.delete(oldest)
      }
      const next = fresh.filter((item) => counts.has(item.draft.key) && item.draft.key !== draft.key)
      if (count >= 2) next.unshift({ draft, occurrences: count })
      if (count >= 2 || next.length !== snapshot.length) {
        snapshot = next
        notify()
      }
    },
    subscribe(listener: () => void) {
      subscribers.add(listener)
      return () => { subscribers.delete(listener) }
    },
    getSnapshot: () => snapshot,
    reset() {
      counts.clear()
      if (snapshot.length) {
        snapshot = EMPTY
        notify()
      }
    },
    getServerSnapshot: () => EMPTY,
  }
}

export const projectSkillSignalInbox = createSkillSignalInbox()
