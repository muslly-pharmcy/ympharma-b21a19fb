import { describe, expect, it } from 'vitest'
import type { Actor } from '@/lib/session.server'
import { requireModulePatientAdmin } from '@/lib/module-patient-access.server'

const actor = (orgRole: string): Actor => ({
  userId: 'user-a', organizationId: 'org-a', branchId: null,
  roles: [], orgRole, correlationId: 'test', ip: null, userAgent: null,
})

describe('admin patient module access', () => {
  it('rejects a pharmacist even when patient-read permission exists elsewhere', () => {
    expect(() => requireModulePatientAdmin(actor('pharmacist'))).toThrow('Missing required role: admin|owner')
  })

  it.each(['admin', 'owner'])('allows the %s role used by the admin screen', (role) => {
    expect(() => requireModulePatientAdmin(actor(role))).not.toThrow()
  })
})
