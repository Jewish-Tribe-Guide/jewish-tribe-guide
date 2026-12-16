'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import SortMenu, { headingButton } from './SortMenu'

// ── The list's own heading: what it is, how many, and how it's arranged ─────
// "57 listings   Filters  Sort Popularity ▾". Above the list is for asking
// (the search box, CategoryAsk); this heading is for arranging, the same
// place on every category page: Filters, which opens the one sheet holding
// every filter (FiltersSheet), and Sort.
//
// No line of chips under it for the filters that are on: the Filters
// button turns solid blue with how many, and the sheet shows which. A word
// typed in the search that reads as a filter ("dairy") counts there too
// and shows ticked; the word itself is in the box (the user, Oct 10).
//
// Filters and Sort are outlined buttons a thumb can find, 40px tall; as
// bold blue words they were hard to hit on a phone (the user, Oct 10).
// On a phone the buttons sit 16px under the search box and further from
// the list, 20px to a card's edge or 16px to a row, so the search and the
// buttons read as one set of controls, as WhatsApp's search and chips do
// (the user, Dec 11). A computer keeps its own spacing.

type Props = {
  /** The first group's name, or what closed groups are grouped by ("By
   *  denomination"); none for one ungrouped list. */
  label?: string
  /** In place of the count, saying there's no list: "Nothing in Food"
   *  over the categories a search named (board P6). */
  title?: string
  /** The number beside it: the first group's, or the whole list's. */
  count: number
  /** "14 listings" rather than a bare "14": for the whole list, not a group. */
  noun?: boolean
  /** How many the whole list holds, whatever the heading shows. */
  total: number
  /** Filters, with how many are on; absent where the category keeps none. */
  filters?: { active: number; onOpen: () => void }
  /** Sort, where there's more than one way to (likes on). */
  sort?: { byPopular: boolean; onSelect: (byPopular: boolean) => void }
  /** In place of the count: Synagogues' "By synagogue | By time" switch
   *  (MinyanSwitch), which says the count itself. */
  lead?: ReactNode
  /** "Show map", at the right end, once the map beside the list has been
   *  hidden. Only on a screen wide enough to show it. */
  onShowMap?: () => void
  /** "Map", between Filters and Sort on a phone only: the Map tab on these
   *  places, with a way back (board G1, Nov 16; order and no symbol, the
   *  user, Nov 17). A computer has the map beside the list instead. */
  mapHref?: string
  /** What the list holds, where it isn't listings: ['eruv', 'eruvim']. */
  units?: [string, string]
  /** Said after the count, quieter: the Minyanim view's "left today". */
  suffix?: string
  /** The rows are cards, which draw an edge: 4px more under the buttons. */
  cards?: boolean
}

export default function ListHeading({ label, title, count, noun = !label, total, filters, sort, lead, onShowMap, mapHref, units = ['listing', 'listings'], suffix, cards = false }: Props) {
  const countText = noun ? `${count} ${count === 1 ? units[0] : units[1]}` : String(count)
  // With Map in the row, on a phone the buttons have the line to
  // themselves, so Filters, Map and Sort fit at 360 (measured Nov 17). A
  // bare count goes, the rows say it; a group's name ("Open now · 57")
  // heads the first group, so it moves under the buttons. Without Map (the
  // eruv list) nothing changes.
  const makeRoom = !!mapHref && !suffix
  const headingClass = !makeRoom ? '' : label ? 'order-last basis-full pt-2 lg:order-none lg:basis-auto lg:pt-0' : 'hidden lg:block'
  // On a phone, Filters and Map are always on the left, and the right holds
  // what arranges the list: Sort, Synagogues' switch, or nothing (the user,
  // Nov 17: "always know that filter and map are on the left"). The
  // buttons' group dissolves into the row there (`contents`) and the right
  // one is pushed to the edge. The switch comes after the buttons in the
  // page itself, so a screen reader and Tab meet it where it's seen; a
  // computer, as before, shows it first (`lg:order-first`), the buttons at
  // the right.
  const rightOnPhone = makeRoom ? 'max-lg:ml-auto' : ''
  return (
    <div data-testid="list-heading" data-total={total} className={`pb-2 pt-2 max-lg:-mt-0.5 max-lg:pt-0 ${cards ? 'max-lg:pb-[18px]' : 'max-lg:pb-3.5'}`}>
      {/* Wraps rather than running off the side of a narrow phone. */}
      <div className={`flex min-h-9 flex-wrap items-center gap-x-2 lg:gap-x-3 ${makeRoom ? 'lg:justify-between' : 'justify-between'}`}>
        {!lead && (
        <h2 className={`shrink-0 text-[0.9375rem] font-bold text-ink ${headingClass}`}>
          {title ? (
            title
          ) : label ? (
            <>
              {label} <span className="font-medium text-slate-500">· {countText}</span>
            </>
          ) : (
            countText
          )}
          {suffix && <span className="font-medium text-slate-500"> {suffix}</span>}
        </h2>
        )}
        <div className={makeRoom ? 'contents lg:ml-auto lg:flex lg:items-center lg:gap-2' : 'ml-auto flex items-center gap-2'}>
          {filters && (
            <button
              type="button"
              onClick={filters.onOpen}
              aria-haspopup="dialog"
              className={headingButton(filters.active > 0)}
            >
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="h-3.5 w-3.5">
                  <path d="M20 7h-9" />
                  <path d="M14 17H5" />
                  <circle cx="17" cy="17" r="3" />
                  <circle cx="7" cy="7" r="3" />
                </svg>
                Filters
                {filters.active > 0 && (
                  <span className="ml-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-white px-1 text-[0.6875rem] font-bold text-ink">
                    {filters.active}
                  </span>
                )}
            </button>
          )}
          {/* Map is a word only: its symbol made the row busy (the user,
              Nov 17). Between Filters and Sort, Sort's menu at the end.
              Wider than the word needs, 20px a side ("more oval"), from 390
              wide: below that Synagogues' row has no room for it. */}
          {mapHref && (
            <Link href={mapHref} data-testid="list-map" className={`${headingButton()} min-[390px]:px-5 lg:hidden`}>
              Map
            </Link>
          )}
          {sort && (
            <span className={`flex ${rightOnPhone}`}>
              <SortMenu byPopular={sort.byPopular} onSelect={sort.onSelect} />
            </span>
          )}
          {onShowMap && (
            <span className="hidden lg:flex">
              <TextAction>
                <button type="button" onClick={onShowMap} className="flex cursor-pointer items-center gap-1 whitespace-nowrap">
                  <MapGlyph className="h-4 w-4" />
                  Show map
                </button>
              </TextAction>
            </span>
          )}
        </div>
        {lead && (
          <div data-testid="list-lead" className={`flex ${makeRoom ? `lg:order-first ${sort ? '' : rightOnPhone}` : 'order-first'}`}>
            {lead}
          </div>
        )}
      </div>
    </div>
  )
}

/** Each open group after the first, whose heading is the list's own:
 *  "Not open now · 16". */
export function GroupHeading({ label, count }: { label: string; count: number }) {
  return (
    <h2 className="pb-2 pt-6 text-[0.9375rem] font-bold text-ink">
      {label} <span className="font-medium text-slate-500">· {count}</span>
    </h2>
  )
}

/** A closed group: one line, the same size for every group whatever it
 *  holds, with its count and nearest place. A tap opens it. */
export function ClosedGroupLine({
  label,
  count,
  nearest,
  open,
  onToggle,
  controls,
}: {
  label: string
  count: number
  nearest?: string
  open: boolean
  onToggle: () => void
  /** The id of the rows it opens. */
  controls: string
}) {
  // A heading on the page, not a box (the user's note 10, Oct 10): boxed,
  // a group looked like a place's card, and opening one read as opening a
  // place. The only cards on the page are places now.
  return (
    <h2>
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
      className="flex w-full cursor-pointer items-center gap-3 border-b border-slate-300 px-1 py-3 text-left"
    >
      <span className="min-w-0 flex-1">
        <span className={`block text-[1.03125rem] font-extrabold text-ink`}>
          {label} <span className="font-medium text-slate-500">· {count}</span>
        </span>
        {/* Open, its rows say it themselves. */}
        {nearest && !open && <span className="mt-0.5 block truncate text-[0.8125rem] text-slate-500">Nearest: {nearest}</span>}
      </span>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        // Down while closed, up once open: it opens in place. A chevron
        // pointing right goes to another page (“Minyanim by time”, Oct 6).
        className={`h-[18px] w-[18px] shrink-0 transition-transform ${open ? '-rotate-90 text-ink' : 'rotate-90 text-slate-500'}`}
      >
        <path d="m9 18 6-6-6-6" />
      </svg>
    </button>
    </h2>
  )
}

function MapGlyph({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z" />
      <path d="M9 4v14" />
      <path d="M15 6v14" />
    </svg>
  )
}

function TextAction({ children }: { children: ReactNode }) {
  return <span className="flex shrink-0 items-center py-1.5 text-[0.84375rem] font-bold text-primary">{children}</span>
}
