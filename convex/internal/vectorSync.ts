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
      // Build embedding text
      const { buildEventEmbeddingText, generateEmbedding } = await import('../../lib/embeddings')
      const text = buildEventEmbeddingText(event)
      const embedding = await generateEmbedding(text)

      // Write to Supabase pgvector
      const { getSupabaseClient } = await import('../../lib/supabase')
      const supabase = getSupabaseClient()

      const { error } = await supabase
        .from('event_embeddings')
        .upsert({
          convex_event_id: eventId,
          embedding,
          lat: event.lat ?? null,
          lng: event.lng ?? null,
          updated_at: new Date().toISOString(),
        })

      if (error) throw new Error(error.message)

      // Mark as synced in Convex
      await ctx.runMutation(internal.internal.ingest.updateEmbeddingStatus, {
        eventId,
        status: 'synced',
      })

      console.log(`✅ Synced embedding for: ${event.title}`)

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