import { createClient } from '@supabase/supabase-js'

// This client is server-side only — never import in browser components
export function getSupabaseClient() {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !key) {
    throw new Error(
      'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment'
    )
  }

  return createClient(url, key)
}
