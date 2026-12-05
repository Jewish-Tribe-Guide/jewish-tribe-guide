'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useSetTabHeader } from '@/lib/headerVisibility'
import { useTabLabel } from '@/lib/useTabLabel'
import { useActiveCommunity, useCommunityTimezone } from '@/lib/communityContext'
import { useNow } from '@/lib/useNow'
import { dayInTimezone } from '@/lib/isoDay'
import { eventTimeText } from '@/lib/events'
import { eventRows, eventsByDay, eventSourceLine, type EventPlace, type EventRow } from '@/lib/eventsPage'
import { routes } from '@/lib/routes'
import { TAB_BAR_CLEARANCE } from '@/lib/tabBarClearance'
import PhotoHeader from '@/components/PhotoHeader'
import { ChevronRightIcon, CloseIcon } from '@/components/icons'

/** The Events page with `?at=` read: one place's events when it names one. */
export function EventsScreenConnected({ places }: { places: readonly EventPlace[] | null }) {
  return <EventsScreen places={places} at={useSearchParams().get('at')} />
}

/** Every place's coming events, by day (board E1b): the days against the
 *  visitor's clock in the community's time, so they're right however long
 *  the page was cached. `places` null: the listings failed to load. */
export default function EventsScreen({ places, at = null }: { places: readonly EventPlace[] | null; at?: string | null }) {
  useSetTabHeader(useTabLabel('events', 'Events'))
  const { community } = useActiveCommunity()
  const timezone = useCommunityTimezone()
  const now = useNow()
  const today = now === null ? null : dayInTimezone(timezone, now)
  const rows = places && today ? eventRows(places, today, at) : null
  const days = rows && today ? eventsByDay(rows, today) : []
  const place = at ? places?.find((p) => p.id === at) : null

  const count = rows && rows.length > 0 ? `${rows.length} coming up` : null
  const message =
    places === null
      ? 'The events couldn’t be loaded just now. Try again in a minute.'
      : rows !== null && rows.length === 0
        ? place
          ? `Nothing coming up at ${place.name}.`
          : 'No events coming up.'
        : null

  return (
    <main className={`mx-auto w-full max-w-3xl flex-1 px-4 ${TAB_BAR_CLEARANCE} pt-5 sm:px-6 desktop:pb-12 desktop:pt-8 animate-[fadeIn_180ms_ease-out]`}>
      <PhotoHeader eyebrow={count} title="Events">
        <div data-testid="events-page">
          <div className="desktop:hidden">
            {/* A phone's title is the header's (useSetTabHeader); this h1 is
                for a screen reader. */}
            <h1 className="sr-only">Events</h1>
            <p data-testid="events-count" className="mt-0.5 min-h-[1.375em] text-[0.9375rem] leading-snug text-slate-600">
              {count}
            </p>
          </div>
          {at && (
            // One place's events, from its listing's "Events here": the
            // place as a tag, its × the whole list.
            <Link
              href={routes.events(community.slug)}
              data-testid="events-place-tag"
              aria-label={`Show every place's events, not only ${place?.name ?? 'this place'}'s`}
              className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-full bg-primary/10 px-3 text-sm font-semibold text-primary hover:bg-primary/15 desktop:mb-3 desktop:mt-0"
            >
              At {place?.name ?? 'one place'}
              <CloseIcon className="h-4 w-4" />
            </Link>
          )}
          {message && <p className="mt-3 text-[0.9375rem] leading-snug text-slate-600 desktop:text-base">{message}</p>}
          {rows === null && places !== null && (
            <div aria-hidden="true" className="mt-6 space-y-3 desktop:mt-0">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          )}
          {days.length > 0 && (
            <div data-testid="events-box" className="desktop:rounded-2xl desktop:border desktop:border-slate-200 desktop:bg-white desktop:px-6 desktop:pb-2 desktop:pt-1">
              {days.map(({ date, heading, rows: onDay }, i) => (
                <section key={date} data-testid="events-day" className={`mt-5 desktop:mt-0 desktop:pt-4 ${i > 0 ? 'desktop:mt-2' : ''}`}>
                  <h2 className="text-[0.8125rem] font-extrabold uppercase tracking-[0.05em] text-slate-500">{heading}</h2>
                  <ul className="mt-2 divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white desktop:mt-1 desktop:rounded-none desktop:border-0 desktop:border-t desktop:bg-transparent">
                    {onDay.map((row) => (
                      <EventRowItem key={`${row.place.id}:${row.event.id}`} row={row} communitySlug={community.slug} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>
      </PhotoHeader>
    </main>
  )
}

/** One event: its time, its name, its place, and where we read it. Opens
 *  the place with the event on top (TappedEvent). */
function EventRowItem({ row: { event, place }, communitySlug }: { row: EventRow; communitySlug: string }) {
  const time = eventTimeText({ start: event.start })
  const until = event.start && event.end ? `to ${eventTimeText({ start: event.end })}` : null
  const source = eventSourceLine(event)
  const href = `${routes.listing(communitySlug, place.category, place.slug)}?event=${encodeURIComponent(event.id)}`
  return (
    <li data-testid="event-row">
      <Link href={href} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50 desktop:px-0">
        <span className="w-[4.5rem] shrink-0 self-start">
          <span className="block text-[1.03125rem] font-extrabold text-slate-900">{time}</span>
          {until && <span className="block text-[0.8125rem] text-slate-500">{until}</span>}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[0.9375rem] font-bold text-slate-900">{event.name}</span>
          <span className="block text-[0.84375rem] text-slate-600">{[place.name, event.where, event.forWhom && `For ${event.forWhom}`].filter(Boolean).join(' · ')}</span>
          {source && <span className="mt-0.5 block text-[0.8125rem] text-slate-500">{source}</span>}
        </span>
        <ChevronRightIcon className="h-5 w-5 shrink-0 text-slate-400" />
      </Link>
    </li>
  )
}
