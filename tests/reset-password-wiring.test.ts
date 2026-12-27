import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
const read=(path:string)=>readFileSync(path,'utf8')
describe('recovery route integration',()=>{
 it('never authorizes using substring hash checks and guards the actual password write',()=>{
   const route=read('src/routes/reset-password.tsx')
   expect(route).not.toContain("hash.includes('access_token')")
   expect(route).toContain('passwordRecoveryGate.isCurrent')
   expect(route).toContain('passwordRecoveryGate.invalidate()')
 })
 it('captures callback before constructing the SDK and subscribes to recovery event early',()=>{
   const source=read('src/integrations/supabase/client.ts')
   expect(source).toContain('createPasswordRecoveryGate')
   expect(source.indexOf('createPasswordRecoveryGate(typeof window')).toBeLessThan(source.indexOf('const _supabase = createSupabaseClient()'))
   expect(source).toContain('onAuthStateChange((event, session) => passwordRecoveryGate.observe')
   const actual=read('src/lib/backend/client.ts')
   expect(actual).toContain('export const passwordRecoveryGate = createPasswordRecoveryGate')
   expect(actual).toContain('client.auth.onAuthStateChange((event, session) => passwordRecoveryGate.observe')
   expect(read('src/routes/reset-password.tsx')).toContain('getSupabaseClient()')
 })
})
