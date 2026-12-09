import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Optional Supabase client.
 *
 * The journal is local-first: when the environment variables are missing the
 * client is `null` and every cloud feature stays hidden, so the app keeps
 * working without an account.
 */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(url && anonKey);

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!url || !anonKey) return null;

  if (!client) {
    client = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }

  return client;
}
