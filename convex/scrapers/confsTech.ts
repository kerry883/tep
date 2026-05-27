import { action } from '../_generated/server'
import { internal } from '../_generated/api'
import { NormalizedEvent, cleanText, parseDate, autoTag } from '../internal/normalizer'

// confs.tech is a public GitHub repo that publishes a JSON of tech conferences
// This is the cleanest free data source — no scraping, no API key
const CONFS_TECH_URL =
  'https://raw.githubusercontent.com/tech-conferences/conference-data/master/conferences'

// Fetch one year file from confs.tech
async function fetchYear(year: number): Promise<NormalizedEvent[]> {
  const url = `${CONFS_TECH_URL}/${year}.json`

  const res = await fetch(url)
  if (!res.ok) {
    console.warn(`confs.tech ${year} returned ${res.status}`)
    return []
  }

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
      tags: [...new Set([...tags, 'conference'])],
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
}

export const importConfsTech = action({
  args: {},
  handler: async (ctx) => {
    const currentYear = new Date().getFullYear()

    console.log('Fetching confs.tech events...')

    // Fetch current year + next year
    const [thisYear, nextYear] = await Promise.all([
      fetchYear(currentYear),
      fetchYear(currentYear + 1),
    ])

    const allEvents = [...thisYear, ...nextYear]

    // Only keep upcoming events
    const now = Date.now()
    const upcoming = allEvents.filter(e => e.startAt > now)

    console.log(`confs.tech: ${upcoming.length} upcoming events found`)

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