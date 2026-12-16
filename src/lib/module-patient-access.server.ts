// Server-only role gate for the admin patient module. Kept out of
// modules.functions.ts so the browser bundle never pulls in session.server.
import { requireRole, type Actor } from './session.server'

export function requireModulePatientAdmin(actor: Actor) {
  requireRole(actor, ['admin', 'owner'])
}
