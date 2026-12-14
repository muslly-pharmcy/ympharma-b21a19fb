import { describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../src/integrations/supabase/types'
import { asImportClient } from '../src/lib/import-client-types'

describe('candidate import type boundary', () => {
  it('preserves the existing client rather than replacing its connection', () => {
    const client = { marker: 'selected-caller-client' } as unknown as SupabaseClient<Database>
    expect(asImportClient(client)).toBe(client)
  })
})