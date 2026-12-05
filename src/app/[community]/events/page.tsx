import { Suspense } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import EventsScreen, { EventsScreenConnected } from './EventsScreen'
import { listApprovedResources } from '@/lib/resourceStore'
import { getSiteSettings } from '@/lib/siteSettingsStore'
import { eventsLinked } from '@/lib/siteSettings'
import { EVENTS_KEY } from '@/lib/events'
import { eventPlaces } from '@/lib/eventsPage'
import { listingSlug } from '@/lib/listingSlug'
import { siteUrl } from '@/lib/siteUrl'
import { routes } from '@/lib/routes'

// Every place's coming events, by day (board E1b, eventsPage.ts).
export async function generateMetadata(props: PageProps<'/[community]/events'>): Promise<Metadata> {
  const { community } = await props.params
  return {
    title: 'Events',
    alternates: { canonical: `${siteUrl()}${routes.events(community)}` },
  }
}

// Waits for the server on purpose, as every community screen but About
// does: see `instant` in [community]/layout.tsx.
export const instant = false

export default async function EventsPage(props: PageProps<'/[community]/events'>) {
  // Here while the admin has Events on a tab or a header link (the user,
  // Dec 5), as What changed is: that's the one switch for events.
  const { community } = await props.params
  if (!eventsLinked(await getSiteSettings(community))) notFound()
  const listings = await listApprovedResources(community).catch((err) => {
    console.error('[events] listings failed to load:', err)
    return null
  })
  // Only the places with events, and only their events: not every listing.
  const places = listings && eventPlaces(listings, (l) => l[EVENTS_KEY], listingSlug)
  return (
    // `?at=` (one place's events) needs the request; the list around it
    // doesn't. The fallback is the same screen with no place picked.
    <Suspense fallback={<EventsScreen places={places} />}>
      <EventsScreenConnected places={places} />
    </Suspense>
  )
}
