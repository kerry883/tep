import { NextResponse } from 'next/server'
import { ConvexHttpClient } from 'convex/browser'
import { api } from '@/convex/_generated/api'

const convex = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!)

export async function POST(req: Request) {
  const { source } = await req.json()

  try {
    const results: Record<string, any> = {}

    if (source === 'confs_tech' || source === 'all') {
      results.confs_tech = await convex.action(api.scrapers.confsTech.importConfsTech, {})
    }

    if (source === 'devpost' || source === 'all') {
      results.devpost = await convex.action(api.scrapers.devpost.importDevpost, {})
    }

    if (source === 'luma' || source === 'all') {
      results.luma = await convex.action(api.scrapers.luma.importLuma, {})
    }

    if (source === 'meetup' || source === 'all') {
      results.meetup = await convex.action(api.scrapers.meetup.importMeetup, {})
    }

    if (source === 'mlh' || source === 'all') {
      results.mlh = await convex.action(api.scrapers.mlh.importMlh, {})
    }

    return NextResponse.json({ success: true, source, results })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}