import { describe, expect, it, vi } from 'vitest'
import type { Json } from '../src/integrations/supabase/types'

const { getUser } = vi.hoisted(() => ({ getUser: vi.fn() }))
vi.mock('react', () => ({ useEffect: vi.fn() }))
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({}),
  useQuery: () => ({}),
  useMutation: (options: unknown) => options,
}))
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { getUser } } }))

import { useSystemSettings } from '../src/hooks/useSystemSettings'

describe('system settings database value', () => {
  it('rejects null before contacting the database', async () => {
    const mutation = useSystemSettings().updateSetting as unknown as {
      mutationFn: (input: { key: string; value: Json }) => Promise<void>
    }
    await expect(mutation.mutationFn({ key: 'whatsapp_enabled', value: null })).rejects.toThrow()
    expect(getUser).not.toHaveBeenCalled()
  })
})