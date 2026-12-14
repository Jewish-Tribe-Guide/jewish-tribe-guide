'use client'

import { useSetTabHeader } from '@/lib/headerVisibility'
import { useTabLabel } from '@/lib/useTabLabel'
import ChangeRow from '@/components/changes/ChangeRow'
import { useActiveCommunity, useCommunityTimezone } from '@/lib/communityContext'
import { useChangeLog } from '@/lib/changesContext'
import { useCategories } from '@/lib/useCategories'
import { useNow } from '@/lib/useNow'
import { CHANGES_PAGE_DAYS, chatWhen, changesWithin, newEventDays, whatChanged, type Change, type NewEventsDay } from '@/lib/whatChanged'
import { whenFieldOf } from '@/lib/whenField'
import NewEventsRow from '@/components/changes/NewEventsRow'
import { getCategoryColor } from '@/lib/categoryColor'
import { TAB_BAR_CLEARANCE } from '@/lib/tabBarClearance'
import PhotoHeader from '@/components/PhotoHeader'
import ValidatedRow from '@/components/changes/ValidatedRow'
import type { NightRow } from '@/lib/validatedNights'

type Item = { at: string; change: Change } | { at: string; night: NightRow } | { at: string; events: NewEventsDay }
import SuggestListingCard from '@/components/home/SuggestListingCard'

/** The What changed page's client half: the changes by day, in the
 *  community's time, against the visitor's clock (so the days are right
 *  however long the page was cached). */
export default function ChangesScreen({ failed, nights = [] }: { failed: boolean; nights?: readonly NightRow[] }) {
  // A phone's header says which tab this is (the user, Nov 16).
  useSetTabHeader(useTabLabel('changes', 'What changed'))
  const { community } = useActiveCommunity()
  const timezone = useCommunityTimezone()
  const categories = useCategories() ?? []
  const rows = useChangeLog()
  const now = useNow()

  const changes = rows && now !== null ? changesWithin(whatChanged(rows, timezone), now, CHANGES_PAGE_DAYS) : null
  // Each night is a row of its own under its day, at the time it ran,
  // among the changes (the user, Nov 17: "part of the activity things just
  // at the time that it happened").
  const since = now === null ? 0 : now - CHANGES_PAGE_DAYS * 86_400_000
  // A day's new events are one row, at its latest approval (the user, Dec 8).
  const eventPages = categories.filter((c) => whenFieldOf(c))
  const { changes: shown, days: eventDays } = newEventDays(changes ?? [], (id) => eventPages.some((c) => c.id === id), timezone)
  const items: Item[] = changes === null ? [] : [
    ...shown.map((change) => ({ at: change.at, change })),
    ...eventDays.map((events) => ({ at: events.at, events })),
    ...nights.filter((n) => Date.parse(n.at) >= since && Date.parse(n.at) <= now!).map((night) => ({ at: night.at, night })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  const message = failed
    ? 'The changes couldn’t be loaded just now. Try again in a minute.'
    : changes !== null && changes.length === 0
      ? `Nothing’s changed in the last ${CHANGES_PAGE_DAYS} days.`
      : null

  return (
    <main className={`mx-auto w-full max-w-3xl flex-1 px-4 ${TAB_BAR_CLEARANCE} pt-5 sm:px-6 desktop:pb-12 desktop:pt-8 animate-[fadeIn_180ms_ease-out]`}>
      {/* Board W11 (the user, Nov 15): a computer's top is the category
          pages' photo with the title on it. The count went Dec 12 (board
          whatsapp-plain, 5): a chat list says when on each row. */}
      <PhotoHeader title="What changed">
        <div data-testid="changes-page">
          {/* A phone's title is the header's (useSetTabHeader, the user,
              Nov 16); this h1 is for a screen reader. */}
          <h1 className="sr-only desktop:hidden">What changed</h1>
          {message && <p className="text-[0.9375rem] leading-snug text-slate-600 desktop:text-base">{message}</p>}
          {changes === null && !failed && (
            <div aria-hidden="true" className="mt-6 space-y-3 desktop:mt-0">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          )}
          {items.length > 0 && (
            // Activity as WhatsApp's chat list (the user, Dec 12): newest
            // first, no day headings, each row saying when at its right. A
            // computer: in a white box, Suggest a listing beside it.
            <div className="desktop:grid desktop:grid-cols-[minmax(0,1fr)_340px] desktop:items-start desktop:gap-8">
              <div>
              <ul data-testid="changes-box" className="-mx-4 pl-4 sm:-mx-6 sm:pl-6 desktop:mx-0 desktop:rounded-2xl desktop:bg-white desktop:border desktop:border-slate-200 desktop:py-1 desktop:pl-5">
                {items.map((item) => {
                  const when = chatWhen(item.at, now!, timezone)
                  return 'night' in item ? (
                    <ValidatedRow key={`night-${item.night.key}`} night={item.night} communitySlug={community.slug} when={when} />
                  ) : 'events' in item ? (
                    <NewEventsRow
                      key={`events-${item.events.day}`}
                      day={item.events.day}
                      count={item.events.changes.length}
                      page={eventPages.find((c) => c.id === item.events.changes[0].listing.category) ?? null}
                      color={getCategoryColor(categories, item.events.changes[0].listing.category)}
                      communitySlug={community.slug}
                      when={when}
                    />
                  ) : (
                    <ChangeRow key={item.change.id} change={item.change} categories={categories} communitySlug={community.slug} when={when} chat />
                  )
                })}
              </ul>
              {/* Where someone asking "is that all?" has scrolled to (the
                  user, Dec 14). Not when the top already says the 30 days. */}
              {!message && (
                <p data-testid="changes-window" className="mt-4 text-center text-[0.9375rem] text-slate-500 desktop:text-sm">
                  That’s the last {CHANGES_PAGE_DAYS} days.
                </p>
              )}
              </div>
              <aside data-testid="changes-suggest" className="sticky top-24 hidden desktop:block">
                <SuggestListingCard line={false} />
              </aside>
            </div>
          )}
        </div>
      </PhotoHeader>
    </main>
  )
}
