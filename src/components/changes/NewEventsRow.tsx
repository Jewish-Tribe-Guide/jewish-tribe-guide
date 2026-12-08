'use client'

import Link from 'next/link'
import { ChevronRightIcon } from '@/components/icons'
import { CategoryGlyph } from '@/lib/categoryIcons'
import { routes } from '@/lib/routes'

/** A day's new events in What changed, as one quiet row (the user, Dec 8),
 *  shaped like a night's Validated row: the Events page's icon on a small
 *  tile, "12 new events · 4 PM", opening that day's events. */
export default function NewEventsRow({ day, count, page, communitySlug, when }: { day: string; count: number; page: { id: string; icon?: string } | null; communitySlug: string; when: string }) {
  return (
    <li data-testid="new-events-day">
      <div className="relative flex items-center gap-3 border-t border-slate-100 py-2.5 hover:bg-slate-50">
        <span aria-hidden="true" className="ml-0.5 grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-[9px] border border-slate-200 bg-white text-primary">
          <CategoryGlyph categoryId={page?.id} icon={page?.icon ?? 'calendar'} className="h-[18px] w-[18px]" />
        </span>
        <Link
          href={routes.newEvents(communitySlug, day)}
          prefetch={false}
          className="min-w-0 flex-1 text-[0.875rem] leading-snug text-slate-500 after:absolute after:inset-0 after:content-['']"
        >
          <span className="font-semibold text-slate-700">
            {count} new {count === 1 ? 'event' : 'events'}
          </span>
          <span> · {when}</span>
        </Link>
        <ChevronRightIcon className="h-4 w-4 shrink-0 text-slate-400" />
      </div>
    </li>
  )
}
