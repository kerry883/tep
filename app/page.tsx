'use client'

import { useQuery, useAction } from 'convex/react'
import { api } from '@/convex/_generated/api'
import { useState } from 'react'

export default function Home() {
  const stats = useQuery(api.events.getSyncStats)
  const recentEvents = useQuery(api.events.getRecentEvents, { limit: 20 })
  const [scraping, setScraping] = useState(false)
  const [scrapeResult, setScrapeResult] = useState<string | null>(null)

  async function triggerScrape(source: string) {
    setScraping(true)
    setScrapeResult(null)
    try {
      const res = await fetch('/api/scrape', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source }),
      })
      const data = await res.json()
      setScrapeResult(data.error ?? `Done! Check stats below.`)
    } catch (e: any) {
      setScrapeResult(e.message)
    } finally {
      setScraping(false)
    }
  }

  return (
    <main className="max-w-4xl mx-auto p-6 space-y-8">
      <h1 className="text-3xl font-bold">Tech Events Aggregator — Prototype</h1>

      {/* Sync Stats */}
      <section className="bg-gray-50 rounded-xl p-6 space-y-3">
        <h2 className="text-lg font-semibold">Sync Health</h2>
        {stats ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Stat label="Total Events" value={stats.total} color="blue" />
            <Stat label="Synced ✅" value={stats.synced} color="green" />
            <Stat label="Pending ⏳" value={stats.pending} color="yellow" />
            <Stat label="Failed ❌" value={stats.failed} color="red" />
          </div>
        ) : (
          <p className="text-gray-400">Loading...</p>
        )}
        {stats && (
          <div className="text-sm text-gray-500">
            confs.tech: {stats.sources.confs_tech} &nbsp;|&nbsp;
            Devpost: {stats.sources.devpost}
          </div>
        )}
      </section>

      {/* Scrape Controls */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Trigger Scrape</h2>
        <div className="flex gap-3 flex-wrap">
          {['all', 'confs_tech', 'devpost'].map(source => (
            <button
              key={source}
              onClick={() => triggerScrape(source)}
              disabled={scraping}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 capitalize"
            >
              {scraping ? 'Running...' : `Scrape ${source}`}
            </button>
          ))}
        </div>
        {scrapeResult && (
          <p className="text-sm text-gray-600">{scrapeResult}</p>
        )}
      </section>

      {/* Events Feed */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">
          Upcoming Events ({recentEvents?.length ?? 0})
        </h2>
        {recentEvents?.length === 0 && (
          <p className="text-gray-400">
            No events yet — trigger a scrape above.
          </p>
        )}
        {recentEvents?.map(event => (
          <EventCard key={event._id} event={event} />
        ))}
      </section>
    </main>
  )
}

function Stat({ label, value, color }: {
  label: string
  value: number
  color: string
}) {
  const colors: Record<string, string> = {
    blue: 'bg-blue-100 text-blue-800',
    green: 'bg-green-100 text-green-800',
    yellow: 'bg-yellow-100 text-yellow-800',
    red: 'bg-red-100 text-red-800',
  }
  return (
    <div className={`rounded-lg p-3 text-center ${colors[color]}`}>
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-xs mt-1">{label}</div>
    </div>
  )
}

function EventCard({ event }: { event: any }) {
  const date = new Date(event.startAt).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric'
  })

  return (
    <div className="border rounded-xl p-4 space-y-2 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold">{event.title}</h3>
        <span className={`text-xs px-2 py-1 rounded-full shrink-0 ${
          event.embeddingStatus === 'synced'
            ? 'bg-green-100 text-green-700'
            : event.embeddingStatus === 'failed'
            ? 'bg-red-100 text-red-700'
            : 'bg-yellow-100 text-yellow-700'
        }`}>
          {event.embeddingStatus}
        </span>
      </div>
      <p className="text-sm text-gray-600 line-clamp-2">{event.description}</p>
      <div className="flex flex-wrap gap-2 items-center text-xs text-gray-500">
        <span>📅 {date}</span>
        <span>{event.isOnline ? '🌐 Online' : `📍 ${event.city ?? 'TBA'}`}</span>
        <span className="bg-gray-100 px-2 py-0.5 rounded">{event.source}</span>
        {event.tags.slice(0, 3).map((tag: string) => (
          <span key={tag} className="bg-blue-50 text-blue-700 px-2 py-0.5 rounded">
            {tag}
          </span>
        ))}
      </div>
      <a
        href={event.url}
        target="_blank"
        rel="noopener noreferrer"
        className="text-xs text-blue-600 hover:underline"
      >
        View on {event.source} →
      </a>
    </div>
  )
}