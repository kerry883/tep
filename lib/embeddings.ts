import OpenAI from 'openai'

let client: OpenAI | null = null

function getOpenAI() {
  if (!client) {
    client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  }
  return client
}

// Generates a 1536-dimension embedding for a piece of text
export async function generateEmbedding(text: string): Promise<number[]> {
  const apiKey = process.env.OPENAI_API_KEY

  // Helper to generate a 1536-dimension mock vector
  const getMockVector = () => Array.from({ length: 1536 }, () => Math.random() - 0.5)

  if (!apiKey || apiKey.includes('your-openai-key-here')) {
    console.log('⚠️ [MOCK MODE] No active OpenAI API key provided. Using a mock 1536-dimension vector for testing.')
    return getMockVector()
  }

  try {
    const openai = getOpenAI()

    const response = await openai.embeddings.create({
      model: 'text-embedding-3-small',   // cheap + good quality
      input: text.slice(0, 8000),        // stay within token limit
    })

    return response.data[0].embedding
  } catch (err) {
    console.warn(
      '⚠️ OpenAI API request failed (likely due to insufficient quota or an unpaid key). Falling back to mock 1536-dimension vector to allow testing to continue.',
      err
    )
    return getMockVector()
  }
}

// Builds the text we embed for an event
// The richer this text, the better the semantic matching
export function buildEventEmbeddingText(event: {
  title: string
  description: string
  tags: string[]
  city?: string
  country?: string
  isOnline: boolean
}): string {
  return [
    event.title,
    event.description,
    event.tags.join(', '),
    event.isOnline ? 'online remote virtual' : `in-person ${event.city ?? ''} ${event.country ?? ''}`,
  ]
    .filter(Boolean)
    .join(' | ')
}