import { SUN_GUARDIAN_CONSTITUTION } from './core/constitution'
import { InnerMonologue, type MonologueContext } from './core/inner-monologue'
import { VolitionEngine } from './core/volition-engine'
import { EgoMemory } from './core/ego-memory'

// The historical actor type does not bind an authenticated organization,
// role or reviewed kernel prompt. It must not trigger model, tools, memory,
// simulated operations or a background scheduler.
interface Actor {
  id: string
  permissions?: string[]
  role?: string
}
interface AgentContext extends MonologueContext {
  correlationId?: string
}
interface AgentResponse {
  response: string
  confidence: number
  actions: unknown[]
  proactiveTasks?: unknown
}

const egoMemory = new EgoMemory()
const innerMonologue = new InnerMonologue(SUN_GUARDIAN_CONSTITUTION)
const volitionEngine = new VolitionEngine(innerMonologue, () => {
  // No unreviewed initiative is logged or dispatched.
})

export async function runSunGuardian(
  _actor: Actor,
  intent: string,
  _context: AgentContext,
): Promise<AgentResponse> {
  // Deterministic constitutional refusals stay available. No intent or
  // context is logged, echoed, learned or forwarded to an external service.
  const constitutionCheck = egoMemory.assertConstitution(intent)
  if (!constitutionCheck.allowed) {
    return {
      response: `🚫 ${constitutionCheck.reason}. يرجى تعديل طلبك.`,
      confidence: 1,
      actions: [],
    }
  }
  return {
    response: `مسار التنفيذ المخوّل غير متاح حاليًا. لم تُنفّذ أي عملية. يرجى الرجوع إلى الموظف المختص.\n\n— ${SUN_GUARDIAN_CONSTITUTION.name} 🤖`,
    confidence: 0,
    actions: [],
    proactiveTasks: volitionEngine.getErrorStats(),
  }
}

export { volitionEngine, egoMemory, innerMonologue }
