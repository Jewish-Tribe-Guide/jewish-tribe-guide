import type { Metadata } from 'next'
import { knownParams } from '@/lib/knownCommunity'
import { notFound } from 'next/navigation'
import NewEventsScreen from './NewEventsScreen'
import { ChangesProvider } from '@/lib/changesContext'
import { listChangeLog } from '@/lib/changesStore'
import { getSiteSettings } from '@/lib/siteSettingsStore'
import { changesLinked } from '@/lib/siteSettings'
import { listCommunities } from '@/lib/communityStore'

// The events added on one day (whatChanged.ts, newEventDays), opened from
// that day's one row in What changed (the user, Dec 8: "start with daily
// row"). Its own address, so Back and a reload land here.

/** Next needs at least one per route (Cache Components): a date that 404s
 *  per community. Real days render on request. */
export async function generateStaticParams() {
  const communities = await listCommunities().catch(() => [])
  return communities.map((c) => ({ community: c.slug, day: 'none' }))
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

export async function generateMetadata(): Promise<Metadata> {
  return { title: 'New events', robots: { index: false } }
}

// Waits for the server on purpose, as every community screen but About
// does: see `instant` in [community]/layout.tsx.
export const instant = false

export default async function NewEventsPage(props: PageProps<'/[community]/changes/events/[day]'>) {
  const { community, day } = await knownParams(props.params)
  if (!DAY.test(day) || !changesLinked(await getSiteSettings(community))) notFound()
  const rows = await listChangeLog(community).catch((err) => {
    console.error('[changes] the log failed to load:', err)
    return null
  })
  return (
    <ChangesProvider rows={rows}>
      <NewEventsScreen day={day} failed={rows === null} />
    </ChangesProvider>
  )
}
