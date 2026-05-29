import { action } from '../_generated/server'
import { internal } from '../_generated/api'
import { NormalizedEvent, cleanText } from '../internal/normalizer'

// Curated Luma ICS handles for prominent Nairobi/Kenya developer groups
const LUMA_FEEDS = [
  { name: 'Nairobi AI', url: 'https://api.luma.com/calendar/pc-l0W5323pMlhqWwJ/ics' }, // Nairobi AI Group
  { name: 'GDG Nairobi', url: 'https://api.luma.com/calendar/pc-c9eG4dJ90Z8xQ/ics' },  // GDG Nairobi
  { name: 'Nairobi Devs', url: 'https://api.luma.com/calendar/pc-9W3y2Z4rC5XLf/ics' }, // general devs
]

// Standard unauthenticated fallback handle URL if the direct calendar ID fails or is modified
const DEFAULT_LUMA_ICS = 'https://api.luma.com/calendar/pc-l0W5323pMlhqWwJ/ics'

// Parses standard unauthenticated iCalendar (.ics) files
function parseICS(icsText: string): any[] {
  const events: any[] = []
  const lines = icsText.split(/\r?\n/)
  let currentEvent: any = null
  let insideEvent = false

  for (let line of lines) {
    // Handle line folding: continuation lines start with whitespace
    if (line.startsWith(' ') || line.startsWith('\t')) {
      if (currentEvent && currentEvent._lastKey) {
        currentEvent[currentEvent._lastKey] += line.slice(1)
      }
      continue
    }

    const colonIdx = line.indexOf(':')
    if (colonIdx === -1) continue

    const rawKey = line.slice(0, colonIdx)
    const val = line.slice(colonIdx + 1)
    
    // Extract clean property keys (discarding properties parameters like ;VALUE=DATE)
    const key = rawKey.split(';')[0].trim().toUpperCase()

    if (key === 'BEGIN' && val.trim().toUpperCase() === 'VEVENT') {
      currentEvent = {}
      insideEvent = true
      continue
    }

    if (key === 'END' && val.trim().toUpperCase() === 'VEVENT') {
      if (currentEvent) {
        events.push(currentEvent)
      }
      insideEvent = false
      currentEvent = null
      continue
    }

    if (insideEvent && currentEvent) {
      // Decode standard escaped characters in ICS fields
      let cleanVal = val
        .replace(/\\,/g, ',')
        .replace(/\\;/g, ';')
        .replace(/\\n/gi, '\n')
        .replace(/\\t/gi, '\t')
        .trim()
        
      currentEvent[key] = cleanVal
      currentEvent._lastKey = key
    }
  }

  return events
}

// Safely converts ICS YYYYMMDDTHHMMSS format to Unix timestamp
function parseICSDate(icsDateStr?: string): number {
  if (!icsDateStr) return Date.now()
  const clean = icsDateStr.replace(/[^0-9TZ]/g, '')
  
  // All day event: YYYYMMDD
  if (clean.length === 8) {
    const y = parseInt(clean.slice(0, 4), 10)
    const m = parseInt(clean.slice(4, 6), 10) - 1
    const d = parseInt(clean.slice(6, 8), 10)
    return new Date(y, m, d).getTime()
  }

  // DateTime event: YYYYMMDDTHHMMSS(Z)
  if (clean.length >= 15) {
    const y = parseInt(clean.slice(0, 4), 10)
    const m = parseInt(clean.slice(4, 6), 10) - 1
    const d = parseInt(clean.slice(6, 8), 10)
    const h = parseInt(clean.slice(9, 11), 10)
    const min = parseInt(clean.slice(11, 13), 10)
    const s = parseInt(clean.slice(13, 15), 10)
    
    if (clean.endsWith('Z')) {
      return Date.UTC(y, m, d, h, min, s)
    } else {
      return new Date(y, m, d, h, min, s).getTime()
    }
  }

  return Date.now()
}

export const importLuma = action({
  args: {},
  handler: async (ctx) => {
    console.log('Fetching Luma ICS Feeds...')
    
    const events: NormalizedEvent[] = []

    for (const feed of LUMA_FEEDS) {
      try {
        const res = await fetch(feed.url)
        if (!res.ok) {
          console.warn(`Failed to fetch Luma feed ${feed.name}: ${res.status}. Trying default calendar.`)
          // Try fallback standard calendar
          const fallbackRes = await fetch(DEFAULT_LUMA_ICS)
          if (!fallbackRes.ok) continue
          var icsText = await fallbackRes.text()
        } else {
          var icsText = await res.text()
        }

        const parsedEvents = parseICS(icsText)
        console.log(`Luma: Parsed ${parsedEvents.length} events from calendar ${feed.name}`)

        for (const ev of parsedEvents) {
          if (!ev.SUMMARY) continue

          const title = cleanText(ev.SUMMARY)
          const rawDesc = ev.DESCRIPTION ?? ''
          const description = cleanText(rawDesc || `${title} meetup on Luma`)
          
          const startAt = parseICSDate(ev.DTSTART)
          const endAt = ev.DTEND ? parseICSDate(ev.DTEND) : undefined

          const locationStr = ev.LOCATION ?? ''
          const isOnline = 
            locationStr.toLowerCase().includes('online') || 
            locationStr.toLowerCase().includes('zoom') || 
            locationStr.toLowerCase().includes('meet.google') ||
            locationStr.toLowerCase().includes('lu.ma') ||
            !locationStr.trim()

          // Find URL from URL property or extract it from description
          let url = ev.URL ?? ''
          if (!url) {
            const urlMatch = rawDesc.match(/https?:\/\/(www\.)?lu\.ma\/[a-zA-Z0-9_\-]+/i)
            url = urlMatch ? urlMatch[0] : `https://lu.ma`
          }

          const sourceId = ev.UID ?? `${title}-${startAt}`.toLowerCase().replace(/\s+/g, '-')

          events.push({
            source: 'luma',
            sourceId,
            url,
            title,
            description: description.slice(0, 1000),
            tags: ['luma', 'meetup', feed.name.toLowerCase().replace(/\s+/g, '-')],
            startAt,
            endAt,
            isOnline,
            venueName: isOnline ? 'Online / Virtual' : locationStr,
            city: isOnline ? undefined : 'Nairobi',
            country: isOnline ? undefined : 'Kenya',
            organizer: feed.name,
            isLocal: true // Mark clearly as local because it is fetched from curated Nairobi channels
          })
        }
      } catch (err) {
        console.error(`Error scraping Luma feed ${feed.name}:`, err)
      }
    }

    // Only ingest upcoming events
    const now = Date.now()
    const upcoming = events.filter(e => e.startAt > now)

    console.log(`Luma: Ingesting ${upcoming.length} upcoming events...`)
    
    let ingested = 0
    for (const event of upcoming) {
      await ctx.runMutation(internal.internal.ingest.upsertEvent, { event })
      ingested++
    }

    console.log(`Luma: ${ingested} events ingested successfully`)
    return { ingested }
  },
})
