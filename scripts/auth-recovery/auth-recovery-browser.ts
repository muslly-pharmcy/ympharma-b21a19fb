import { createClient } from '@supabase/supabase-js'
import { createPasswordRecoveryGate } from '../../src/lib/auth/password-recovery-gate'

const origin = 'http://127.0.0.1:4175'
const key = 'synthetic-local-only'
if (location.origin !== origin) throw Error('Fixture must run on isolated localhost')
const recovery = createPasswordRecoveryGate(location.href)
const sb = createClient('http://127.0.0.1:9999', key, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: (input, init) => {
    const target = new URL(String(input))
    if (target.origin !== 'http://127.0.0.1:9999' || !target.pathname.startsWith('/auth/v1/')) {
      throw Error('Fixture request outside isolated auth service')
    }
    target.pathname = target.pathname.replace('/auth/v1/', '/')
    const headers = new Headers(init?.headers)
    headers.delete('apikey')
    if (headers.get('authorization') === 'Bearer ' + key) headers.delete('authorization')
    return fetch(target, { ...init, headers })
  } },
})
const status = document.querySelector<HTMLElement>('#status')!
const newPassword = document.querySelector<HTMLInputElement>('#password')!
const update = document.querySelector<HTMLButtonElement>('#update')!
const sync = () => {
  status.textContent = recovery.getState()
  update.disabled = recovery.getState() !== 'ready'
}
recovery.subscribe(sync)
sb.auth.onAuthStateChange((event, session) => recovery.observe(event, session))
sync()
document.querySelector<HTMLButtonElement>('#recover')!.onclick = async () => {
  const { error } = await sb.auth.resetPasswordForEmail('reset-fixture@example.test', {
    redirectTo: location.origin + '/reset-password',
  })
  status.textContent = error ? 'request-failed' : 'requested'
}
update.onclick = async () => {
  const result = await sb.auth.getSession()
  if (result.error || !recovery.isCurrent(result.data.session)) {
    status.textContent = 'invalid'
    return
  }
  const { error } = await sb.auth.updateUser({ password: newPassword.value })
  if (error) { status.textContent = 'update-failed'; return }
  recovery.invalidate()
  status.textContent = 'updated'
}
