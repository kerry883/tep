import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

export default defineSchema({
  events: defineTable({
    // Identity
    source: v.string(),          // 'confs_tech' | 'devpost'
    sourceId: v.string(),        // original ID from the source
    url: v.string(),

    // Content
    title: v.string(),
    description: v.string(),
    summary: v.optional(v.string()),
    tags: v.array(v.string()),
    imageUrl: v.optional(v.string()),

    // Time
    startAt: v.number(),         // Unix timestamp ms
    endAt: v.optional(v.number()),
    registrationDeadline: v.optional(v.number()),

    // Location
    isOnline: v.boolean(),
    venueName: v.optional(v.string()),
    address: v.optional(v.string()),
    city: v.optional(v.string()),
    country: v.optional(v.string()),
    lat: v.optional(v.number()),
    lng: v.optional(v.number()),

    // Organizer
    organizer: v.optional(v.string()),

    // Supabase sync state (tracks embedding health)
    embeddingStatus: v.union(
      v.literal('pending'),
      v.literal('synced'),
      v.literal('failed')
    ),
    embeddingSyncedAt: v.optional(v.number()),
    embeddingRetries: v.optional(v.number()),

    // Local prioritization (Nairobi/Kenya events)
    isLocal: v.optional(v.boolean()),

    // Scraper metadata
    lastSeenAt: v.number(),
  })
  // Compound index: prevents duplicate events from same source
  .index('by_source_and_sourceId', ['source', 'sourceId'])
  .index('by_embeddingStatus', ['embeddingStatus'])
  .index('by_startAt', ['startAt']),
})