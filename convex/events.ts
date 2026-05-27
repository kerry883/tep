import { query, internalQuery } from './_generated/server'
import { internal } from './_generated/api'
import { v } from 'convex/values'

// Used by vectorSync to fetch event data
export const getEventById = internalQuery({
  args: { eventId: v.id('events') },
  handler: async (ctx, { eventId }) => {
    return ctx.db.get(eventId)
  },
})

// Used by the feed page — returns recent events as fallback
export const getRecentEvents = query({
  args: {
    limit: v.optional(v.number()),
  },
  handler: async (ctx, { limit = 20 }) => {
    return ctx.db
      .query('events')
      .withIndex('by_startAt')
      .order('asc')
      .filter(q => q.gt(q.field('startAt'), Date.now()))
      .take(limit)
  },
})

// Returns sync health stats for the prototype dashboard
export const getSyncStats = query({
  args: {},
  handler: async (ctx) => {
    const all = await ctx.db.query('events').collect()

    return {
      total: all.length,
      synced: all.filter(e => e.embeddingStatus === 'synced').length,
      pending: all.filter(e => e.embeddingStatus === 'pending').length,
      failed: all.filter(e => e.embeddingStatus === 'failed').length,
      sources: {
        confs_tech: all.filter(e => e.source === 'confs_tech').length,
        devpost: all.filter(e => e.source === 'devpost').length,
      }
    }
  },
})

// Hydrates full event records from a list of Convex IDs
// Called after Supabase returns ranked IDs
export const hydrateEventsByIds = query({
  args: {
    ids: v.array(v.string()),
  },
  handler: async (ctx, { ids }) => {
    const events = await Promise.all(
      ids.map(id => ctx.db.get(id as any))
    )
    return events.filter(Boolean)
  },
})