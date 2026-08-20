import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Supabase Storage configuration. The publishable (anon) key is safe for
// browser code — never use the service_role key here.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

export const SUPABASE_URL = supabaseUrl;

export const SUPABASE_BUCKETS = {
  music: 'music',
  artwork: 'artwork',
  lofiMusic: 'lofi-music',
} as const;

let client: SupabaseClient | null = null;

/**
 * Lazily created, browser-safe Supabase client. Returns null when Supabase
 * is not configured (the app falls back to local/mock development behavior)
 * or when called during server-side rendering.
 */
export function getSupabase(): SupabaseClient | null {
  if (typeof window === 'undefined' || !isSupabaseConfigured || !supabaseUrl || !supabaseKey) {
    return null;
  }
  if (!client) {
    client = createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
  }
  return client;
}

let authPromise: Promise<string | null> | null = null;

/**
 * Ensures the client has an authenticated Supabase session so uploads pass
 * the auth-gated Storage policies. Uses anonymous sign-in (the same pattern
 * as Firebase anonymous auth) — enable "Anonymous sign-ins" in Supabase Auth.
 *
 * Returns the access token or null when authentication is unavailable.
 */
export async function ensureSupabaseAuth(): Promise<string | null> {
  if (typeof window === 'undefined' || !isSupabaseConfigured) return null;
  const supabase = getSupabase();
  if (!supabase) return null;

  const { data } = await supabase.auth.getSession();
  if (data.session?.access_token) return data.session.access_token;

  if (!authPromise) {
    authPromise = supabase.auth
      .signInAnonymously()
      .then(({ data, error }) => {
        if (error || !data.session) return null;
        return data.session.access_token;
      })
      .finally(() => {
        authPromise = null;
      });
  }

  return authPromise;
}