'use client'

import { useEffect, useRef, useState } from 'react'
import { useBodyScrollLock } from '@/lib/useBodyScrollLock'
import { useIsMobile } from '@/lib/useIsMobile'
import Sheet from '@/components/SheetWhenOpened'
import { CHOSEN } from './SortMenu'
import BackIconButton from '@/components/BackIconButton'
// The same order as the list's own groups, so a denomination sits in the
// same place in both.
import { orderForPicking } from '@/lib/listGroups'
import { useDialogFocus } from '@/lib/useDialogFocus'

// ── Every filter a category page has, in one place ───────────────────────────
// Opened from Filters in the list heading (ListHeading), the same place on
// every category page. Open now and each yes/no the category keeps are
// switches; each pick-list is a row of chips that look like switches too:
// white with a border when off, filled blue with a tick when on, and they
// stay on. Example searches under the search box look like searches instead
// (grey, a magnifier), so the two never get mistaken for each other.
//
// "Has" (Oct 13), for a category that keeps an item list (Grocery's items,
// Food's dishes): the 8 most common, each with how many places have it,
// then "All N items" opens every one, A to Z, with a box to find one. A
// search for an item ticks it here, the same as tapping it.
//
// A sheet from the bottom on a phone, a dialog on a wider screen. The list
// updates as each one is switched; "Show N listings" just closes.

export type FilterItems = {
  key: string
  label: string
  /** Every item, with how many listings have it, most first. */
  counts: { tag: string; count: number }[]
  chosen: string[]
}

/** How many of the most common items show before "All N items". */
export const TOP_ITEMS = 8

export type FilterSelect = {
  key: string
  label: string
  values: string[]
  chosen: string[]
  /** Chips in the order given (the Minyanim view's Tefillah, the order a
   *  day goes), not A to Z. */
  ordered?: boolean
}

type Props = {
  isOpen: boolean
  onClose: () => void
  /** Whether the category keeps hours to filter on. */
  hasOpenNow: boolean
  openNow: boolean
  onOpenNow: () => void
  booleans: { key: string; label: string; on: boolean }[]
  onBoolean: (key: string) => void
  selects: FilterSelect[]
  onSelect: (key: string, value: string) => void
  /** "Has": each item list's items. */
  items?: FilterItems[]
  onItem?: (key: string, tag: string) => void
  onClearAll: () => void
  /** What the list holds with these filters: "Show 11 listings". */
  count: number
  /** What the list holds, where it isn't listings: ['minyan', 'minyanim']. */
  units?: [string, string]
}

export default function FiltersSheet(props: Props) {
  const isMobile = useIsMobile()
  // "All N items", A to Z, in place of the rest of the sheet. Held here, not
  // in the body, because it's a step inside the sheet: its name ("Has")
  // takes the sheet's title, with Back before it, the way the "+ Add" box's
  // own steps do. It used to sit under "Filters" as a second heading with a
  // back chip of its own — two titles and two ways back, stacked (Oct 15).
  const [allOf, setAllOf] = useState<string | null>(null)
  const all = props.items?.find((i) => i.key === allOf)
  // Closed and opened again, it starts from the whole list. Reset on the
  // way in rather than the way out, so the phone's sheet doesn't turn back
  // into "Filters" while it slides away.
  const { isOpen, onClose } = props
  const [wasOpen, setWasOpen] = useState(isOpen)
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen)
    if (isOpen) setAllOf(null)
  }
  const title = all ? all.label : 'Filters'
  const back = all ? () => setAllOf(null) : undefined
  const body = <FiltersBody {...props} all={all} onAll={setAllOf} />
  // The sheet's own foot, on a phone and a computer alike, and the same
  // one the Map's Filters has (the owner, Dec 29: the Map's needed
  // scrolling to reach, this one didn't).
  const foot = <ShowButton onClose={onClose} label={`Show ${props.count} ${props.count === 1 ? (props.units ?? UNITS)[0] : (props.units ?? UNITS)[1]}`} />
  const { openNow, booleans, selects, items = [] } = props
  const anyOn = openNow || booleans.some((b) => b.on) || selects.some((s) => s.chosen.length > 0) || items.some((i) => i.chosen.length > 0)
  // On the title's line, across from it, once something is on (a tester,
  // Dec 6). On a line of its own under the title it left an empty gap
  // there whenever nothing was on.
  const clear = !all && anyOn ? <ClearAll onClick={props.onClearAll} /> : null
  // As tall as what it holds, up to the whole screen (the owner, Dec 29):
  // at half it cut the chips off and the first thing to do was pull it
  // up, with nothing behind it to watch; Show says what the choices leave.
  // Drags down to close, like the phone's other sheets (Oct 6).
  return isMobile ? (
    <Sheet isOpen={isOpen} onClose={onClose} title={title} onBack={back} action={clear} size="content" foot={foot}>
      {body}
    </Sheet>
  ) : (
    <FiltersDialog isOpen={isOpen} onClose={onClose} title={title} onBack={back} action={clear} foot={foot}>
      {body}
    </FiltersDialog>
  )
}

/** Clear all, on the Filters title's line. */
export function ClearAll({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="ml-auto shrink-0 cursor-pointer text-sm font-bold text-ink hover:underline">
      Clear all
    </button>
  )
}

function FiltersBody({
  hasOpenNow,
  openNow,
  onOpenNow,
  booleans,
  onBoolean,
  selects,
  onSelect,
  items = [],
  onItem,
  all,
  onAll,
}: Props & { all: FilterItems | undefined; onAll: (key: string) => void }) {
  if (all) return <AllItems key={all.key} items={all} onItem={(tag) => onItem?.(all.key, tag)} />
  return (
    // Open now first, then the category's choices in its fields' order, then
    // its other switches and what it has (the user, Dec 6: "open now as
    // number one").
    <div className="space-y-4">
      {hasOpenNow && <SwitchRow label="Open now" on={openNow} onToggle={onOpenNow} />}
      {selects.map((s) => (
        <fieldset key={s.key} className="space-y-2">
          <legend className={`mb-2 ${FILTER_LABEL}`}>{s.label}</legend>
          <div className="flex flex-wrap gap-2">
            {(s.ordered ? s.values : orderForPicking(s.values)).map((v) => (
              <FilterChip key={v} label={v} on={s.chosen.includes(v)} onToggle={() => onSelect(s.key, v)} />
            ))}
          </div>
        </fieldset>
      ))}
      {booleans.map((b) => (
        <SwitchRow key={b.key} label={b.label} on={b.on} onToggle={() => onBoolean(b.key)} />
      ))}
      {items.map((it) => {
        // The most common, and anything ticked further down the list, so
        // what's on is always in view.
        const top = it.counts.slice(0, TOP_ITEMS)
        const shown = [...top, ...it.counts.filter((c) => it.chosen.includes(c.tag) && !top.includes(c))]
        return (
          <fieldset key={it.key} className="space-y-2">
            <legend className={`mb-2 ${FILTER_LABEL}`}>{it.label}</legend>
            <div className="flex flex-wrap gap-2">
              {shown.map((c) => (
                <FilterChip key={c.tag} label={c.tag} count={c.count} on={it.chosen.includes(c.tag)} onToggle={() => onItem?.(it.key, c.tag)} />
              ))}
            </div>
            {it.counts.length > TOP_ITEMS && (
              <button
                type="button"
                onClick={() => onAll(it.key)}
                className="mt-1 flex cursor-pointer items-center gap-1 text-sm font-bold text-ink hover:underline"
              >
                All {it.counts.length} items
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </button>
            )}
          </fieldset>
        )
      })}
    </div>
  )
}

const UNITS: [string, string] = ['listing', 'listings']

/** Show, with its count: the one blue button in Filters, in the sheet's
 *  foot so it's there however far down the choices go (the user, Dec 12:
 *  "The show button is something you need to scroll for"). */
export function ShowButton({ label, onClose }: { label: string; onClose: () => void }) {
  return (
    <button
      type="button"
      onClick={onClose}
      className="h-12 w-full cursor-pointer rounded-xl bg-primary text-[0.96875rem] font-bold text-white transition-transform active:scale-[0.99]"
    >
      {label}
    </button>
  )
}

/** Every item in one list, A to Z, with how many places have each; the box
 *  finds one. Ticking one here is the same as ticking it in the sheet. Its
 *  name and Back are the sheet's own header, so it opens on the box. */
function AllItems({ items, onItem }: { items: FilterItems; onItem: (tag: string) => void }) {
  const [find, setFind] = useState('')
  const wanted = find.trim().toLowerCase()
  // Opened from partway down the sheet: starts at its own top.
  const top = useRef<HTMLDivElement>(null)
  useEffect(() => {
    top.current?.scrollIntoView?.({ block: 'start' })
  }, [])
  const rows = [...items.counts].sort((a, b) => a.tag.localeCompare(b.tag)).filter((c) => !wanted || c.tag.toLowerCase().includes(wanted))
  return (
    <div ref={top} className="scroll-mt-4 space-y-3" data-testid="all-items">
      <label className="flex h-11 items-center gap-2 rounded-xl border border-slate-300 px-3 focus-within:border-slate-500">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="h-4 w-4 shrink-0 text-slate-400">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        <input
          type="search"
          value={find}
          onChange={(e) => setFind(e.target.value)}
          placeholder="Find an item"
          aria-label="Find an item"
          className="min-w-0 flex-1 bg-transparent text-[0.9375rem] text-ink placeholder:text-slate-400 focus:outline-none"
        />
      </label>
      <ul className="divide-y divide-slate-100 border-y border-slate-100">
        {rows.map((c) => {
          const on = items.chosen.includes(c.tag)
          return (
            <li key={c.tag}>
              <label className="flex h-11 cursor-pointer items-center gap-3">
                <input type="checkbox" checked={on} onChange={() => onItem(c.tag)} className="h-5 w-5 shrink-0 cursor-pointer accent-ink" />
                <span className={`flex-1 text-[0.9375rem] text-ink ${on ? 'font-bold' : ''}`}>{c.tag}</span>
                <span className="text-[0.84375rem] text-slate-500 tabular-nums">{c.count}</span>
              </label>
            </li>
          )
        })}
        {rows.length === 0 && <li className="py-3 text-[0.875rem] text-slate-500">No item called “{find.trim()}”.</li>}
      </ul>
    </div>
  )
}

/** A filter's name, a switch's and a set of choices' alike, so Open now is
 *  the size of Type over its chips (a tester, Dec 6). */
export const FILTER_LABEL = 'text-[0.9375rem] font-bold text-ink'

export function SwitchRow({ label, on, onToggle }: { label: string; on: boolean; onToggle: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <span className={FILTER_LABEL}>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={onToggle}
        className={`relative h-[26px] w-11 shrink-0 cursor-pointer rounded-full transition-colors ${on ? 'bg-ink' : 'bg-white ring-2 ring-inset ring-slate-400'}`}
      >
        {/* Off is an outline with a gray knob, not a gray pill: the flat
            gray read as a switch that doesn't work (a tester, Dec 6). */}
        <span
          aria-hidden="true"
          className={`absolute top-[3px] h-5 w-5 rounded-full transition-[left] ${on ? 'left-[21px] bg-(--color-white) shadow' : 'left-[3px] scale-75 bg-slate-500'}`}
        />
      </button>
    </div>
  )
}

/** One filter as a switch-looking chip: white with a border when off, filled
 *  with the words' colour and a tick when on (Dec 12: blue was the old on). Used in the sheet and, for whatever is switched
 *  on, under the list heading, where a tap switches it off again. */
export function FilterChip({
  label,
  on,
  onToggle,
  dot,
  count,
}: {
  label: string
  on: boolean
  onToggle: () => void
  /** Open now's green dot, while it's off. */
  dot?: boolean
  /** How many listings have it ("Challah 10"). */
  count?: number
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onToggle}
      className={[
        'flex h-[34px] shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border text-[0.84375rem] transition-colors',
        on
          ? `border-ink ${CHOSEN} pl-2.5 pr-3 font-bold`
          : 'border-slate-300 bg-white px-3 font-semibold text-ink hover:bg-slate-50',
      ].join(' ')}
    >
      {on ? (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
          <path d="M20 6 9 17l-5-5" />
        </svg>
      ) : dot ? (
        <span aria-hidden="true" className="mr-0.5 h-[7px] w-[7px] rounded-full bg-green-600" />
      ) : null}
      {label}
      {count !== undefined && <span className={`ml-0.5 font-medium ${on ? 'opacity-75' : 'text-slate-500'}`}>{count}</span>}
    </button>
  )
}

/** The sheet on a wider screen: a dialog over the dimmed list, closed by its
 *  ✕, the backdrop or Escape, like the page's other dialogs. `title` and
 *  `onBack` are for a step inside it ("‹ Has"), as on the phone's sheet. */
export function FiltersDialog({
  isOpen,
  onClose,
  children,
  wide = false,
  title = 'Filters',
  onBack,
  action,
  foot,
}: {
  isOpen: boolean
  onClose: () => void
  children: React.ReactNode
  wide?: boolean
  title?: string
  onBack?: () => void
  /** Clear all, across from the title, before the ✕. */
  action?: React.ReactNode
  /** Pinned under what scrolls, as the phone sheet's foot is. */
  foot?: React.ReactNode
}) {
  useBodyScrollLock(isOpen)
  const dialogRef = useDialogFocus(isOpen)
  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])
  if (!isOpen) return null
  return (
    <div
      className="overlay-in fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 px-4 pt-[12vh]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={title} className={`dialog-in flex max-h-[76vh] w-full flex-col rounded-2xl bg-white shadow-xl ${wide ? 'max-w-xl' : 'max-w-md'}`}>
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div className="flex min-w-0 items-center gap-2">
            {onBack && <BackIconButton onClick={onBack} />}
            <h2 className="truncate text-lg font-extrabold text-ink">{title}</h2>
          </div>
          {action}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-m-2 flex cursor-pointer items-center justify-center rounded-full p-2 text-muted hover:text-slate-700"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-5 pt-4 pb-5">{children}</div>
        {foot && (
          <div data-sheet-foot className="shrink-0 border-t border-slate-200 px-5 pt-3 pb-5">
            {foot}
          </div>
        )}
      </div>
    </div>
  )
}
