import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';

const rawUrl = import.meta.env.VITE_SUPABASE_URL || '';
const rawKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '';

export const isSupabaseConfigured =
  Boolean(rawUrl && rawKey) &&
  !rawUrl.includes('your-project.supabase.co') &&
  !rawUrl.includes('placeholder.supabase.co') &&
  !rawKey.includes('your-supabase-');

const SUPABASE_URL = rawUrl || 'https://placeholder.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = rawKey || 'public-anon-key-placeholder';

function getSafeStorage(): Storage | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    window.localStorage.getItem('__wb_storage_probe__');
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: getSafeStorage(),
    persistSession: true,
    autoRefreshToken: true,
  },
});
