import { describe, expect, it } from 'vitest'
import { createProjectSkillDraft, skillAreas, skillReasons } from '@/lib/ai/runtime/project-skill-creator'
import { agentSkillDirective } from '@/lib/ai/runtime/agent-skill-catalog'

describe('project Skill Creator draft boundary', () => {
  it('covers every known domain and issue without grant or execution', () => {
    const ids = new Set<string>()
    for (const area of Object.keys(skillAreas)) for (const reason of Object.keys(skillReasons)) {
      const draft = createProjectSkillDraft({ area, reason })
      expect(draft).toMatchObject({ addedCapabilities: [], state: 'draft_review_required', canExecute: false, canDeploy: false })
      expect(draft?.tests.length).toBeGreaterThan(1)
      if (!draft) throw new Error('Expected draft')
      ids.add(draft.key)
    }
    expect(ids.size).toBe(Object.keys(skillAreas).length * Object.keys(skillReasons).length)
  })

  it.each([null, {}, { area: '__proto__', reason: 'other' }, { area: 'medicine', reason: 'toString' }, { area: 'finance', reason: 'other', log: 'private' }])('rejects unclassified/extra input', (bad) => {
    expect(createProjectSkillDraft(bad)).toBeNull()
  })

  it('attaches domain-specific knowledge to the current profiles without new tools', () => {
    expect(agentSkillDirective('pharmacy_assistant')).toContain('مطابقة العبوة')
    expect(agentSkillDirective('inventory_analyst')).toContain('المتاح والمحجوز')
    expect(agentSkillDirective('executive_assistant')).toContain('مصدر كل مؤشر')
    expect(agentSkillDirective('customer_agent')).toContain('ملكية الطلب')
  })
})
