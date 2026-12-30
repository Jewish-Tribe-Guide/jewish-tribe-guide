'use client'

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Drawer } from '@base-ui/react/drawer'
import BackIconButton from '@/components/BackIconButton'
import { SheetUnsentProvider } from '@/components/sheetUnsent'
import { SUBMIT_PILL } from '@/components/resources/submitPill'

// ─────────────────────────────────────────────────────────────────────────
// The site's sheet, on Base UI's Drawer (docs/one-sheet-plan.md, Dec 28).
//
// It replaces the two hand-built ones (resources/MobileSheet.tsx and
// map/MobileNearbySheet.tsx), a screen at a time. Those moved by changing
// their height from React state on every finger movement: measured, the
// Map's list held 32 frames a second with the processor slowed 4 times,
// and half of every second went to rendering. This one is moved by the
// library through a CSS variable on a `transform`; React hears only where
// it landed. The same drag held 60.
//
// What's here so far is what the screens moved so far need. The rest of
// the plan's list (a height to open to, rests, a sheet that never closes,
// one over another) comes with the screens that need it, each tried in a
// real browser.
//
// Open and closed stay the caller's, as with the old sheet: most keep it
// in the address (useSheetInAddress), so Back closes it. The sheet itself
// goes at once when the visitor closes it, without waiting for the caller
// to come back round with `isOpen` false: that wait showed as a sheet
// sitting open after it was let go (see MobileSheet's `close`).
// ─────────────────────────────────────────────────────────────────────────

/** How tall it is.
 *  - `content`: exactly as tall as what it holds, up to full. One height,
 *    pulled down to close and never up, the way an iPhone sizes a sheet to
 *    what it holds. A pull down on what it holds, at its top, pulls the
 *    sheet, as on every size.
 *  - `half`: opens at half the screen and pulls up to full. What it
 *    holds scrolls only once it is full: before that a swipe on it lifts
 *    the sheet, as an iPhone's half sheet does (the owner, Dec 29: the
 *    old sheet did, and this one scrolled in place at half). The library
 *    never lets a swipe up take over from something that scrolls, so at
 *    half nothing in it does;  `data-expanded` is its mark for full.
 *  - `full`: opens at the whole screen, for a sheet that's searched in
 *    and opens on things to pick (Set location, Add to You). One
 *    height; pulled down to close. */
export type SheetSize = 'content' | 'half' | 'full'

type Props = {
  isOpen: boolean
  onClose: () => void
  /** Called just before `onClose` when it was pushed down to close it,
   *  and for no other close. Pushing a sheet down asks for what's behind
   *  it. */
  onPushedDown?: () => void
  title: string
  children: ReactNode
  size?: SheetSize
  /** Back, a chevron before the title, for a step inside the sheet. */
  onBack?: () => void
  /** A button at the end of the header line, across from the title. */
  action?: ReactNode
  /** A line under the title, which is then drawn large. */
  lead?: ReactNode
  /** The page's soft grey instead of white. */
  surface?: boolean
  /** No header line, for what opens with a heading of its own (a
   *  minyan's day under its shul's name). `title` still names the sheet
   *  to a screen reader, and a handle is what drags it. */
  titleHidden?: boolean
  /** What it holds takes a finger's up and down for itself (Go to's
   *  wheel of times), so only the handle and header pull the sheet down.
   *  Everywhere else a pull down on what it holds, at its top, pulls the
   *  sheet. */
  bodyKeepsTouch?: boolean
  /** Pinned under what scrolls, at any height: the sheet's one main
   *  button (Filters' "Show 11 listings"). Outside the scrolling part, so
   *  nothing scrolls under it and it needs no scrolling to reach. */
  foot?: ReactNode
  /** The foot as a place for what the sheet holds to put its own main
   *  button (an editor's Send, which it draws itself: it knows what
   *  changed). Hidden while nothing is in it. */
  footRef?: (el: HTMLElement | null) => void
}

const EASE = 'ease-[cubic-bezier(0.32,0.72,0,1)]'
const HALF = 0.5
const FULL = 1
const HALF_AND_FULL: Drawer.Root.SnapPoint[] = [HALF, FULL]

export default function Sheet({ isOpen, onClose, onPushedDown, title, children, size = 'content', onBack, action, lead, surface = false, titleHidden = false, bodyKeepsTouch = false, foot, footRef }: Props) {
  // Shown follows `isOpen`, and leads it on the way out.
  const [shown, setShown] = useState(isOpen)
  const [wasOpen, setWasOpen] = useState(isOpen)
  // Where a `half` sheet rests. Back to half each time it opens, as an
  // iPhone's sheet returns to its first rest instead of where it was left.
  const [rest, setRest] = useState<Drawer.Root.SnapPoint | null>(HALF)
  // "Discard changes?": what it holds has changes that weren't sent
  // (sheetUnsent.tsx), and a tap outside, a pull down or Escape asked to
  // close it. A stray thumb on the dimmed page lost a typed edit with no
  // word (the owner, Dec 29: "what's this"; then "should we also do that
  // discard change"), where an iPhone's Contacts asks Discard Changes or
  // Keep Editing. A close the screen itself makes (Send's Done, a step
  // Back in the address) comes through `isOpen` and is never asked about.
  const unsent = useRef(false)
  const sayUnsent = useCallback((has: boolean) => {
    unsent.current = has
  }, [])
  const [asking, setAsking] = useState(false)
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen)
    setShown(isOpen)
    if (isOpen) setRest(HALF)
    setAsking(false)
  }
  // Drawn closed for its first moment, then opened, so the first open
  // rises like every one after it. A sheet's code is fetched the first
  // time one is wanted (SheetWhenOpened), so it arrives already asked to
  // be open, and one that starts open has nothing to rise from: the first
  // Filters of a visit "just kind of appears", the owner found on Dec 29,
  // and every later one came up from the bottom.
  const [drawn, setDrawn] = useState(false)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the point is one commit closed before the first open one, which only an effect gives
    setDrawn(true)
  }, [])
  const rests = size === 'half'
  // The handle from a keyboard, and a tap on it: Enter or Space as a tap
  // (half, then full, then half), the arrows up and down.
  const onHandleKey = (e: KeyboardEvent) => {
    const to = e.key === 'ArrowUp' ? FULL : e.key === 'ArrowDown' ? HALF : e.key === 'Enter' || e.key === ' ' ? (rest === HALF ? FULL : HALF) : null
    if (to === null) return
    e.preventDefault()
    setRest(to)
  }

  // A tap in a box to type in, at half, takes the sheet to full, where it
  // stays: a phone's keyboard covers the half it was in (the old sheet
  // did the same). A tap, not the focus: a box that takes the focus as
  // its sheet opens (Add's "Find the place") raises no keyboard on a
  // phone, and the sheet would open at full.
  const onTapToType = (e: PointerEvent) => {
    const el = e.target as HTMLElement
    if (rests && (el.matches('textarea, select, [contenteditable="true"]') || (el instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'submit', 'range', 'file'].includes(el.type)))) setRest(FULL)
  }

  return (
    <Drawer.Root
      open={shown && drawn}
      {...(rests
        ? {
            snapPoints: HALF_AND_FULL,
            snapPoint: rest,
            onSnapPointChange: (to: Drawer.Root.SnapPoint | null, details: { cancel: () => void }) => {
              // Pulled down past its lowest rest, the library names no
              // rest on its way to closing: refused here, where it looks
              // first, when there is something to lose.
              if (to === null && unsent.current) {
                details.cancel()
                setAsking(true)
                return
              }
              setRest(to)
            },
          }
        : {})}
      onOpenChange={(open, details) => {
        if (open) return
        if (unsent.current) {
          details.cancel()
          setAsking(true)
          return
        }
        setShown(false)
        if (details.reason === 'swipe') onPushedDown?.()
        onClose()
      }}
    >
      {/* A box typed in brings a phone's keyboard up over the page. The
          library keeps the box in view and gives what scrolls room to
          bring its last rows above the keys; a sheet with nothing to type
          in is unaffected. */}
      <Drawer.VirtualKeyboardProvider>
      <Drawer.Portal>
        <Drawer.Backdrop
          // The page behind is dimmed, lightening as the sheet is pushed
          // down to close. With rests the library counts that from full
          // down to the lowest rest, where it has the page clear (a sheet
          // you browse beside); ours dim the page at half too, so theirs
          // stays even until it closes.
          className={`fixed inset-0 z-50 bg-black/40 ${rests ? 'opacity-100' : 'opacity-[calc(1-var(--drawer-swipe-progress))] data-swiping:duration-0'} transition-opacity duration-[280ms] ${EASE} data-starting-style:opacity-0 data-ending-style:opacity-0`}
        />
        <Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center">
          <Drawer.Popup
            aria-label={title}
            data-sheet={size}
            // Dark mode: what is in a sheet sits on the sheet's grey, its
            // boxes a step lighter (globals.css).
            data-raised
            // Moved by the library's two variables alone: where it rests,
            // and how far the finger has taken it from there. The white
            // under its foot (`after`) is what shows if it's pulled up past
            // its height, instead of the page.
            className={`group/sheet relative flex w-full min-h-0 max-h-[calc(100%-3rem)] ${size === 'content' ? '' : 'h-[calc(100%-3rem)]'} flex-col rounded-t-2xl outline-none touch-none shadow-xl ${surface ? 'bg-surface' : 'bg-white'} ${
              rests
                ? '[padding-bottom:max(0px,calc(var(--drawer-snap-point-offset)+var(--drawer-swipe-movement-y)))] [transform:translateY(calc(var(--drawer-snap-point-offset)+var(--drawer-swipe-movement-y)))]'
                : '[transform:translateY(var(--drawer-swipe-movement-y))]'
            } transition-transform duration-[280ms] ${EASE} data-swiping:duration-0 data-starting-style:[transform:translateY(100%)] data-ending-style:[transform:translateY(100%)] after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-12 after:bg-[inherit] after:content-['']`}
          >
            {rests && (
              <div
                role="button"
                tabIndex={0}
                aria-label="Drag to resize"
                aria-expanded={rest === FULL}
                onKeyDown={onHandleKey}
                onClick={() => setRest(rest === HALF ? FULL : HALF)}
                className="flex shrink-0 cursor-grab touch-none justify-center py-2 active:cursor-grabbing"
              >
                <span className="h-1 w-9 rounded-full bg-slate-300" aria-hidden="true" />
              </div>
            )}
            {!rests && (
              // Every sheet has the handle and pulls down (the owner, Dec 29:
              // "some sheets have that bar at the top and some don't"; the
              // ones as tall as what they hold had none, and pulled only by
              // their header). One height here: it says the sheet pulls
              // down, and does nothing on a tap.
              <div className="flex shrink-0 cursor-grab touch-none justify-center py-2 active:cursor-grabbing" aria-hidden="true">
                <span className="h-1 w-9 rounded-full bg-slate-300" />
              </div>
            )}
            {titleHidden ? (
              <Drawer.Title className="sr-only">{title}</Drawer.Title>
            ) : (
              <div className="flex shrink-0 cursor-grab touch-none select-none items-center justify-between border-b border-slate-200 px-5 py-4 active:cursor-grabbing">
                <div className="flex min-w-0 items-center gap-3">
                  {onBack && <BackIconButton onClick={onBack} />}
                  {lead ? (
                    <div className="min-w-0">
                      <Drawer.Title className="text-[1.5rem] leading-tight font-extrabold text-slate-900">{title}</Drawer.Title>
                      <p className="mt-0.5 text-[0.9375rem] leading-snug text-slate-600">{lead}</p>
                    </div>
                  ) : (
                    <Drawer.Title className="truncate text-[1.125rem] leading-tight font-bold text-slate-900">{title}</Drawer.Title>
                  )}
                </div>
                {action}
              </div>
            )}
            <Drawer.Content
              data-sheet-body
              onPointerDown={onTapToType}
              // `bodyKeepsTouch`: what's in it (Go to's wheel) turns under a
              // finger, and the sheet is pulled by its handle and header.
              {...(bodyKeepsTouch ? { 'data-base-ui-swipe-ignore': '' } : {})}
              className={`min-h-0 flex-1 overscroll-contain px-5 pt-4 ${foot || footRef ? '[--sheet-pb:1rem]' : '[--sheet-pb:calc(1rem+env(safe-area-inset-bottom))]'} pb-(--sheet-pb) ${
                rests ? 'touch-none overflow-y-hidden group-data-expanded/sheet:touch-auto group-data-expanded/sheet:overflow-y-auto' : 'touch-auto overflow-y-auto'
              }`}
            >
              <SheetUnsentProvider value={sayUnsent}>{children}</SheetUnsentProvider>
            </Drawer.Content>
            {foot && (
              <div data-sheet-foot className="shrink-0 border-t border-slate-200 px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
                {foot}
              </div>
            )}
            {footRef && <div ref={footRef} data-sheet-foot className="shrink-0 border-t border-slate-200 px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] empty:hidden" />}
            {asking && (
              // Over the sheet, which stays as it was under it: the two
              // answers an iPhone gives, the safe one first and filled. Not
              // `aria-modal` of its own: it is inside the sheet, which is
              // the modal and keeps the focus in.
              <div role="alertdialog" aria-labelledby="sheet-discard" data-testid="sheet-discard" data-base-ui-swipe-ignore="" className="absolute inset-0 z-10 flex items-end rounded-t-2xl bg-black/40">
                <div className="w-full rounded-t-2xl bg-white px-5 pt-5 pb-[calc(1rem+env(safe-area-inset-bottom))]">
                  <p id="sheet-discard" className="text-center text-[1.125rem] font-bold text-slate-900">
                    Discard changes?
                  </p>
                  <button type="button" autoFocus onClick={() => setAsking(false)} className={`${SUBMIT_PILL} mt-4`}>
                    Keep editing
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      unsent.current = false
                      setAsking(false)
                      setShown(false)
                      onClose()
                    }}
                    className="mt-2 min-h-12 w-full cursor-pointer rounded-full px-5 text-[1rem] font-bold text-red-700"
                  >
                    Discard
                  </button>
                </div>
              </div>
            )}
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
      </Drawer.VirtualKeyboardProvider>
    </Drawer.Root>
  )
}
