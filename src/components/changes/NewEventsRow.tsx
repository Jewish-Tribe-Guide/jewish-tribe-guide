'use client'

import { CategoryGlyph } from '@/lib/categoryIcons'
import { routes } from '@/lib/routes'
import ChatRow from './ChatRow'

/** A day's new events in Activity, as one row (the user, Dec 8): the Events
 *  page's icon in the circle, "12 new events", the page's name under it,
 *  opening that day's events. */
export default function NewEventsRow({ day, count, page, communitySlug, when }: { day: string; count: number; page: { id: string; icon?: string; label?: string } | null; communitySlug: string; when: string }) {
  return (
    <ChatRow
      testId="new-events-day"
      picture={
        <span aria-hidden="true" className="grid h-[52px] w-[52px] place-items-center rounded-full border border-slate-200 bg-white text-primary">
          <CategoryGlyph categoryId={page?.id} icon={page?.icon ?? 'calendar'} className="h-6 w-6" />
        </span>
      }
      name={`${count} new ${count === 1 ? 'event' : 'events'}`}
      when={when}
      line={page?.label ?? 'Events'}
      href={routes.newEvents(communitySlug, day)}
    />
  )
}
