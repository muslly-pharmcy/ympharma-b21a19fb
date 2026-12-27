import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => {
    let validate = (raw: unknown): unknown => raw
    const chain = {
      middleware: () => chain,
      validator: (fn: typeof validate) => { validate = fn; return chain },
      handler: (stub: (args: unknown) => Promise<unknown>, original?: (args: { data: unknown; context: unknown }) => Promise<unknown>) => {
        const fn = original ?? stub
        const execute = (args: { data: unknown; context: unknown }) => fn({ ...args, data: validate(args.data) })
        return Object.assign(execute, { __executeServer: execute })
      },
    }
    return chain
  },
}))
vi.mock('@tanstack/react-start/server-rpc', () => ({ createServerRpc: (_meta: unknown, fn: unknown) => fn }))
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }))

import { startSeedanceVideo_createServerFn_handler as startHandler, pollSeedanceVideo_createServerFn_handler as pollHandler } from '@/lib/seedance.functions?tss-serverfn-split'

const userId = '00000000-0000-4000-8000-000000000001'
const jobId = 'synthetic-job-123'
const ownPath = userId + '/' + jobId + '.mp4'
const filterLog: Record<string, unknown>[] = []
type Row = { id: string; user_id: string; job_id: string; storage_path: string | null; status: string }
let rows: Row[]
let dbError: unknown
let signingError: unknown
const deniedFetch = vi.fn()
const insert = vi.fn()
const update = vi.fn()
const upload = vi.fn()
const sign = vi.fn()
const from = vi.fn()
const storageFrom = vi.fn()
const context = { userId, supabase: { from, storage: { from: storageFrom } } }
type Handler = (args: { data: unknown; context: typeof context }) => Promise<unknown>
const start = startHandler as unknown as Handler
const poll = pollHandler as unknown as Handler
const startData = { prompt: 'Synthetic video prompt only', aspectRatio: '9:16', seconds: 4 }
const row = (status: string, storage_path: string | null = null, owner = userId): Row => ({
  id: 'synthetic-row', user_id: owner, job_id: jobId, storage_path, status,
})
const check = () => poll({ data: { jobId }, context })

beforeEach(() => {
  vi.resetAllMocks()
  rows = []
  dbError = null
  signingError = null
  filterLog.length = 0
  deniedFetch.mockImplementation(() => { throw new Error('Unexpected paid provider call') })
  insert.mockImplementation(() => { throw new Error('Unexpected job insert') })
  update.mockImplementation(() => { throw new Error('Unexpected job update') })
  upload.mockImplementation(() => { throw new Error('Unexpected video upload') })
  sign.mockImplementation(async () => ({
    data: signingError ? null : { signedUrl: 'https://synthetic.invalid/stored-video' }, error: signingError,
  }))
  storageFrom.mockReturnValue({ createSignedUrl: sign, upload })
  from.mockImplementation((table: string) => {
    if (table !== 'seedance_generations') throw new Error('Unexpected table')
    const filters: Record<string, unknown> = {}
    const matching = () => rows.filter((r) => Object.entries(filters).every(([key, value]) => r[key as keyof Row] === value))
    const query = {
      select: () => query,
      eq: (key: string, value: unknown) => { filters[key] = value; return query },
      limit: async () => {
        filterLog.push(filters)
        return { data: dbError ? null : matching().slice(0, 1), error: dbError }
      },
      maybeSingle: async () => {
        filterLog.push(filters)
        return { data: dbError ? null : matching()[0] ?? null, error: dbError }
      },
      insert,
      update,
    }
    return query
  })
  vi.stubEnv('LOVABLE_API_KEY', 'synthetic-test-key')
  vi.stubGlobal('fetch', deniedFetch)
})
afterEach(() => {
  try {
    expect(deniedFetch).not.toHaveBeenCalled()
    expect(insert).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
    expect(upload).not.toHaveBeenCalled()
  } finally { vi.unstubAllGlobals(); vi.unstubAllEnvs() }
})

describe('direct paid video endpoints hold external calls while preserving local owned records', () => {
  it('refuses a new start without a known caller-owned saved job', async () => {
    rows = [row('in_progress', null, 'foreign-user')]
    await expect(start({ data: startData, context })).rejects.toThrow('بدء توليد فيديو جديد متوقف مؤقتًا')
    expect(filterLog).toEqual([{ user_id: userId, status: 'in_progress' }])
  })
  it('refuses a new start if the local job lookup failed', async () => {
    dbError = { message: 'synthetic DB failure' }
    await expect(start({ data: startData, context })).rejects.toThrow('تعذّر التحقق من المهام المحفوظة')
  })
  it('returns an existing caller-owned job reference without starting provider work', async () => {
    rows = [row('in_progress')]
    await expect(start({ data: startData, context })).resolves.toEqual({ jobId, alreadyRunning: true })
    expect(filterLog).toEqual([{ user_id: userId, status: 'in_progress' }])
  })
  it('holds a saved pending record without provider polling, content download or state update', async () => {
    rows = [row('in_progress')]
    await expect(check()).rejects.toThrow('متابعة توليد الفيديو الخارجية متوقفة مؤقتًا')
    expect(filterLog).toEqual([{ job_id: jobId, user_id: userId }])
    expect(sign).not.toHaveBeenCalled()
  })
  it('reports a saved failed job as failed without polling the provider', async () => {
    rows = [row('failed')]
    await expect(check()).resolves.toMatchObject({ status: 'failed', url: null })
    expect(sign).not.toHaveBeenCalled()
  })
  it('allows viewing only the recorded completed, exact caller-owned storage path', async () => {
    rows = [row('completed', ownPath)]
    await expect(check()).resolves.toEqual({ status: 'completed', url: 'https://synthetic.invalid/stored-video', error: null })
    expect(storageFrom).toHaveBeenCalledExactlyOnceWith('seedance-videos')
    expect(sign).toHaveBeenCalledExactlyOnceWith(ownPath, 3600)
  })
  it.each([['completed', 'foreign-user/' + jobId + '.mp4'], ['in_progress', ownPath], ['completed', null]])('holds local invalid/unconfirmed storage (%s, %s)', async (status, path) => {
    rows = [row(status, path)]
    await expect(check()).rejects.toThrow('متابعة توليد الفيديو الخارجية متوقفة مؤقتًا')
    expect(sign).not.toHaveBeenCalled()
  })
  it('denies another user’s known job ID without signing a path', async () => {
    rows = [row('completed', 'foreign-user/' + jobId + '.mp4', 'foreign-user')]
    await expect(check()).rejects.toThrow('لم يتم العثور على مهمة التوليد')
    expect(sign).not.toHaveBeenCalled()
  })
  it('does not claim a completed viewing result if local URL signing fails', async () => {
    rows = [row('completed', ownPath)]
    signingError = { message: 'synthetic signing failure' }
    await expect(check()).rejects.toThrow('تعذّر فتح النسخة المحلية المحفوظة')
  })
})
