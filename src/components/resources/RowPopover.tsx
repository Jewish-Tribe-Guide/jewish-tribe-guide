'use client'

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CloseIcon } from '@/components/icons'

// ── A small box beside the row that opened it (board "Tapping a minyan on
// the board", take two, Dec 16; the user: "Build it") ─────────────────────
// On a computer, a minyan tapped on the board and a day on a shul's page
// open here, the way Google Calendar opens an event: beside the row,
// pointing at it, over whatever is next to it (the map). Nothing dims and
// nothing locks, so the rest stays in view. A click anywhere else, Esc or
// Back closes it; a click on another row that opens one moves it there
// (`OPENS_POPOVER` on that row, so the click outside doesn't close it
// first). It scrolls with its row.
//
// Not modal: the focus goes into it on opening and back to the row on Esc,
// but Tab can walk on out of it, as a calendar's can.
//
// Where it can't sit beside its row (no room either side, as on a tablet
// where the list is the whole width, or the row isn't on the page), the
// caller's `fallback` shows instead: the centred dialog.

/** On anything that opens one of these: a click there moves the box rather
 *  than closing it. */
export const OPENS_POPOVER = 'data-opens-popover'

const WIDTH = 320
const GAP = 12
const EDGE = 16
/** From the box's top to the middle of its arrow, when there's room. */
const ARROW_AT = 28

type Place = { left: number; top: number; arrow: number; side: 'right' | 'left'; maxHeight: number } | 'none' | null

function placeBeside(anchor: HTMLElement, height: number): Place {
  const r = anchor.getBoundingClientRect()
  const vw = window.innerWidth
  const vh = window.innerHeight
  const right = r.right + GAP
  const left = r.left - GAP - WIDTH
  const side = right + WIDTH <= vw - EDGE ? 'right' : left >= EDGE ? 'left' : null
  if (!side) return 'none'
  const chrome = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--chrome-top')) || 0
  const minTop = chrome + 8
  const maxHeight = vh - minTop - EDGE
  const mid = r.top + Math.min(r.height / 2, 30)
  let top = mid - ARROW_AT
  const h = Math.min(height, maxHeight)
  top = Math.max(minTop, Math.min(top, vh - EDGE - h))
  // The row scrolled out of view: the box goes with it rather than stick.
  if (r.bottom < minTop) top = r.bottom - h
  else if (r.top > vh) top = r.top
  return { left: side === 'right' ? right : left, top, arrow: Math.max(16, Math.min(mid - top, h - 16)), side, maxHeight }
}

export default function RowPopover({
  anchor,
  anchorKey,
  title,
  onClose,
  fallback,
  children,
  testId = 'row-popover',
}: {
  /** The row it opened from; found again on every move, since the list
   *  may re-render it. */
  anchor: () => HTMLElement | null
  /** Which row: the box moves when it changes. */
  anchorKey: string
  /** What it is, for screen readers. */
  title: string
  onClose: () => void
  /** Shown when there's no room beside the row (the centred dialog). */
  fallback: ReactNode
  children: ReactNode
  testId?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<Place>(null)
  const closeRef = useRef(onClose)
  const anchorRef = useRef(anchor)
  useEffect(() => {
    closeRef.current = onClose
    anchorRef.current = anchor
  })

  // Where it sits: measured before it paints, again on scroll and resize,
  // and for a few frames while the row it belongs to is still drawing (a
  // reload with it open, where the list fills in after the page).
  useLayoutEffect(() => {
    let tries = 0
    let frame = 0
    let first = true
    const anchor = anchorRef.current
    const measure = () => {
      const a = anchor()
      if (!a) {
        if (tries++ < 20) frame = requestAnimationFrame(measure)
        else setPlace('none')
        return
      }
      if (first) {
        first = false
        // Opened from the address (a reload, Forward) with its row off
        // screen: bring the row into view, so the box is too.
        const r = a.getBoundingClientRect()
        if (r.bottom < 0 || r.top > window.innerHeight) a.scrollIntoView({ block: 'center' })
      }
      setPlace(placeBeside(a, box.current?.offsetHeight ?? 360))
    }
    measure()
    const again = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const a = anchor()
        if (a) setPlace(placeBeside(a, box.current?.offsetHeight ?? 360))
      })
    }
    window.addEventListener('scroll', again, true)
    window.addEventListener('resize', again)
    const grow = new ResizeObserver(again)
    if (box.current) grow.observe(box.current)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', again, true)
      window.removeEventListener('resize', again)
      grow.disconnect()
    }
  }, [anchorKey])

  const beside = place !== null && place !== 'none'

  // Once placed, the focus goes in, without scrolling anything.
  useEffect(() => {
    if (beside) box.current?.focus({ preventScroll: true })
  }, [beside, anchorKey])

  // A click outside closes it, unless it lands on a row that opens one
  // (that row moves it); Esc closes it and gives the row back the focus.
  useEffect(() => {
    if (!beside) return
    const down = (e: PointerEvent) => {
      const t = e.target as Element | null
      if (!t || box.current?.contains(t) || t.closest?.(`[${OPENS_POPOVER}]`)) return
      closeRef.current()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Ours alone: the listing under it goes back to the list on Escape.
      e.stopPropagation()
      const row = anchorRef.current()
      closeRef.current()
      row?.focus({ preventScroll: true })
    }
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('keydown', key, true)
    return () => {
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('keydown', key, true)
    }
  }, [beside])

  if (place === 'none') return <>{fallback}</>
  if (typeof document === 'undefined') return null
  return createPortal(
    <div
      ref={box}
      role="dialog"
      aria-label={title}
      tabIndex={-1}
      data-testid={testId}
      data-side={beside ? place.side : undefined}
      style={
        beside
          ? { left: place.left, top: place.top, width: WIDTH, maxHeight: place.maxHeight, transformOrigin: `${place.side === 'right' ? 'left' : 'right'} ${place.arrow}px` }
          : { left: -9999, top: 0, width: WIDTH, visibility: 'hidden' }
      }
      className="fixed z-40 animate-[menuIn_140ms_ease-out] rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/15 outline-none"
    >
      {beside && (
        <span
          aria-hidden="true"
          style={{ top: place.arrow - 6 }}
          className={`absolute h-3 w-3 rotate-45 border-slate-200 bg-white ${place.side === 'right' ? '-left-[7px] border-b border-l' : '-right-[7px] border-t border-r'}`}
        />
      )}
      <div className="relative max-h-[inherit] overflow-y-auto px-4 pt-3 pb-3.5">{children}</div>
    </div>,
    document.body,
  )
}

/** The box's own heading, for a day opened on a shul's page (the board's
 *  has the shul's name in its place): the date, and ✕. */
export function PopoverHeading({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="mb-1 flex items-start justify-between gap-3">
      <h2 className="text-[1.0625rem] leading-tight font-bold text-slate-900">{title}</h2>
      <button type="button" onClick={onClose} aria-label="Close" className="-m-2 flex shrink-0 cursor-pointer items-center justify-center rounded-full p-2 text-muted hover:text-slate-700" data-testid="day-sheet-close">
        <CloseIcon className="h-5 w-5" />
      </button>
    </div>
  )
}
