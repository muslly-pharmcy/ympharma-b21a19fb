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
const EMPTY: readonly SkillSuggestion[] = Object.freeze([])

export function createSkillSignalInbox(now: () => number = Date.now) {
  // Enum-derived keys only; fixed observation windows and bounded counts.
  const counts = new Map<string, { first: number; last: number; count: number }>()
  const subscribers = new Set<() => void>()
  let snapshot = EMPTY
  let lastTime: number | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  const notify = () => { for (const listener of subscribers) listener() }
  const cancelTimer = () => {
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
  }
  const prune = (time: number) => {
    if (!Number.isFinite(time) || (lastTime !== undefined && time < lastTime)) counts.clear()
    lastTime = Number.isFinite(time) ? time : undefined
    for (const [key, value] of counts) {
      if (time - value.first >= WINDOW_MS) counts.delete(key)
    }
    const fresh = snapshot.filter(({ draft }) => counts.has(draft.key))
    if (fresh.length === snapshot.length) return false
    snapshot = fresh.length ? Object.freeze(fresh) : EMPTY
    return true
  }
  const schedule = () => {
    cancelTimer()
    if (!subscribers.size || !counts.size || lastTime === undefined) return
    const expires = Math.min(...[...counts.values()].map(({ first }) => first + WINDOW_MS))
    timer = setTimeout(() => {
      timer = undefined
      if (prune(now())) notify()
      schedule()
    }, Math.max(1, expires - lastTime))
  }
  return {
    record(path: string | undefined, kind: string) {
      const time = now()
      const changed = prune(time)
      const signal = classifySkillSignal(typeof path === 'string' ? path.slice(0, 2048) : undefined, kind)
      const draft = signal && createProjectSkillDraft(signal)
      if (!draft || !Number.isFinite(time)) {
        if (changed) notify()
        schedule()
        return
      }
      const old = counts.get(draft.key)
      if (old && time - old.last < MIN_GAP_MS) {
        if (changed) notify()
        schedule()
        return
      }
      const count = Math.min((old?.count ?? 0) + 1, 1000)
      counts.delete(draft.key)
      counts.set(draft.key, { first: old?.first ?? time, last: time, count })
      if (counts.size > MAX_ENTRIES) {
        const oldest = counts.keys().next().value
        if (oldest !== undefined) counts.delete(oldest)
      }
      const next = snapshot.filter((item) => counts.has(item.draft.key) && item.draft.key !== draft.key)
      if (count >= 2) next.unshift(Object.freeze({ draft, occurrences: count }))
      if (changed || count >= 2 || next.length !== snapshot.length) {
        snapshot = next.length ? Object.freeze(next) : EMPTY
        notify()
      }
      schedule()
    },
    subscribe(listener: () => void) {
      subscribers.add(listener)
      if (prune(now())) notify()
      schedule()
      return () => { subscribers.delete(listener); if (!subscribers.size) cancelTimer() }
    },
    // useSyncExternalStore expects a pure, reference-stable getter. Only
    // record/subscribe/refresh/timer may prune and notify listeners.
    getSnapshot: () => snapshot,
    refresh() {
      if (prune(now())) notify()
      schedule()
    },
    reset() {
      cancelTimer()
      counts.clear()
      lastTime = undefined
      if (snapshot.length) {
        snapshot = EMPTY
        notify()
      }
    },
    getServerSnapshot: () => EMPTY,
  }
}

export const projectSkillSignalInbox = createSkillSignalInbox()
