import { action } from '../_generated/server'
import { internal } from '../_generated/api'
import { NormalizedEvent } from '../internal/normalizer'

// Devpost JSON API endpoint for upcoming hackathons (much cleaner and active)
const DEVPOST_API = 'https://devpost.com/api/hackathons?status=upcoming&per_page=50'

// Safely parses submission dates like "Jun 14 - 21, 2026" or "Jun 14 - Jul 2, 2026"
function parseDevpostDate(dateStr?: string): number {
  if (!dateStr) return Date.now()
  const yearMatch = dateStr.match(/\d{4}$/)
  const year = yearMatch ? yearMatch[0] : new Date().getFullYear().toString()
  
  const firstPart = dateStr.split('-')[0].trim()
  const cleanDateStr = firstPart.includes(year) ? firstPart : `${firstPart}, ${year}`
  const parsed = Date.parse(cleanDateStr)
  return isNaN(parsed) ? Date.now() : parsed
}

export const importDevpost = action({
  args: {},
  handler: async (ctx) => {
    console.log('Fetching Devpost API...')

    const res = await fetch(DEVPOST_API, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      }
    })

    if (!res.ok) {
      throw new Error(`Devpost API fetch failed: ${res.status}`)
    }

    const data = await res.json()
    const hackathons = data.hackathons ?? []
    const events: NormalizedEvent[] = []

    for (const h of hackathons) {
      if (!h.title || !h.url) continue

      const sourceId = h.id?.toString() ?? h.url.split('/').filter(Boolean).pop() ?? h.url
      const isOnline = h.displayed_location?.location?.toLowerCase() === 'online'
      
      const themes = (h.themes ?? []).map((t: any) => t.name)
      const tags = [...new Set([...themes, 'hackathon'])]

      const orgStr = h.organization_name ? `Organized by ${h.organization_name}. ` : ''
      const prizeStr = h.prize_amount ? `Prizes: ${h.prize_amount.replace(/<[^>]*>/g, '')}. ` : ''
      const themeStr = themes.length > 0 ? `Themes: ${themes.join(', ')}.` : ''
      const description = `${orgStr}${prizeStr}${themeStr}`.trim() || `${h.title} hackathon on Devpost`

      events.push({
        source: 'devpost',
        sourceId,
        url: h.url,
        title: h.title,
        description: description.slice(0, 1000),
        tags,
        startAt: parseDevpostDate(h.submission_period_dates),
        isOnline,
        organizer: h.organization_name ?? 'Devpost',
      })
    }

    console.log(`Devpost: ${events.length} events parsed`)

    let ingested = 0
    for (const event of events) {
      await ctx.runMutation(internal.internal.ingest.upsertEvent, { event })
      ingested++
    }

    console.log(`Devpost: ${ingested} events ingested`)
    return { ingested }
  },
})