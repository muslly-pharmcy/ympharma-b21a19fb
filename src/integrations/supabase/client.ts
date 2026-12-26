import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';
import { brokeredPreviewStorage } from './previewAuthStorage';
import { createPasswordRecoveryGate } from '@/lib/auth/password-recovery-gate';

function isNewSupabaseApiKey(value: string): boolean {
  return value.startsWith('sb_publishable_') || value.startsWith('sb_secret_');
}

function createSupabaseFetch(supabaseKey: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(
      typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined,
    );
    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    }
    const authHeader = headers.get('Authorization');
    if (isNewSupabaseApiKey(supabaseKey) && authHeader) {
      const normalizedAuth = authHeader.trim().toLowerCase();
      if (normalizedAuth === `bearer ${supabaseKey.toLowerCase()}` || normalizedAuth.startsWith(`bearer ${supabaseKey}`)) {
        headers.delete('Authorization');
      }
    }
    headers.set('apikey', supabaseKey);
    return fetch(input, { ...init, headers });
  };
}

function createSupabaseClient() {
  const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;

  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    const missing = [
      ...(!SUPABASE_URL ? ['SUPABASE_URL'] : []),
      ...(!SUPABASE_PUBLISHABLE_KEY ? ['SUPABASE_PUBLISHABLE_KEY'] : []),
    ];
    throw new Error(`Missing Supabase env: ${missing.join(', ')}`);
  }

  return createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    global: { fetch: createSupabaseFetch(SUPABASE_PUBLISHABLE_KEY) },
    auth: { storage: brokeredPreviewStorage(), persistSession: true, autoRefreshToken: true }
  });
}

// Capture the callback before auth-js consumes and clears its fragment.
export const passwordRecoveryGate = createPasswordRecoveryGate(typeof window !== 'undefined' ? window.location.href : undefined);
const _supabase = createSupabaseClient();
if (typeof window !== 'undefined') {
  _supabase.auth.onAuthStateChange((event, session) => passwordRecoveryGate.observe(event, session));
}
export const supabase = _supabase;
export const getSupabaseClient = () => _supabase;
