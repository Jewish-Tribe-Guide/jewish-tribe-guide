'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import ChangeRow from '@/components/changes/ChangeRow'
import { useSetScreenHeader } from '@/lib/headerVisibility'
import { useActiveCommunity, useCommunityTimezone } from '@/lib/communityContext'
import { useChangeLog } from '@/lib/changesContext'
import { useCategories } from '@/lib/useCategories'
import { useNow } from '@/lib/useNow'
import { routes } from '@/lib/routes'
import { TAB_BAR_CLEARANCE } from '@/lib/tabBarClearance'
import { changeTime, newEventDays, newEventsTitle, whatChanged } from '@/lib/whatChanged'
import { whenFieldOf } from '@/lib/whenField'
import { backOr } from '@/lib/backOnSite'

/** One day's new events, newest first, each opening its listing: what the
 *  day's one row in What changed stands for. */
export default function NewEventsScreen({ day, failed }: { day: string; failed: boolean }) {
  const { community } = useActiveCommunity()
  const timezone = useCommunityTimezone()
  const categories = useCategories() ?? []
  const rows = useChangeLog()
  const now = useNow()
  const router = useRouter()

  const eventPages = categories.filter((c) => whenFieldOf(c))
  const found = rows ? newEventDays(whatChanged(rows, timezone), (id) => eventPages.some((c) => c.id === id), timezone).days.find((d) => d.day === day) : undefined
  // Before the visitor's clock is read, the date, never "today".
  const title = found ? newEventsTitle(found.at, now ?? 0, timezone) : 'New events'
  useSetScreenHeader(true, title, backOr(() => router.push(routes.changes(community.slug))))

  const message = failed
    ? 'The events couldn’t be loaded just now. Try again in a minute.'
    : rows !== null && !found
      ? 'No events were added that day.'
      : null

  return (
    <main data-testid="new-events-page" className={`mx-auto w-full max-w-3xl flex-1 px-4 ${TAB_BAR_CLEARANCE} pt-5 sm:px-6 desktop:pb-12 desktop:pt-8 animate-[fadeIn_180ms_ease-out]`}>
      <div className="hidden desktop:block">
        <Link href={routes.changes(community.slug)} className="mb-1.5 block text-[0.9375rem] font-bold text-primary hover:underline">
          ‹ What changed
        </Link>
      </div>
      <h1 className="sr-only text-[2.125rem] font-extrabold leading-tight text-ink desktop:not-sr-only desktop:block">{title}</h1>
      {found && (
        <p data-testid="new-events-count" className="mt-0.5 text-[0.9375rem] text-slate-600 desktop:mt-1.5">
          {found.changes.length} {found.changes.length === 1 ? 'event' : 'events'} added
        </p>
      )}
      {message && <p className="mt-0.5 text-[0.9375rem] text-slate-600 desktop:mt-1.5">{message}</p>}
      {found && (
        <ul className="mt-4 rounded-2xl border border-slate-200 bg-white px-4 [&>li:first-child>div]:border-t-0">
          {found.changes.map((change) => (
            <ChangeRow key={change.id} change={change} categories={categories} communitySlug={community.slug} when={changeTime(change.at, timezone)} />
          ))}
        </ul>
      )}
    </main>
  )
}
