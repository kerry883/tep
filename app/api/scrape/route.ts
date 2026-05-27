import { NextResponse } from 'next/server'
import { ConvexHttpClient } from 'convex/browser'
import { api } from '@/convex/_generated/api'

const convex = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!)

export async function POST(req: Request) {
  const { source } = await req.json()

  try {
    if (source === 'confs_tech' || source === 'all') {
      await convex.action(api.scrapers.confsTech.importConfsTech, {})
    }

    if (source === 'devpost' || source === 'all') {
      await convex.action(api.scrapers.devpost.importDevpost, {})
    }

    return NextResponse.json({ success: true, source })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}