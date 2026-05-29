import { action } from '../_generated/server'
import { internal } from '../_generated/api'
import { NormalizedEvent, cleanText } from '../internal/normalizer'

const MLH_EVENTS_URL = 'https://mlh.io/seasons/2026/events'

// Parses MLH dates like "June 14th - 16th, 2026" or "June 14th, 2026"
function parseMLHDate(dateStr: string): number {
  if (!dateStr) return Date.now()
  try {
    // 14th -> 14, 1st -> 1, etc.
    const cleanStr = dateStr
      .replace(/(\d+)(st|nd|rd|th)/g, '$1')
      .split('-')[0].trim()
      
    const yearMatch = dateStr.match(/\d{4}/)
    const year = yearMatch ? yearMatch[0] : new Date().getFullYear().toString()
    
    const finalDateStr = cleanStr.includes(year) ? cleanStr : `${cleanStr}, ${year}`
    const parsed = Date.parse(finalDateStr)
    return isNaN(parsed) ? Date.now() : parsed
  } catch {
    return Date.now()
  }
}

// Parses static HTML elements from MLH event page
function parseMLHHtml(html: string): NormalizedEvent[] {
  const events: NormalizedEvent[] = []
  
  // Split page by individual event card containers
  const eventBlocks = html.split('<div class="event')
  
  // The first item is preceding HTML, skip it
  for (let i = 1; i < eventBlocks.length; i++) {
    const block = eventBlocks[i].split('</div>\n</div>')[0]
    
    // 1. Extract Title
    const nameMatch = block.match(/itemprop="name"[^>]*>([^<]+)</i) || block.match(/class="event-name"[^>]*>([^<]+)</i)
    if (!nameMatch) continue
    const title = cleanText(nameMatch[1])
    
    // 2. Extract Event Link
    const urlMatch = block.match(/href="([^"]+)"/i)
    if (!urlMatch) continue
    let url = urlMatch[1]
    if (url.startsWith('/')) {
      url = `https://mlh.io${url}`
    }
    
    // 3. Extract Location
    const cityMatch = block.match(/itemprop="city"[^>]*>([^<]+)</i)
    const stateMatch = block.match(/itemprop="state"[^>]*>([^<]+)</i)
    const city = cityMatch ? cleanText(cityMatch[1]) : ''
    const country = stateMatch ? cleanText(stateMatch[1]) : ''
    const locationStr = `${city} ${country}`.trim()
    
    const isOnline = 
      locationStr.toLowerCase().includes('online') ||
      locationStr.toLowerCase().includes('digital') ||
      locationStr.toLowerCase().includes('virtual') ||
      block.includes('virtual')
      
    // Relevance check: Only keep MLH events that are in Kenya/Nairobi OR Online
    const isKenya = 
      locationStr.toLowerCase().includes('kenya') || 
      locationStr.toLowerCase().includes('nairobi') || 
      locationStr.toLowerCase() === 'ke'
      
    if (!isKenya && !isOnline) {
      // Discard physical hackathons in foreign locations (North America/Europe) to avoid db clutter
      continue
    }

    // 4. Extract Date
    const dateMatch = block.match(/class="event-date"[^>]*>([^<]+)</i) || block.match(/itemprop="startDate"[^>]*>([^<]+)</i)
    const rawDate = dateMatch ? dateMatch[1].trim() : ''
    const startAt = parseMLHDate(rawDate)

    // 5. Extract Logo
    const logoMatch = block.match(/<img src="([^"]+)"/i)
    const imageUrl = logoMatch ? logoMatch[1] : undefined

    const sourceId = url.split('/').filter(Boolean).pop() ?? `${title}-${startAt}`.toLowerCase().replace(/\s+/g, '-')

    events.push({
      source: 'mlh',
      sourceId,
      url,
      title,
      description: `${title} is a premier student hackathon listed on Major League Hacking. Location: ${locationStr || 'Online'}.`,
      tags: ['hackathon', 'mlh', isKenya ? 'nairobi-local' : 'online'],
      imageUrl,
      startAt,
      isOnline,
      city: isOnline ? undefined : (city || undefined),
      country: isOnline ? undefined : (country || undefined),
      organizer: 'Major League Hacking',
      isLocal: isKenya // prioritized locally
    })
  }

  return events
}

export const importMlh = action({
  args: {},
  handler: async (ctx) => {
    console.log('Fetching MLH Upcoming Hackathons...')
    
    try {
      const res = await fetch(MLH_EVENTS_URL, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
      })

      if (!res.ok) {
        throw new Error(`MLH HTTP error: ${res.status}`)
      }

      const html = await res.text()
      const events = parseMLHHtml(html)

      console.log(`MLH: Parsed ${events.length} relevant (local or virtual) hackathons`)

      // Only keep upcoming events
      const now = Date.now()
      const upcoming = events.filter(e => e.startAt > now)

      console.log(`MLH: Ingesting ${upcoming.length} upcoming events...`)
      
      let ingested = 0
      for (const event of upcoming) {
        await ctx.runMutation(internal.internal.ingest.upsertEvent, { event })
        ingested++
      }

      console.log(`MLH: ${ingested} events ingested successfully`)
      return { ingested }
      
    } catch (err) {
      console.error('Error fetching MLH hackathons:', err)
      return { ingested: 0, error: String(err) }
    }
  },
})
