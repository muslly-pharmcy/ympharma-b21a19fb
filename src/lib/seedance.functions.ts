import { createServerFn } from '@tanstack/react-start'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'
import { z } from 'zod'

const BUCKET = 'seedance-videos'
const START_HELD = 'بدء توليد فيديو جديد متوقف مؤقتًا إلى حين اعتماد ضوابط التكلفة والتنفيذ.'
const POLL_HELD = 'متابعة توليد الفيديو الخارجية متوقفة مؤقتًا. لم تُحذف المهمة المحفوظة ولم تتم إعادة إرسالها.'
const JobId = z.string().min(3).max(120).regex(/^[A-Za-z0-9_.-]+$/)

const StartInput = z.object({
  prompt: z.string().min(10).max(4000),
  aspectRatio: z.enum(['9:16', '16:9']),
  seconds: z.union([z.literal(4), z.literal(6), z.literal(8)]),
})

const PollInput = z.object({ jobId: JobId })

type SavedVideoReference = { jobId: string; alreadyRunning: true }
type SavedVideoStatus =
  | { status: 'completed'; url: string; error: null }
  | { status: 'failed'; url: null; error: string }

export const startSeedanceVideo = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => StartInput.parse(input))
  .handler(async ({ context }): Promise<SavedVideoReference> => {
    const { supabase, userId } = context
    // Legacy clients may ask to resume a saved record. Never create new jobs,
    // contact the provider, debit a budget, or insert a generation.
    const { data: running, error } = await supabase
      .from('seedance_generations')
      .select('job_id')
      .eq('user_id', userId)
      .eq('status', 'in_progress')
      .limit(1)
    if (error || !Array.isArray(running)) throw new Error('تعذّر التحقق من المهام المحفوظة.')
    if (running.length === 1) {
      const job = JobId.safeParse(running[0]?.job_id)
      if (job.success) return { jobId: job.data, alreadyRunning: true }
    }
    throw new Error(START_HELD)
  })

export const pollSeedanceVideo = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => PollInput.parse(input))
  .handler(async ({ data, context }): Promise<SavedVideoStatus> => {
    const { supabase, userId } = context
    const { data: row, error } = await supabase
      .from('seedance_generations')
      .select('id, storage_path, status')
      .eq('job_id', data.jobId)
      .eq('user_id', userId)
      .maybeSingle()

    if (error) throw new Error('تعذّر التحقق من المهمة المحفوظة.')
    if (!row) throw new Error('لم يتم العثور على مهمة التوليد.')

    // Only an exact, caller-owned, locally completed object may be viewed.
    // Never poll/download the provider, upload content, update/delete records,
    // or retry unconfirmed generation. Throw on hold so older clients stop polling.
    if (row.status === 'failed') {
      return { status: 'failed', url: null, error: 'سجل المهمة المحفوظ يشير إلى فشل التوليد.' }
    }
    const expectedPath = `${userId}/${data.jobId}.mp4`
    if (row.status !== 'completed' || row.storage_path !== expectedPath) throw new Error(POLL_HELD)

    const { data: signed, error: signError } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(expectedPath, 3600)
    if (signError || !signed?.signedUrl) throw new Error('تعذّر فتح النسخة المحلية المحفوظة.')
    return { status: 'completed', url: signed.signedUrl, error: null }
  })
