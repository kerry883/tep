// A normalized event — the shape everything gets converted to
// before touching Convex or Supabase
export interface NormalizedEvent {
  source: string
  sourceId: string
  url: string
  title: string
  description: string
  tags: string[]
  imageUrl?: string
  startAt: number
  endAt?: number
  registrationDeadline?: number
  isOnline: boolean
  venueName?: string
  address?: string
  city?: string
  country?: string
  lat?: number
  lng?: number
  organizer?: string
}

// Cleans a raw string from scraped HTML
export function cleanText(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, '')      // strip HTML tags
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

// Safely parses a date string to Unix ms timestamp
// Returns undefined if the date is invalid
export function parseDate(raw?: string | null): number | undefined {
  if (!raw) return undefined
  const d = new Date(raw)
  return isNaN(d.getTime()) ? undefined : d.getTime()
}

// Auto-tags an event based on keywords in title + description
// In production this is done by GPT-4o-mini — for the prototype we use rules
export function autoTag(title: string, description: string): string[] {
  const text = `${title} ${description}`.toLowerCase()
  const tags: string[] = []

  const rules: [string[], string][] = [
    [['hackathon', 'hack '], 'hackathon'],
    [['conference', 'conf ', 'summit'], 'conference'],
    [['workshop', 'bootcamp', 'training'], 'workshop'],
    [['meetup', 'meet up', 'networking'], 'meetup'],
    [['online', 'virtual', 'remote'], 'online'],
    [['free', 'no cost', 'free to attend'], 'free'],
    [['ai', 'machine learning', 'ml ', 'llm', 'gpt'], 'AI/ML'],
    [['web3', 'blockchain', 'crypto', 'defi'], 'Web3'],
    [['react', 'nextjs', 'vue', 'angular', 'frontend'], 'Frontend'],
    [['node', 'python', 'backend', 'api', 'database'], 'Backend'],
    [['mobile', 'ios', 'android', 'flutter', 'react native'], 'Mobile'],
    [['design', 'ui', 'ux', 'figma'], 'Design'],
    [['beginner', 'newcomer', 'intro', 'getting started'], 'Beginner-friendly'],
    [['student', 'university', 'college'], 'Student'],
    [['startup', 'founder', 'entrepreneurship'], 'Startup'],
  ]

  for (const [keywords, tag] of rules) {
    if (keywords.some(kw => text.includes(kw))) {
      tags.push(tag)
    }
  }

  return [...new Set(tags)]
}