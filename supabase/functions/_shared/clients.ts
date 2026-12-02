import { createClient } from '@supabase/supabase-js';

// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are injected into
// every Edge Function by Supabase, locally and hosted. Nothing to put in .env.
const url = Deno.env.get('SUPABASE_URL')!;

/** Bypasses RLS. Only used for the server-only SQL functions and deleting a user. */
export function serviceClient() {
  return createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Acts as an anonymous app user. Sign-up goes through this client (not the service
 * one) so it follows exactly the same path, and sends the same email, as a real device.
 */
export function anonClient() {
  return createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}