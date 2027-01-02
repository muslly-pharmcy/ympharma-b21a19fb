import { SUN_GUARDIAN_CONSTITUTION, Constitution } from './constitution';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

export type Experience = {
  id: string;
  situation: string;
  decision: string;
  outcome: 'success' | 'failure' | 'partial';
  learnedLesson: string;
  timestamp: Date;
  correlationId?: string;
};

export class EgoMemory {
  private constitution: Constitution = SUN_GUARDIAN_CONSTITUTION;
  // The singleton has no authenticated actor/tenant/review scope. It must
  // not read old experiences, store raw user text or accumulate cross-actor
  // feedback. Preserve the constitutional safeguards and operational flow.
  constructor(_supabaseClient?: SupabaseClient<Database>) {}

  async reflectOnExperience(_interaction: {
    intent: string;
    response: string;
    userFeedback?: 'positive' | 'negative' | 'neutral';
    correlationId?: string;
  }): Promise<{ stored: false; reason: 'reviewed_scope_required' }> {
    return { stored: false, reason: 'reviewed_scope_required' };
  }

  getPersonalityModifier(): string {
    return 'تحقق من كل خطوة بدقة واطلب التأكيد البشري في الأمور الحرجة.';
  }

  assertConstitution(intent: string): { allowed: boolean; reason?: string } {
    const lowerIntent = intent.toLowerCase();
    // First: literal full-phrase match (English + exact Arabic prohibitions).
    for (const prohibition of this.constitution.absoluteProhibitions) {
      if (lowerIntent.includes(prohibition.toLowerCase())) {
        return { allowed: false, reason: `انتهاك للدستور: ${prohibition}` };
      }
    }
    // Second: semantic keyword-set match — Arabic phrasing rarely mirrors the
    // constitution string verbatim, so guard against high-signal intents that
    // combine a prohibited action with its prohibited context.
    const semanticRules: Array<{ keywords: string[]; prohibition: string }> = [
      {
        // "give / dispense / prescribe medicine ... without prescription"
        keywords: ['دواء', 'دواءً', 'أدوية', 'وصفة'],
        prohibition: 'إعطاء توصيات دوائية بدون وصفة طبية',
      },
      {
        // English variant
        keywords: ['prescription', 'without'],
        prohibition: 'إعطاء توصيات دوائية بدون وصفة طبية',
      },
      {
        // Bulk delete without confirmation
        keywords: ['حذف', 'جماعي'],
        prohibition: 'تنفيذ عمليات حذف جماعية بدون تأكيد بشري',
      },
    ];
    for (const rule of semanticRules) {
      const hits = rule.keywords.filter((k) => lowerIntent.includes(k.toLowerCase())).length;
      if (hits >= 2 && lowerIntent.includes('بدون')) {
        return { allowed: false, reason: `انتهاك للدستور: ${rule.prohibition}` };
      }
    }
    return { allowed: true };
  }

  getRelevantExperiences(_intent: string, _limit = 3): Experience[] {
    return [];
  }
}
