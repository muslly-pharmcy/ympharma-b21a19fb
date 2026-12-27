import type { AuthChangeEvent, Session } from '@supabase/supabase-js'

export type RecoveryState = 'pending' | 'ready' | 'invalid'
type RecoverySession = Pick<Session, 'access_token' | 'expires_at'> & { user: Pick<Session['user'], 'id'> }

// This gate is local to the current callback page. The SDK validates a real
// recovery session before notifying subscribers and may clear the URL hash
// before the React route is hydrated. The fragment alone never authorizes.
export function createPasswordRecoveryGate(initialHref?: string) {
  let expected: string | null = null
  try {
    const url = new URL(initialHref ?? '')
    const hash = new URLSearchParams(url.hash.slice(1))
    if (url.pathname === '/reset-password' && hash.getAll('type').length === 1 &&
        hash.get('type') === 'recovery' && hash.getAll('access_token').length === 1 &&
        hash.getAll('refresh_token').length === 1 && hash.get('access_token') &&
        hash.get('refresh_token') && !hash.has('error') && !hash.has('error_code')) {
      expected = hash.get('access_token')
    }
  } catch { /* invalid or server-side URL */ }
  let state: RecoveryState = expected ? 'pending' : 'invalid'
  let accepted: { token: string, userId: string, expiresAt: number } | null = null
  const listeners = new Set<() => void>()
  function setState(next: RecoveryState) {
    if (state === next) return
    state = next
    for (const listener of listeners) listener()
  }
  function invalidate() {
    expected = null
    accepted = null
    setState('invalid')
  }
  function isCurrent(session: RecoverySession | null): boolean {
    return state === 'ready' && !!accepted && !!session &&
      Date.now() < accepted.expiresAt * 1000 &&
      session.user.id === accepted.userId && session.access_token === accepted.token
  }
  function observe(event: AuthChangeEvent, session: RecoverySession | null) {
    if (event === 'PASSWORD_RECOVERY' && state === 'pending') {
      if (!session || !expected || session.access_token !== expected ||
          !session.user.id || !session.expires_at || !Number.isFinite(session.expires_at) ||
          session.expires_at * 1000 <= Date.now()) {
        invalidate()
        return
      }
      accepted = { token: session.access_token, userId: session.user.id, expiresAt: session.expires_at }
      expected = null
      setState('ready')
    } else if (event === 'SIGNED_OUT' || (state === 'ready' && !isCurrent(session))) {
      invalidate()
    }
  }
  return { observe, invalidate, isCurrent, getState: () => state, subscribe(listener: () => void) {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  } }
}
