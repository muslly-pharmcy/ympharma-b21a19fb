import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'
import { ProviderAdmissionRequired } from './ai/runtime/provider-admission-hold'

export const SOCIAL_PLATFORMS = ['tiktok', 'instagram', 'facebook', 'x'] as const
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number]

export interface SocialPost {
  platform: SocialPlatform
  caption: string
  hashtags: string[]
  cta: string
}

const input = z.object({
  topic: z.string().max(300).optional().nullable(),
  platforms: z.array(z.enum(SOCIAL_PLATFORMS)).min(1).max(4),
  tone: z.enum(['professional', 'friendly', 'urgent']).default('friendly'),
})

export interface GenerateSocialResult {
  ok: boolean
  posts: SocialPost[]
  error?: string
}

/** External generation is held before catalog lookup or provider access. */
export const generateSocialPosts = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) => input.parse(raw))
  .handler(async (): Promise<GenerateSocialResult> => ({
    ok: false,
    posts: [],
    error: new ProviderAdmissionRequired().message,
  }))
