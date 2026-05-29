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

  // Define a minimal WebSocket mock class to prevent Supabase's realtime client
  // from crashing in the Convex V8 isolate serverless environment (which lacks native WebSockets).
  class MockWebSocket {
    static CONNECTING = 0
    static OPEN = 1
    static CLOSING = 2
    static CLOSED = 3
    addEventListener() {}
    removeEventListener() {}
    close() {}
    send() {}
  }

  return createClient(url, key, {
    auth: {
      persistSession: false,
    },
    realtime: {
      WebSocket: MockWebSocket as any,
    },
  })
}
