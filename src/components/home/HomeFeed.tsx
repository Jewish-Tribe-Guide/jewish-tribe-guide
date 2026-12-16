'use client'

// The computer home's middle under Right now (board T5, Dec 16): a place
// of the day, this week's events when there are any, and yesterday's
// place, each a post with a line between. Rules in homeFeed.ts. Only what
// the site holds: a place's description is Google's and says so.
import Link from 'next/link'
import type { DirectoryResource } from '@/types'
import type { CategoryConfig } from '@/lib/categories'
import { routes } from '@/lib/routes'
import { listingSlug } from '@/lib/listingSlug'
import { listingRowFacts, initialsOf } from '@/lib/listingRow'
import { milesText, type LatLng } from '@/lib/geo'
import { dayInTimezone } from '@/lib/isoDay'
import { getCategoryColor } from '@/lib/categoryColor'
import { whenTimeText, readHost, hostFieldsOf } from '@/lib/whenField'
import { eventsThisWeek, placesOfTheDay, type FeedEvent, type FeedPlace } from '@/lib/homeFeed'
import { TONE, milesFrom, photoOf } from '@/components/home/PinnedPlaces'
import CategoryIcon from '@/components/CategoryIcon'
import { CalendarIcon, ChevronRightIcon } from '@/components/icons'

const POST = 'flex gap-3 border-t border-slate-200 py-4'
const DAY = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' })

export default function HomeFeed({
  listings,
  categories,
  communitySlug,
  timezone,
  now,
  from,
}: {
  listings: DirectoryResource[] | null
  categories: CategoryConfig[]
  communitySlug: string
  timezone: string
  now: number | null
  from: LatLng
}) {
  // Nothing until the page knows the day: the pick is by date.
  if (!listings || now === null) return null
  const today = dayInTimezone(timezone, now)
  const places = placesOfTheDay(listings, categories, today)
  const events = eventsThisWeek(listings, categories, today)
  if (!places.today && events.length === 0) return null
  return (
    <div data-testid="home-feed" className="mt-6 -mx-5">
      {places.today && <PlacePost place={places.today} label="Place of the day" categories={categories} communitySlug={communitySlug} now={now} from={from} />}
      {events.length > 0 && <EventsPost events={events} communitySlug={communitySlug} from={from} />}
      {places.yesterday && <PlacePost place={places.yesterday} label="Place of the day · yesterday" categories={categories} communitySlug={communitySlug} now={now} from={from} />}
    </div>
  )
}

function PlacePost({ place, label, categories, communitySlug, now, from }: { place: FeedPlace; label: string; categories: CategoryConfig[]; communitySlug: string; now: number; from: LatLng }) {
  const { item, category } = place
  const facts = listingRowFacts(item, category, new Date(now), {})
    .filter((f) => !f.ownLine && ['open', 'caution', 'closed', 'opens'].includes(f.tone))
    .slice(0, 1)
  const miles = category.hasAddress === false ? null : milesFrom(from, item)
  const parts = [...facts.map((f) => ({ text: f.text, className: TONE[f.tone] })), { text: category.label, className: '' }, ...(miles != null ? [{ text: milesText(miles), className: '' }] : [])]
  return (
    <Link href={routes.listing(communitySlug, category.id, listingSlug(item))} prefetch={false} className={`${POST} px-5 hover:bg-slate-50`} data-testid="feed-place">
      <CategoryIcon icon={category.icon} categoryId={category.id} iconImageUrl={photoOf(item)} initials={initialsOf(item.name)} shape="circle" color={getCategoryColor(categories, category.id)} className="h-10 w-10 shrink-0 text-base" sizePx={40} />
      <span className="min-w-0 flex-1">
        <span className="block text-[0.9375rem]">
          <span className="font-bold text-ink">{item.name}</span>
          <span className="text-muted"> · {label}</span>
        </span>
        <span className="mt-0.5 block text-[0.9375rem] text-ink">{place.description}</span>
        <span className="mt-1 block text-[0.875rem] text-muted">
          {parts.map((f, i) => (
            <span key={i}>
              {i > 0 && ' · '}
              <span className={f.className}>{f.text}</span>
            </span>
          ))}
        </span>
        <span className="mt-1 block text-[0.75rem] text-muted">Description from Google</span>
      </span>
    </Link>
  )
}

function EventsPost({ events, communitySlug, from }: { events: FeedEvent[]; communitySlug: string; from: LatLng }) {
  const shown = events.slice(0, 4)
  const page = events[0]!.category
  return (
    <section className={`${POST} px-5`} data-testid="feed-events">
      <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-muted">
        <CalendarIcon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-[0.9375rem]">
          <span className="font-bold text-ink">This week</span>
          <span className="text-muted"> · {page.pluralLabel}</span>
        </h2>
        <ul className="mt-3 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200">
          {shown.map((ev) => {
            const host = hostFieldsOf(ev.category).map((k) => readHost((ev.item as Record<string, unknown>)[k])).find(Boolean)
            const miles = milesFrom(from, ev.item)
            const line = [whenTimeText(ev.when), host?.name, miles != null ? milesText(miles) : null].filter(Boolean).join(' · ')
            const noon = new Date(`${ev.when.date}T12:00:00Z`)
            return (
              <li key={ev.item.id}>
                <Link href={routes.listing(communitySlug, ev.category.id, listingSlug(ev.item))} prefetch={false} className="flex items-center gap-4 px-4 py-3 hover:bg-slate-50">
                  <span className="w-9 shrink-0 text-center leading-none">
                    <span className="block text-[0.75rem] font-bold text-red-700">{DAY.format(noon)}</span>
                    <span className="mt-1 block text-[1.25rem] font-bold text-ink">{noon.getUTCDate()}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.9375rem] font-bold text-ink">{ev.item.name}</span>
                    {line && <span className="block truncate text-[0.875rem] text-muted">{line}</span>}
                  </span>
                  <ChevronRightIcon className="h-4 w-4 shrink-0 text-slate-400" />
                </Link>
              </li>
            )
          })}
        </ul>
        {events.length > shown.length && (
          <Link href={routes.slug(communitySlug, page.id)} className="mt-3 inline-block text-[0.9375rem] text-primary hover:underline">
            All {events.length} this week
          </Link>
        )}
      </div>
    </section>
  )
}
