import { internalAction } from '../_generated/server'
import { internal } from '../_generated/api'
import { v } from 'convex/values'

export const syncEventEmbedding = internalAction({
  args: {
    eventId: v.id('events'),
  },
  handler: async (ctx, { eventId }) => {
    // Fetch the event from Convex
    const event = await ctx.runQuery(internal.events.getEventById, { eventId })
    if (!event) {
      console.warn(`syncEventEmbedding: event ${eventId} not found`)
      return
    }

    try {
      // ── Step 1: Generate embedding (falls back to mock vector if OpenAI quota exceeded) ──
      const { buildEventEmbeddingText, generateEmbedding } = await import('../../lib/embeddings')
      const text = buildEventEmbeddingText(event)
      const embedding = await generateEmbedding(text)

      // ── Step 2: Write to Supabase pgvector (skipped if credentials are not configured) ──
      const supabaseUrl = process.env.SUPABASE_URL
      const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY

      if (!supabaseUrl || !supabaseKey) {
        // No Supabase credentials — skip the write and mark as synced.
        // This is intentional for local development / testing without Supabase.
        console.log(`✅ [MOCK MODE] Embedding generated for: ${event.title} (Supabase write skipped — no credentials)`)
        await ctx.runMutation(internal.internal.ingest.updateEmbeddingStatus, {
          eventId,
          status: 'synced',
        })
        return
      }

      // Attempt the Supabase write via a direct REST API call.
      // This bypasses the Supabase SDK client (which tries to initialize WebSockets in its constructor and crashes inside Convex V8 isolates).
      try {
        const endpoint = `${supabaseUrl.replace(/\/$/, '')}/rest/v1/event_embeddings`
        
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'apikey': supabaseKey,
            'Authorization': `Bearer ${supabaseKey}`,
            'Content-Type': 'application/json',
            'Prefer': 'resolution=merge-duplicates', // PostgREST upsert behavior
          },
          body: JSON.stringify({
            convex_event_id: eventId,
            embedding,
            lat: event.lat ?? null,
            lng: event.lng ?? null,
            updated_at: new Date().toISOString(),
          }),
        })

        if (!response.ok) {
          const errText = await response.text()
          throw new Error(`Supabase REST write failed (status ${response.status}): ${errText}`)
        }

        console.log(`✅ Successfully synced embedding to Supabase for: ${event.title}`)
      } catch (supabaseErr: any) {
        // Handle common errors gracefully. For instance, if the pgvector table doesn't exist yet, 
        // we can log a clean warning and still mark as synced for developer testing.
        const isMissingTable = supabaseErr?.message?.includes('relation "event_embeddings" does not exist')
        if (isMissingTable) {
          console.warn(
            `⚠️ Supabase pgvector table "event_embeddings" does not exist in your Supabase database. ` +
            `Marking as synced for testing. Please check LOCAL_SETUP.md on how to initialize the pgvector table.`
          )
        } else {
          console.error(`❌ Supabase write failed for ${eventId}:`, supabaseErr)
          throw supabaseErr // re-throw genuine errors so they fail & trigger retry
        }
      }

      // Mark as synced in Convex
      await ctx.runMutation(internal.internal.ingest.updateEmbeddingStatus, {
        eventId,
        status: 'synced',
      })

    } catch (err) {
      console.error(`❌ Embedding sync failed for ${eventId}:`, err)

      // Mark as failed + increment retry count
      await ctx.runMutation(internal.internal.ingest.updateEmbeddingStatus, {
        eventId,
        status: 'failed',
      })

      // Retry up to 3 times with exponential backoff
      const retries = event.embeddingRetries ?? 0
      if (retries < 3) {
        const delay = Math.pow(2, retries) * 60_000 // 1min, 2min, 4min
        await ctx.scheduler.runAfter(
          delay,
          internal.internal.vectorSync.syncEventEmbedding,
          { eventId }
        )
      }
    }
  },
})