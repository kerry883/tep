import { action } from '../_generated/server'
import { internal } from '../_generated/api'
import { NormalizedEvent, cleanText, parseDate, autoTag } from '../internal/normalizer'

// confs.tech is a public GitHub repo that publishes a JSON of tech conferences
// This is the cleanest free data source — no scraping, no API key
const CONFS_TECH_URL =
  'https://raw.githubusercontent.com/tech-conferences/conference-data/master/conferences'

const TOPICS = [
  'accessibility', 'android', 'api', 'css', 'data', 'devops', 'dotnet', 'general',
  'graphql', 'ios', 'iot', 'java', 'javascript', 'kotlin', 'leadership', 'networking',
  'opensource', 'performance', 'php', 'product', 'python', 'rust', 'security', 'sre',
  'testing', 'typescript', 'ux'
]

// Fetch one topic file for a specific year from confs.tech
async function fetchTopic(year: number, topic: string): Promise<NormalizedEvent[]> {
  const url = `${CONFS_TECH_URL}/${year}/${topic}.json`

  const res = await fetch(url)
  if (!res.ok) {
    // Some topic files might not exist yet, especially for next year
    return []
  }

  try {
    const data: any[] = await res.json()
    const events: NormalizedEvent[] = []

    for (const conf of data) {
      // Skip if missing required fields
      if (!conf.name || !conf.startDate) continue

      const title = cleanText(conf.name)
      const description = cleanText(
        conf.description ?? `${conf.name} - tech conference`
      )
      const tags = autoTag(title, description)

      // confs.tech marks online conferences with country = 'Online'
      const isOnline =
        conf.online === true ||
        (conf.country ?? '').toLowerCase() === 'online'

      events.push({
        source: 'confs_tech',
        sourceId: `${conf.name}-${conf.startDate}`.toLowerCase().replace(/\s+/g, '-'),
        url: conf.url ?? conf.cfpUrl ?? '',
        title,
        description,
        tags: [...new Set([...tags, 'conference', topic])],
        startAt: parseDate(conf.startDate) ?? Date.now(),
        endAt: parseDate(conf.endDate),
        registrationDeadline: parseDate(conf.cfpEndDate),
        isOnline,
        city: isOnline ? undefined : conf.city,
        country: isOnline ? undefined : conf.country,
        organizer: undefined,
      })
    }

    return events
  } catch (err) {
    console.error(`Error parsing ${url}:`, err)
    return []
  }
}

export const importConfsTech = action({
  args: {},
  handler: async (ctx) => {
    const currentYear = new Date().getFullYear()

    console.log('Fetching confs.tech events across all topics...')

    // Fetch current year + next year for all topics
    const fetchPromises: Promise<NormalizedEvent[]>[] = []
    
    for (const year of [currentYear, currentYear + 1]) {
      for (const topic of TOPICS) {
        fetchPromises.push(fetchTopic(year, topic))
      }
    }

    const results = await Promise.all(fetchPromises)
    const allEvents = results.flat()

    // Only keep upcoming events
    const now = Date.now()
    const upcoming = allEvents.filter(e => e.startAt > now)

    console.log(`confs.tech: ${upcoming.length} upcoming events found across all topics`)

    // Ingest each event (write to Convex + trigger vector sync)
    let ingested = 0
    for (const event of upcoming) {
      await ctx.runMutation(internal.internal.ingest.upsertEvent, { event })
      ingested++
    }

    console.log(`confs.tech: ${ingested} events ingested`)
    return { ingested }
  },
})