'use client'

import { CategoryGlyph } from '@/lib/categoryIcons'
import { routes } from '@/lib/routes'
import { categoryCircleStyle } from '@/lib/categoryCircle'
import ChatRow from './ChatRow'

/** A day's new events in Activity, as one row (the user, Dec 8): the Events
 *  page's icon in the circle, "12 new events", the page's name under it,
 *  opening that day's events. The circle is the page's colour, as a single
 *  event's is (the user, Dec 13; it was white with a blue icon). */
export default function NewEventsRow({ day, count, page, color, communitySlug, when }: { day: string; count: number; page: { id: string; icon?: string; label?: string } | null; color: string; communitySlug: string; when: string }) {
  return (
    <ChatRow
      testId="new-events-day"
      picture={
        <span aria-hidden="true" data-testid="new-events-icon" className="category-circle grid h-[52px] w-[52px] place-items-center rounded-full" style={categoryCircleStyle(color)}>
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
