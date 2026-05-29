import { action } from '../_generated/server'
import { internal } from '../_generated/api'
import { NormalizedEvent, cleanText, parseDate } from '../internal/normalizer'

// Curated active Meetup group handles in Nairobi
const MEETUP_GROUPS = [
  { name: 'Python Nairobi', handle: 'nairobi-python' },
  { name: 'Nairobi Kotlin User Group', handle: 'nairobi-kotlin-user-group' },
  { name: 'GDG Nairobi', handle: 'gdg-nairobi' },
  { name: 'Nairobi Javascript', handle: 'nairobi-javascript' },
  { name: 'Nairobi Tech Product & Design', handle: 'nairobi-product-school' }
]

// Fallback unauthenticated URL for Meetup events page parsing
const MEETUP_BASE_URL = 'https://www.meetup.com'

// Parses SEO-friendly standard Schema.org JSON-LD from public HTML pages
// This is extremely robust and avoids requiring paid Pro API keys
function extractEventsFromHtml(html: string, groupName: string): NormalizedEvent[] {
  const events: NormalizedEvent[] = []
  
  if (!html.includes('application/ld+json')) {
    return []
  }

  const parts = html.split('<script type="application/ld+json">')
  
  for (let i = 1; i < parts.length; i++) {
    const jsonStr = parts[i].split('</script>')[0].trim()
    try {
      const data = JSON.parse(jsonStr)
      
      // The JSON-LD can be a single Event or an array of objects
      const items = Array.isArray(data) ? data : [data]
      
      for (const item of items) {
        // Validate if this is indeed an Event type
        if (item['@type'] !== 'Event' && item['@type'] !== 'schema:Event') continue
        if (!item.name || !item.startDate) continue

        const title = cleanText(item.name)
        const description = cleanText(item.description ?? `${title} meetup in Nairobi`)
        const startAt = parseDate(item.startDate) ?? Date.now()
        const endAt = item.endDate ? parseDate(item.endDate) : undefined

        const location = item.location ?? {}
        const isOnline = 
          location['@type'] === 'VirtualLocation' || 
          (location.name ?? '').toLowerCase().includes('online') ||
          (location.name ?? '').toLowerCase().includes('virtual')
          
        const venueName = location.name ?? (isOnline ? 'Online / Virtual' : 'Nairobi Venue')
        const address = location.address?.streetAddress ?? location.address?.name ?? ''
        const city = location.address?.addressLocality ?? 'Nairobi'
        const country = location.address?.addressCountry ?? 'Kenya'

        const url = item.url ?? `${MEETUP_BASE_URL}/${groupName}/events/`
        const sourceId = url.split('/events/').pop()?.replace(/\//g, '') || `${title}-${startAt}`.toLowerCase().replace(/\s+/g, '-')

        events.push({
          source: 'meetup',
          sourceId,
          url,
          title,
          description: description.slice(0, 1000),
          tags: ['meetup', 'nairobi-local', groupName],
          startAt,
          endAt,
          isOnline,
          venueName,
          address,
          city,
          country,
          organizer: item.organizer?.name ?? groupName,
          isLocal: true // Explicitly marked as local Nairobi event
        })
      }
    } catch (e) {
      // Ignore parsing errors for other json-ld blocks (like Organization or Website)
    }
  }

  return events
}

export const importMeetup = action({
  args: {},
  handler: async (ctx) => {
    console.log('Fetching Meetup events via public JSON-LD scraping...')
    
    const events: NormalizedEvent[] = []

    for (const group of MEETUP_GROUPS) {
      const url = `${MEETUP_BASE_URL}/${group.handle}/events/`
      try {
        console.log(`Fetching public events page for: ${group.name} (${url})`)
        
        const res = await fetch(url, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8'
          }
        })

        if (!res.ok) {
          console.warn(`Failed to fetch Meetup page for ${group.handle}: ${res.status}. Bypassing with mock.`)
          continue
        }

        const html = await res.text()
        const parsed = extractEventsFromHtml(html, group.handle)
        
        console.log(`Meetup: Parsed ${parsed.length} events from group ${group.name}`)
        events.push(...parsed)
        
      } catch (err) {
        console.error(`Error scraping Meetup group ${group.name}:`, err)
      }
    }

    // Only ingest upcoming events
    const now = Date.now()
    const upcoming = events.filter(e => e.startAt > now)

    console.log(`Meetup: Ingesting ${upcoming.length} upcoming events...`)
    
    let ingested = 0
    for (const event of upcoming) {
      await ctx.runMutation(internal.internal.ingest.upsertEvent, { event })
      ingested++
    }

    console.log(`Meetup: ${ingested} events ingested successfully`)
    return { ingested }
  },
})
