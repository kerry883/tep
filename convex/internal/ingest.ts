import { internalMutation, internalAction } from '../_generated/server'
import { internal } from '../_generated/api'
import { v } from 'convex/values'
import { NormalizedEvent } from './normalizer'

// Upserts an event into Convex and queues an embedding sync
export const upsertEvent = internalMutation({
  args: {
    event: v.object({
      source: v.string(),
      sourceId: v.string(),
      url: v.string(),
      title: v.string(),
      description: v.string(),
      tags: v.array(v.string()),
      imageUrl: v.optional(v.string()),
      startAt: v.number(),
      endAt: v.optional(v.number()),
      registrationDeadline: v.optional(v.number()),
      isOnline: v.boolean(),
      venueName: v.optional(v.string()),
      address: v.optional(v.string()),
      city: v.optional(v.string()),
      country: v.optional(v.string()),
      lat: v.optional(v.number()),
      lng: v.optional(v.number()),
      organizer: v.optional(v.string()),
      isLocal: v.optional(v.boolean()),
    }),
  },
  handler: async (ctx, { event }) => {
    const now = Date.now()
    const { checkIfLocal } = await import('./normalizer')
    const isLocal = event.isLocal ?? checkIfLocal(event)

    // Check if this event already exists (by source + sourceId)
    const existing = await ctx.db
      .query('events')
      .withIndex('by_source_and_sourceId', q =>
        q.eq('source', event.source).eq('sourceId', event.sourceId)
      )
      .unique()

    if (existing) {
      const previouslyFailed = existing.embeddingStatus === 'failed'

      // Update lastSeenAt and any changed fields
      await ctx.db.patch(existing._id, {
        ...event,
        isLocal,
        lastSeenAt: now,
        // Reset to pending if it previously failed, otherwise preserve status
        embeddingStatus: previouslyFailed ? 'pending' : existing.embeddingStatus,
        embeddingRetries: previouslyFailed ? 0 : existing.embeddingRetries,
      })

      // If it previously failed, schedule a retry now that environment vars are fixed
      if (previouslyFailed) {
        await ctx.scheduler.runAfter(0, internal.internal.vectorSync.syncEventEmbedding, {
          eventId: existing._id,
        })
      }

      return existing._id
    }

    // New event — insert with pending embedding status
    const eventId = await ctx.db.insert('events', {
      ...event,
      isLocal,
      embeddingStatus: 'pending',
      embeddingRetries: 0,
      lastSeenAt: now,
    })

    // Schedule vector sync as a separate async action
    // This runs after this mutation completes
    await ctx.scheduler.runAfter(0, internal.internal.vectorSync.syncEventEmbedding, {
      eventId,
    })

    return eventId
  },
})


// Add this to convex/internal/ingest.ts
export const updateEmbeddingStatus = internalMutation({
  args: {
    eventId: v.id('events'),
    status: v.union(
      v.literal('pending'),
      v.literal('synced'),
      v.literal('failed')
    ),
  },
  handler: async (ctx, { eventId, status }) => {
    const event = await ctx.db.get(eventId)
    await ctx.db.patch(eventId, {
      embeddingStatus: status,
      embeddingSyncedAt: status === 'synced' ? Date.now() : undefined,
      embeddingRetries: status === 'failed'
        ? (event?.embeddingRetries ?? 0) + 1
        : event?.embeddingRetries,
    })
  },
})