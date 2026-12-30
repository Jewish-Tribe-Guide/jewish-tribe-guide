'use client'

import { useSlideOnce } from '@/lib/useSlideOnce'
import { useEffect, useState, type ReactNode } from 'react'
import type { DirectoryResource } from '@/types'
import type { CategoryConfig } from '@/lib/categories'
import type { SearchFound } from '@/lib/askSearch'
import MapPlaceDetail from '@/components/map/MapPlaceDetail'
import { ChevronLeftIcon, ChevronRightIcon } from '@/components/icons'
import { OnwardSection, type Onward } from './ListingView'

// ── An opened listing on desktop ─────────────────────────────────────────────
// It takes the list's column, and the map stays beside it, centred on the
// place with its pin lit (agreed Sep 30; it used to open in a dialog over
// both). Back returns to the list where it was; ‹ › step through the list
// as it's shown, as the arrow keys do.
//
// With the map hidden, or in a category with no map at all (WhatsApp
// groups), the listing is one column under the search box, in the same
// order as everywhere, and the places nearby sit where the map would be.
import type { HostedEditor } from './ListingEditor'

type Props = {
  item: DirectoryResource
  category: CategoryConfig
  color: string
  place: string | null
  found: SearchFound | null
  upvote?: ReactNode
  onward: Onward
  /** Where back goes: "Synagogues", or "Minyanim by time". */
  backLabel: string
  onBack: () => void
  /** Where it is in the list as shown: "12 of 73". */
  position: { index: number; total: number }
  onStep: (direction: 1 | -1) => void
  /** The map isn't beside it: hidden, or the category has none. */
  alone: boolean
  /** Brings a hidden map back; left out where there's no map to show. */
  onShowMap?: () => void
  /** A phone that arrived from a link: the listing is the page, and the
   *  site header's back arrow goes to the list, so no bar of its own. */
  phone?: boolean  /** A phone's page: hears the editor's title and Back while Edit listing
   *  has the page, so the site header can be them (one header, one Back;
   *  the owner, Dec 29: "‹ Grocery" stood over a second "‹ Edit listing"). */
  onEditor?: (editor: HostedEditor | null) => void
  /** A phone's page opened from its list: it slides in from the right. */
  slideIn?: boolean
}

export default function ListingColumn({ item, category, color, place, found, upvote, onward, backLabel, onBack, position, onStep, alone, onShowMap, phone = false, onEditor, slideIn = false }: Props) {
  // Editing (Oct 11): the bar and the places beside it are about the
  // listing, and each one left the edit without a word, what was changed
  // lost. The editor's own ‹ is the way back.
  const [editing, setEditing] = useState(false)
  // A phone's page, editing: Send is pinned to the bottom of the screen,
  // where the tab bar was (it steps aside: the header's `task`). It ended
  // the page, under the bar (the owner, Dec 29).
  const [sendSlot, setSendSlot] = useState<HTMLElement | null>(null)
  const hasPrev = position.index > 0
  const hasNext = position.index < position.total - 1

  // Escape goes back to the list, and ← → step through it, as they did in
  // the dialog. Not while editing (the form's own fields want the arrows),
  // and never from inside a text field.
  useEffect(() => {
    if (phone) return
    const onKey = (e: KeyboardEvent) => {
      // A dialog over the listing (Tell us about it, L2) has its own Escape;
      // closing the listing under it too left the box standing over the
      // list (tracker 115). So has a day's box beside its row (RowPopover,
      // Dec 16): Escape closes the box, the arrows scroll it.
      if ((e.target as Element | null)?.closest?.('[aria-modal="true"], [role="dialog"]')) return
      // While editing, Escape steps back one level (out of Request removal
      // into the edit, out of the edit to the listing), as Back does: the
      // editor's levels are entries (useEditorInAddress).
      if (editing) {
        if (e.key === 'Escape') window.history.back()
        return
      }
      const target = e.target as HTMLElement | null
      if (target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)) return
      if (e.key === 'Escape') onBack()
      else if (e.key === 'ArrowLeft' && hasPrev) onStep(-1)
      else if (e.key === 'ArrowRight' && hasNext) onStep(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onBack, onStep, hasPrev, hasNext, phone, editing])

  // Its slide in, once, as it's opened from its list.
  const entering = useSlideOnce(slideIn)

  const bar = <ListingBar backLabel={backLabel} onBack={onBack} position={position} onStep={onStep} onShowMap={onShowMap} />

  const listing = (
    <MapPlaceDetail
      item={item}
      category={category}
      color={color}
      place={place}
      found={found}
      upvote={upvote}
      onward={onward}
      wide
      onEditingChange={setEditing}
      // Beside the listing instead, where there's room for it.
      onwardClassName={alone ? 'lg:hidden' : ''}
    />
  )

  if (phone) {
    return (
      <section aria-label={item.name} data-testid="listing-page" className={`${editing ? 'pt-1 pb-24' : 'pt-1'} ${entering.sliding ? 'slide-in-forward' : ''}`} onAnimationEnd={entering.onAnimationEnd}>
        <MapPlaceDetail
          item={item}
          category={category}
          color={color}
          place={place}
          found={found}
          upvote={upvote}
          onward={onward}
          titleAs="h1"
          mapTile
          onEditingChange={setEditing}
          onEditor={onEditor}
          editorTitleByHost={!!onEditor}
          editorSendSlot={onEditor ? sendSlot : null}
          slides
        />
        {editing && onEditor && (
          <div
            ref={setSendSlot}
            data-testid="page-foot"
            className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] empty:hidden"
          />
        )}
      </section>
    )
  }

  return (
    <section aria-label={item.name} data-testid="listing-column">
      {!editing && bar}
      {alone ? (
        <div className="lg:grid lg:grid-cols-[minmax(0,720px)_384px] lg:justify-between lg:gap-12">
          <div className="min-w-0">{listing}</div>
          <div className={editing ? 'hidden' : 'hidden lg:block'}>
            <div className="sticky top-[calc(var(--chrome-top)+1rem)]">
              <OnwardSection item={item} category={category} color={color} onward={onward} aside />
            </div>
          </div>
        </div>
      ) : (
        listing
      )}
    </section>
  )
}

/** The way back to the list and the steps through it, over an opened
 *  listing: "‹ Synagogues", and ‹ 12 of 73 ›. Also the Eruv page's. */
export function ListingBar({ backLabel, onBack, position, onStep, onShowMap }: { backLabel: string; onBack: () => void; position: { index: number; total: number }; onStep: (direction: 1 | -1) => void; onShowMap?: () => void }) {
  const hasPrev = position.index > 0
  const hasNext = position.index < position.total - 1
  // Quiet (Oct 6): the way back is "‹ Synagogues", where the page's title
  // was, and ‹ › are the arrow keys' small mouse version. It was a bar,
  // "‹ Back to Synagogues", ringed arrows, a rule under it, under the whole
  // list's search box and examples.
  const step = 'flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-muted transition-colors hover:bg-slate-200/60 hover:text-slate-700 disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent'

  return (
    <div className="mb-4 flex items-center justify-between gap-3" data-testid="listing-column-bar">
      <button type="button" onClick={onBack} className="-ml-1 flex cursor-pointer items-center gap-0.5 rounded-md px-1 py-1 text-[0.9375rem] font-bold text-ink hover:underline">
        <ChevronLeftIcon className="h-[18px] w-[18px]" />
        {backLabel}
      </button>
      <div className="flex items-center gap-0.5 text-[0.8125rem] text-muted">
        {onShowMap && (
          <button type="button" onClick={onShowMap} className="mr-2 h-9 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Show map
          </button>
        )}
        <button type="button" aria-label="Previous listing" disabled={!hasPrev} onClick={() => onStep(-1)} className={step}>
          <ChevronLeftIcon className="h-4 w-4" />
        </button>
        <span>
          {position.index + 1} of {position.total}
        </span>
        <button type="button" aria-label="Next listing" disabled={!hasNext} onClick={() => onStep(1)} className={step}>
          <ChevronRightIcon className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
