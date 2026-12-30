'use client'

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent as KeyEvent, type ReactNode } from 'react'
import { useBodyScrollLock } from '@/lib/useBodyScrollLock'
import BodyPortal from '@/components/BodyPortal'
import BackIconButton from '@/components/BackIconButton'
import { useBackdropClose } from '@/lib/useBackdropClose'
import { useKeyboardCover } from '@/components/useKeyboardCover'
import { useDialogFocus } from '@/lib/useDialogFocus'

type Props = {
  isOpen: boolean
  onClose: () => void
  /** Called just before `onClose` when the sheet was pushed down to
   *  close it, and by no other close (the button, Escape, a tap outside,
   *  Back). Pushing a sheet down asks for what's behind it, so a caller
   *  can make room: the Map lowers its list under a place closed this way
   *  (Dec 28). */
  onPushedDown?: () => void
  title: string
  children: ReactNode
  /** Opts into a drag handle that resizes the sheet between a 'half' and
   *  'full' snap point, with a drag-down-past-half gesture closing it —
   *  the same three-outcome shape MobileNearbySheet's own handle resolves
   *  to (its 'peek' just isn't one of them: that state exists there so a
   *  place stays glanceable while browsing the map, which has no
   *  equivalent for a form you explicitly opened — there's nothing to
   *  glance at, only "bigger" or "gone"). Off by default: a short form
   *  has no real use for the extra height `full` would give it,
   *  so it keeps the plain fixed-to-content sizing this shell always had.
   *  FindResources turns it on for Edit/Report, where a longer form
   *  benefits from the extra room. See this component's own doc below for
   *  why the drag math itself isn't shared with MobileNearbySheet's. */
  draggable?: boolean
  /** Drops the header row, leaving only the drag handle, for content that
   *  opens with its own heading: a listing, whose name at the top of its
   *  own view is the title (see GenericListingCard's mobile sheet). `title`
   *  still names the dialog for a screen reader. Only meaningful together
   *  with `draggable` — without it there'd be nothing left to close the
   *  sheet with but the backdrop and Escape, since the header is where the
   *  non-draggable ✕ lives. */
  titleHidden?: boolean
  /** Shows Back, a chevron before the title, for a step inside the sheet
   *  (the "+ Add" box's own steps). The header's drag skips buttons, so a
   *  tap on it is a tap. */
  onBack?: () => void
  /** The page's soft grey instead of white, for an opened listing: its
   *  boxes are white on it (Oct 6). */
  surface?: boolean
  /** With `draggable`: opens tall enough for its content, up to full,
   *  instead of half, and follows the content as it changes. Never shorter
   *  than half: a short step (Find the place's one box) would sit under the
   *  keyboard, and the sheet would jump as its results came in. For the
   *  "+ Add" box (Oct 27): at half, "Fill it in yourself" sat under the
   *  screen's edge, and full left a third of the screen empty under it.
   *  Dragged to full, it stays full. */
  fit?: boolean
  /** With `draggable`: exactly as tall as its content, up to full, and
   *  no taller: one height, pulled down to close and never up, the way an
   *  iPhone sizes a sheet to what it holds. For a short task (Go to's
   *  times, Dec 16: "it goes full up but the whole thing only takes up the
   *  half"). Its content scrolls itself, so a wheel in it turns under a
   *  finger; only the header drags the sheet. */
  hug?: boolean
  /** With `draggable`: a selector for what must show when it opens (an
   *  opened listing's buttons, Dec 12, board food-top part 3). It opens
   *  tall enough for that and a peek of what follows (`OPEN_TO_PEEK_PX`),
   *  never shorter than half, never past full. At half, a phone shorter
   *  than ~850px cut the buttons off under the screen's edge. */
  openTo?: string
  /** With `draggable`: opens at full height, for a sheet that's searched
   *  in and opens on things to pick (Add to You, board Y1, Dec 24). */
  tall?: boolean
  /** A button at the end of the header line, across from the title (the
   *  Filters sheet's Clear all). */
  action?: ReactNode
  /** A line under the title, which is then drawn large: a screen that
   *  opens on its own words rather than a step's name (Tell us's first
   *  screen, Dec 10: "should be bigger… a line under to explain it"). */
  lead?: ReactNode
}

// ── One sheet at a time (Oct 10) ────────────────────────────────────────────
// A sheet opened from inside another (Edit under a listing's box, Suggest an
// edit, Add their menu) used to slide up over it: two handles, the first
// sheet's edges showing, and no telling which one a swipe would close. Now
// the newer sheet takes the same place, at full height, with Back to the one
// it came from; the one underneath stays mounted (its scroll, its state) but
// out of sight until it's back on top. Only the top sheet answers Escape and
// a tap outside.
//
// It slides up into that place, over the one it came from, which goes out
// of sight only once it's covered (Oct 16: appearing all at once, it came
// up "very aggressively"). Full height over full or half, so no second
// handle or edge shows once it's up.
const SHEET_UP_MS = 220
type OpenSheet = { id: string; at: number }
let openSheets: readonly OpenSheet[] = []
let sheetsOpened = 0
const sheetListeners = new Set<() => void>()
const setOpenSheets = (next: readonly OpenSheet[]) => {
  openSheets = next
  sheetListeners.forEach((l) => l())
}
const subscribeSheets = (l: () => void) => {
  sheetListeners.add(l)
  return () => sheetListeners.delete(l)
}
const noSheets: readonly OpenSheet[] = []

// ── Selecting text isn't moving the sheet (the user's note 11, Oct 10) ─────
// Dragging a finger to select and copy what was pasted into the box moved
// the sheet instead. A touch that starts in a text field, or moves while
// text is selected (a long-press then drag), is the browser's: selecting,
// moving the caret, scrolling the field. The sheet still moves from its
// handle and header, and from anywhere else in it.
function inTextField(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest('textarea, input, select, [contenteditable="true"]')
}
function selecting(): boolean {
  const selection = typeof document === 'undefined' ? null : document.getSelection()
  return !!selection && !selection.isCollapsed
}

type Snap = 'half' | 'full'

/** A box to type in: what brings the keyboard up. Not a button, a switch
 *  or a file picker. */
function typedIn(el: EventTarget): boolean {
  if (!(el instanceof HTMLElement)) return false
  if (el instanceof HTMLTextAreaElement || el.isContentEditable) return true
  return el instanceof HTMLInputElement && !['button', 'checkbox', 'radio', 'file', 'submit', 'range', 'color', 'hidden'].includes(el.type)
}
// 'open': fully visible, driven by the header/handle/content drags below.
// 'closing': isOpen just went false — still mounted and rendering, height
// shrinking to 0 via the same transition the open/snap states already use
// (see currentHeight below), until the timeout in the phase effect flips it
// to 'closed'. 'closed': unmounted (returns null). Three states instead of a
// plain isOpen boolean because a close needs to stay ON SCREEN long enough
// to animate off it — see this file's own note on why "poofs away" was the
// bug: this component used to unmount the instant isOpen went false, well
// before an exit transition could ever be seen.
type Phase = 'open' | 'closing' | 'closed'
// `history`: recent (y, t) samples, oldest first, pruned to the last
// VELOCITY_WINDOW_MS — same windowed-velocity approach as MobileNearbySheet's
// own trackDrag, for the same reason (see that file's comment): a flick's
// very last sample is often a small settling motion, so instantaneous
// (two-sample) velocity reads slower than the flick actually was.
type DragState = {
  startY: number
  startHeight: number
  moved: boolean
  lastY: number
  lastT: number
  velocity: number
  history: { y: number; t: number }[]
}
type ContentDragState = DragState & { active: boolean }

// `half` claims roughly the bottom of the screen. `full` used to be a flat
// 85% of the viewport (matching the 85vh cap ActionDialog's own
// non-draggable sizing uses), but that reads as leaving an oddly large gap
// at the top — ~120px on a typical phone, well past what an actual sheet
// needs to still read as a sheet rather than a full screen. TOP_INSET_PX
// below is the same fixed inset MobileNearbySheet's own 'full' already
// uses (see that file's own constant), for the same reason: a flat
// percentage grows/shrinks the gap with screen height for no purpose, where
// a fixed inset stays a consistent-looking sliver of backdrop regardless of
// device.
const HALF_FRACTION = 0.5
const TOP_INSET_PX = 76
// Below this fraction of `half`'s own height, a released drag closes the
// sheet instead of snapping back to `half` — roughly "dragged down to about
// a quarter of the screen", the same ballpark iOS's own sheet dismiss
// threshold sits at.
const DISMISS_FRACTION = 0.5
const FLING_VELOCITY = 0.5
const VELOCITY_WINDOW_MS = 80
// Floor so a fast drag never collapses the sheet to (or past) zero height
// before onPointerUp gets a chance to resolve the gesture into a dismiss.
const MIN_DRAG_PX = 80
// `openTo`: how much of what follows the element shows, so the sheet reads
// as having more below (the first box's heading).
export const OPEN_TO_PEEK_PX = 72
// The one height-transition duration this file uses, for every height
// change that isn't a raw finger drag: opening, snapping between half/full
// on release, AND closing (height 0) — a single constant rather than a
// separate "close" duration, same as MobileNearbySheet uses one duration
// for all of ITS height snaps. Also doubles as the unmount timer below, so
// the close transition and the moment this actually leaves the DOM agree.
const SNAP_DURATION_MS = 280
// Same decay/threshold constants as MobileNearbySheet's own momentum coast
// — see startMomentum's doc for what they mean and why a real physics sim
// isn't needed here either.
const MOMENTUM_FRICTION = 0.996
const MOMENTUM_MIN_VELOCITY = 0.02

/** Mobile's shared bottom-sheet shell — a fixed-height panel sliding up over
 *  the still-visible (dimmed) screen underneath. Used by FindResources' own
 *  mobile Add/Edit (and originally by a since-removed non-draggable Report
 *  sheet — see `draggable`'s own doc), which used to be a flat
 *  full-screen overlay before the map's own in-sheet Edit made the mismatch
 *  obvious — see FindResources' own doc.
 *
 *  The drag math (`draggable: true`) used to be its own, deliberately NOT
 *  shared with MobileNearbySheet's — this only ever dragged from a dedicated
 *  handle, so there was no handoff to arbitrate and the content underneath
 *  just scrolled natively. That stopped being true once a real visitor
 *  compared the two side by side: pulling down from inside the form, once
 *  already scrolled to its top, tried to rubber-band the form's own content
 *  instead of resizing/dismissing the sheet the way the map's list already
 *  does — see onContentPointerDown's own doc for why the fix is the same
 *  hand-driven-scroll takeover MobileNearbySheet uses, not a smaller one. */
export default function MobileSheet({ isOpen, onClose, onPushedDown, title, children, draggable = false, titleHidden = false, onBack, surface = false, fit = false, hug = false, openTo, tall = false, action, lead }: Props) {
  const [phase, setPhase] = useState<Phase>(isOpen ? 'open' : 'closed')
  useBodyScrollLock(phase !== 'closed')

  // Where this sheet is among the open ones: `over` another (opened from
  // inside it, so it takes its place), or `covered` by a newer one. Before
  // it's registered, any sheet already open is the one it's over. In the
  // list from layout time, so neither ever paints a frame side by side, and
  // in the order they opened: a page hidden for a moment while code loads
  // registers its sheets again, inner ones first, and the edit inside a
  // listing must stay over it.
  const sheetId = useId()
  const openedAt = useRef<number | null>(null)
  const sheets = useSyncExternalStore(subscribeSheets, () => openSheets, () => noSheets)
  const at = sheets.findIndex((x) => x.id === sheetId)
  const over = at === -1 ? sheets.length > 0 : at > 0
  const covered = at !== -1 && at < sheets.length - 1
  useLayoutEffect(() => {
    if (!isOpen) return
    if (!isOpen) {
      openedAt.current = null
      return
    }
    openedAt.current ??= ++sheetsOpened
    const mine = { id: sheetId, at: openedAt.current }
    setOpenSheets([...openSheets.filter((x) => x.id !== sheetId), mine].sort((a, b) => a.at - b.at))
    return () => setOpenSheets(openSheets.filter((x) => x.id !== sheetId))
  }, [isOpen, sheetId])

  const [snap, setSnap] = useState<Snap>(() => (openSheets.length > 0 || tall ? 'full' : 'half'))
  const [dragHeight, setDragHeight] = useState<number | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const keyboardCover = useKeyboardCover(isOpen)
  const contentDragRef = useRef<ContentDragState | null>(null)
  const momentumFrameRef = useRef<number | null>(null)
  const [viewportH, setViewportH] = useState(() => (typeof window === 'undefined' ? 800 : window.innerHeight))

  // Resets to `half` every time the sheet opens — same as an iOS sheet
  // returning to its default detent rather than remembering where a
  // PREVIOUS open left it, which would read as the sheet "forgetting" to
  // open at a sane size. Adjusted during render (the React-docs-recommended
  // way to reset state on a prop change) rather than in an effect, which
  // would commit one frame at the stale snap/height before its setState
  // took effect — a flash from `full` back down to `half` on every open,
  // not just a lint preference. The close side can't follow the same
  // render-time pattern — going straight to 'closed' here would be exactly
  // the "poofs away" bug this exists to fix — so it goes through the
  // effect below instead, timed to the exit transition.
  const [wasOpen, setWasOpen] = useState(isOpen)
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen)
    if (isOpen) {
      setPhase('open')
      setSnap(over || tall ? 'full' : 'half')
      setDragHeight(null)
    } else {
      setPhase('closing')
    }
  }

  useEffect(() => {
    if (phase !== 'closing') return
    const timer = setTimeout(() => setPhase('closed'), SNAP_DURATION_MS)
    return () => clearTimeout(timer)
  }, [phase])

  // Every dismiss gesture in this file (the close button, a backdrop tap,
  // Escape, dragging past the threshold) goes through this instead of
  // calling `onClose` directly. `onClose` is FindResources' own
  // goToCategoryList — it clears local state AND pushes a URL change
  // (?form=null), and that URL change is what eventually flips the `isOpen`
  // PROP this component reads. Waiting for that prop to come back around
  // before starting the exit transition (the `isOpen !== wasOpen` check
  // below still exists for exactly that path) meant the sheet just sat
  // there, fully open, for however long the round trip through
  // FindResources' router.push and its own re-render actually took —
  // confirmed live as a real, measurable gap (the sheet's own height was
  // still untouched 150ms after tapping Close), not a rendering illusion.
  // What reads as "it still kind of fades instead of sliding" is that gap:
  // the close animation was starting late, and often lost its own frames to
  // whatever heavier work (the list re-rendering underneath) landed in the
  // same tick once the prop finally did flip. Starting the local animation
  // immediately, in the same event that decided to dismiss, makes the
  // visible motion depend on nothing but this component's own timer.
  const close = useCallback(() => {
    setPhase('closing')
    onClose()
  }, [onClose])
  const backdrop = useBackdropClose(close)

  useEffect(() => {
    if (!draggable && !over) return
    const onResize = () => setViewportH(window.innerHeight)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [draggable, over])

  useEffect(() => {
    if (!isOpen || covered) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, covered, close])

  // `fit`: the whole height its content wants, the handle and header
  // included. Measured before paint, so it opens at that height, and again
  // whenever the content's size changes.
  const panelRef = useRef<HTMLDivElement>(null)
  useDialogFocus(phase === 'open', panelRef)
  const fitRef = useRef<HTMLDivElement>(null)
  const [fitPx, setFitPx] = useState<number | null>(null)
  const fitOn = (fit || hug) && draggable && phase === 'open'
  useLayoutEffect(() => {
    if (!fitOn) return
    const panel = panelRef.current
    const content = contentRef.current
    const inner = fitRef.current
    if (!panel || !content || !inner) return
    const measure = () => setFitPx(Math.ceil(content.getBoundingClientRect().top - panel.getBoundingClientRect().top + content.scrollHeight))
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(inner)
    return () => observer.disconnect()
  }, [fitOn])

  // `openTo`: the bottom of that element, in the sheet, measured the same
  // way and again as the content changes (a listing loads after it opens).
  const [openToPx, setOpenToPx] = useState<number | null>(null)
  const openToOn = !!openTo && draggable && phase === 'open'
  useLayoutEffect(() => {
    if (!openToOn) return
    const panel = panelRef.current
    const content = contentRef.current
    const inner = fitRef.current
    if (!panel || !content || !inner) return
    const measure = () => {
      const el = content.querySelector(openTo!)
      if (!el) return setOpenToPx(null)
      const bottom = el.getBoundingClientRect().bottom - panel.getBoundingClientRect().top + content.scrollTop
      setOpenToPx(Math.ceil(bottom + OPEN_TO_PEEK_PX))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(inner)
    return () => observer.disconnect()
  }, [openToOn, openTo])

  const halfPx = Math.round(viewportH * HALF_FRACTION)
  // max: on a short viewport, viewportH - TOP_INSET_PX could fall below
  // half — a fixed viewport-independent inset has no such floor built in
  // the way a fraction naturally would. Same guard MobileNearbySheet's own
  // full-height calc has (there against its own peek).
  const fullPx = Math.max(halfPx, viewportH - TOP_INSET_PX)
  // `fit` puts its content's height where half would be, if that's taller;
  // `openTo` the height that shows its element.
  // `hug` its content's height and nothing else, so half and full are one.
  const wants = fit || hug ? fitPx : openTo ? openToPx : null
  const hugPx = wants !== null ? Math.min(wants, fullPx) : halfPx
  const heights = hug ? { half: hugPx, full: hugPx } : { half: wants !== null ? Math.min(Math.max(wants, halfPx), fullPx) : halfPx, full: fullPx }
  // Closing shrinks height to 0 rather than switching to some other
  // mechanism (a transform-based slide, say) — see close()'s own doc for
  // why: whatever height a drag-to-dismiss was ALREADY mid-shrinking
  // through when it crossed the threshold is exactly where this continues
  // from, with nothing to jump or snap back to first.
  const currentHeight = phase === 'closing' ? 0 : (dragHeight ?? heights[snap])

  function startDrag(clientY: number, timeStamp: number): DragState {
    return { startY: clientY, startHeight: heights[snap], moved: false, lastY: clientY, lastT: timeStamp, velocity: 0, history: [{ y: clientY, t: timeStamp }] }
  }

  function trackDrag(drag: DragState, clientY: number, timeStamp: number): number {
    const delta = drag.startY - clientY
    if (Math.abs(delta) > 3) drag.moved = true
    drag.history.push({ y: clientY, t: timeStamp })
    while (drag.history.length > 2 && timeStamp - drag.history[1]!.t >= VELOCITY_WINDOW_MS) drag.history.shift()
    const oldest = drag.history[0]!
    const windowDt = timeStamp - oldest.t
    if (windowDt > 0) drag.velocity = (oldest.y - clientY) / windowDt
    drag.lastY = clientY
    drag.lastT = timeStamp
    return delta
  }

  // Three outcomes, not MobileNearbySheet's three snap points — 'dismiss'
  // stands in for the 'peek' rung it doesn't have (see this file's own
  // top-of-file doc on why). A fast-enough flick nudges one rung further in
  // its direction, same as MobileNearbySheet's own resolveSnap.
  function resolveSnap(drag: DragState, settled: number): Snap | 'dismiss' {
    const dismissPx = heights.half * DISMISS_FRACTION
    if (settled < dismissPx) return 'dismiss'
    const mid = (heights.half + heights.full) / 2
    let target: Snap | 'dismiss' = settled < mid ? 'half' : 'full'
    if (drag.velocity > FLING_VELOCITY) target = 'full'
    else if (drag.velocity < -FLING_VELOCITY) target = target === 'full' ? 'half' : 'dismiss'
    return target
  }

  function stopMomentum() {
    if (momentumFrameRef.current !== null) {
      cancelAnimationFrame(momentumFrameRef.current)
      momentumFrameRef.current = null
    }
  }

  // Coasts the form content the rest of the way on a flick, the way native
  // momentum scrolling would — needed because onContentPointerMove now
  // drives scrollTop by hand instead of letting the browser's own
  // touch-action: pan-y panning do it (see that function's own comment on
  // why). Not a real physics simulation — exponential decay until it's
  // imperceptible or the content runs out of room. Copied from
  // MobileNearbySheet's own startMomentum rather than shared with it for the
  // same reason the rest of this file's drag math isn't: same shape, no
  // caller in common to justify the extraction.
  function startMomentum(initialVelocity: number) {
    stopMomentum()
    let velocity = initialVelocity
    let lastT = performance.now()
    function step(now: number) {
      const dt = now - lastT
      lastT = now
      velocity *= Math.pow(MOMENTUM_FRICTION, dt)
      const el = contentRef.current
      if (!el || Math.abs(velocity) < MOMENTUM_MIN_VELOCITY) {
        momentumFrameRef.current = null
        return
      }
      const max = el.scrollHeight - el.clientHeight
      const next = el.scrollTop + velocity * dt
      if (next <= 0 || next >= max) {
        el.scrollTop = Math.max(0, Math.min(next, max))
        momentumFrameRef.current = null
        return
      }
      el.scrollTop = next
      momentumFrameRef.current = requestAnimationFrame(step)
    }
    momentumFrameRef.current = requestAnimationFrame(step)
  }

  useEffect(() => stopMomentum, [])

  // The handle bar alone is a real but small target — noticeably smaller
  // than what dragging the map's own sheet actually feels like, which gets
  // its "grab anywhere" feel from handing a scrolled-to-top list's own drag
  // off to the sheet (see onContentPointerDown below), not from a bigger
  // handle there either. This has no such list to hand off from at the
  // header, so the same feel comes from making the whole header a drag
  // surface instead — the same "grab the header/art area" affordance
  // Spotify's now-playing sheet has. The button guard predates the header
  // losing its own close button (draggable sheets don't render one — see
  // the header's own doc below) but stays regardless, harmlessly, in case
  // a future draggable header ever adds one back.
  function onHandlePointerDown(e: React.PointerEvent) {
    if ((e.target as HTMLElement).closest('button')) return
    stopMomentum()
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    dragRef.current = startDrag(e.clientY, performance.now())
  }

  function onHandlePointerMove(e: React.PointerEvent) {
    const drag = dragRef.current
    if (!drag) return
    const delta = trackDrag(drag, e.clientY, performance.now())
    setDragHeight(Math.min(heights.full, Math.max(MIN_DRAG_PX, drag.startHeight + delta)))
  }

  function onHandlePointerUp() {
    const drag = dragRef.current
    dragRef.current = null
    if (!drag) return
    if (!drag.moved) {
      // A tap, not a drag — toggle between the two snap points, same
      // "tap the handle" affordance MobileNearbySheet's own handle has.
      setSnap((prev) => (prev === 'half' ? 'full' : 'half'))
      setDragHeight(null)
      return
    }
    const resolved = resolveSnap(drag, dragHeight ?? heights[snap])
    setDragHeight(null)
    if (resolved === 'dismiss') {
      onPushedDown?.()
      close()
    }
    else setSnap(resolved)
  }

  /** The handle's tap and drags, from a keyboard: Enter or Space toggles
   *  as a tap does, ArrowUp opens it full, ArrowDown back to half. */
  function onHandleKeyDown(e: KeyEvent) {
    const to = e.key === 'ArrowUp' ? 'full' : e.key === 'ArrowDown' ? 'half' : e.key === 'Enter' || e.key === ' ' ? (snap === 'half' ? 'full' : 'half') : null
    if (!to) return
    e.preventDefault()
    setSnap(to)
  }

  // Same reasoning as MobileNearbySheet's own onPointerCancel: the browser
  // took the touch over mid-gesture (most commonly an edge swipe recognized
  // as back-navigation) — drop the drag without resolving it into a snap
  // change or a dismiss, so a gesture that never actually completed can't
  // close the sheet out from under an unrelated back-navigation.
  function onHandlePointerCancel() {
    dragRef.current = null
    setDragHeight(null)
  }

  /** Google Maps' own bottom sheet swallows all vertical drags over its list
   *  until it's fully expanded — dragging the content just grows the sheet
   *  instead of scrolling it, and only once full does the list scroll
   *  normally (see MobileNearbySheet's identically-named handler, which
   *  this now matches exactly instead of only partially). A form has no
   *  "browse without committing to full height" case the way a map's
   *  nearby-list does, so the same rule applies here unchanged: `active`
   *  starts true whenever snap isn't already 'full', meaning ANY drag over
   *  the form at `half` resizes the sheet, never scrolls it — the only way
   *  to actually scroll a form taller than `half` is to drag it open to
   *  `full` first. At `full`, this starts passive (an ordinary scroll) and
   *  only hands back to the sheet once the content is at scrollTop 0 AND
   *  the drag keeps pulling down past it — never on the way IN to that
   *  boundary, so an ordinary scroll through a long form, or tapping/
   *  selecting text inside a field, is untouched there. The form's own
   *  scrolling is driven by hand here too (contentRef.scrollTop), not left
   *  to native touch-action: pan-y panning, for the same WebKit-rubber-
   *  band-races-a-JS-handler reason MobileNearbySheet's own
   *  onContentPointerDown documents — the handoff below has to see every
   *  increment as it happens, not after a native bounce animation has
   *  already started somewhere it can't see. */
  function onContentPointerDown(e: React.PointerEvent) {
    stopMomentum()
    if (inTextField(e.target) || selecting()) {
      contentDragRef.current = null
      return
    }
    // Deliberately NOT capturing here, same reasoning as
    // MobileNearbySheet's own onContentPointerDown: capturing unconditionally
    // on every touchdown would win the pointer before a field's own native
    // behavior (tapping to place a caret, long-pressing to select text) gets
    // a chance to happen at all.
    // Resizes only while the sheet can still grow: a `fit` sheet whose
    // content is taller than the screen opens at `half` already full
    // height, and there the first swipe used to grow it by nothing and
    // scroll nothing (Dec 7, Add a place's list of kinds).
    contentDragRef.current = { ...startDrag(e.clientY, performance.now()), active: heights[snap] < heights.full }
  }

  function onContentPointerMove(e: React.PointerEvent) {
    const drag = contentDragRef.current
    if (!drag) return
    // A long-press started selecting: the rest of this touch is the
    // selection's, and the sheet goes back to where it was.
    if (selecting()) {
      contentDragRef.current = null
      setDragHeight(null)
      return
    }
    // Captured before trackDrag overwrites drag.lastY with the new position —
    // both the handoff check and the manual scroll below need the finger's
    // most recent increment, not its position relative to wherever this
    // touch originally landed.
    const prevY = drag.lastY
    trackDrag(drag, e.clientY, performance.now())
    const localDelta = e.clientY - prevY // positive = finger moved down since the last move event

    if (!drag.active) {
      const content = contentRef.current
      // Checked against the PREVIOUS move event (localDelta), not
      // drag.startY — see MobileNearbySheet's identical comment: a real
      // gesture can scroll down then back up past the top in one continuous
      // touch, and the boundary should hand off the moment THIS motion is
      // downward, regardless of which way the finger was moving earlier in
      // the same touch.
      const atTop = (content?.scrollTop ?? 0) <= 0
      if (atTop && localDelta > 1) {
        drag.active = true
        drag.startY = e.clientY
        drag.startHeight = heights[snap]
        return
      }
      // Still scrolling the form, not yet at the boundary — move it
      // ourselves instead of the browser's native pan (see this function's
      // own top-level doc). Assigning past either end just clamps, same as
      // native scrollTop already does, so no manual bounds-checking here.
      if (content) content.scrollTop -= localDelta
      return
    }

    if (contentRef.current) contentRef.current.scrollTop = 0
    setDragHeight(Math.min(heights.full, Math.max(MIN_DRAG_PX, drag.startHeight + (drag.startY - e.clientY))))
  }

  function onContentPointerUp() {
    const drag = contentDragRef.current
    contentDragRef.current = null
    if (!drag) return
    if (!drag.active) {
      // Ended as a plain content-scroll, never handed off to the sheet —
      // coast the release velocity the way native panning's own momentum
      // would have (see onContentPointerDown's doc on why that's now this
      // component's job instead of the browser's).
      if (drag.moved && Math.abs(drag.velocity) > MOMENTUM_MIN_VELOCITY) startMomentum(drag.velocity)
      return
    }
    if (!drag.moved) return
    const resolved = resolveSnap(drag, dragHeight ?? heights[snap])
    setDragHeight(null)
    if (resolved === 'dismiss') {
      onPushedDown?.()
      close()
    }
    else setSnap(resolved)
  }

  // Same reasoning as onHandlePointerCancel: the browser took the touch over
  // mid-gesture (an edge swipe recognized as back-navigation is the common
  // case) — drop the drag without resolving it into a snap change or a
  // dismiss the visitor never actually completed.
  function onContentPointerCancel() {
    contentDragRef.current = null
    setDragHeight(null)
  }

  if (phase === 'closed') return null

  const isClosing = phase === 'closing'
  // draggable: height is the one thing this sheet's size/position is ever
  // expressed through — open, drag, snap-on-release, AND close (see
  // currentHeight's own doc) — so there's only ever one transition to
  // reason about, same as MobileNearbySheet never needing a second
  // mechanism for ITS own close-to-peek. Suppressed only while a finger is
  // actively driving dragHeight by hand (that path needs 1:1 tracking, not
  // a lagging transition) — closing always gets one regardless, since a
  // released drag's dragHeight has already gone back to null by the time
  // close() runs (see onHandlePointerUp/onContentPointerUp).
  //
  // Non-draggable has no height detents to shrink through (a short
  // form sizes itself to its content, not to half/full), so it keeps
  // the plain slide-down-by-its-own-height transform this shell always used
  // for closing — a fallback with no live caller today (everything real
  // currently opts into draggable), kept only because `draggable: false` is
  // still this component's own documented, supported shape.
  const style: React.CSSProperties = draggable
    ? { height: currentHeight, transition: isClosing || dragHeight === null ? `height ${SNAP_DURATION_MS}ms cubic-bezier(0.32, 0.72, 0, 1)` : 'none' }
    : {
        transform: isClosing ? 'translateY(100%)' : 'translateY(0)',
        transition: `transform ${SNAP_DURATION_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`,
        // In another's place, the whole height the one under it had.
        ...(over ? { height: heights.full } : {}),
      }
  // In another sheet's place, Back returns to it when the sheet has no step
  // of its own to go back to.
  const back = onBack ?? (over ? close : undefined)

  return (
    <BodyPortal>
      <div
        // Covered: its sheet out of sight and out of reach, kept as it was,
        // its dimmed backdrop staying for the one over it, which adds none.
        className={`fixed inset-0 z-50 flex items-end ${over ? '' : 'bg-slate-900/40'} transition-opacity duration-[280ms] ${isClosing && !over ? 'opacity-0' : 'opacity-100'}`}
        style={covered ? { pointerEvents: 'none' } : undefined}
        aria-hidden={covered || undefined}
        // A tap outside closes it, not a selection dragged out of it.
        {...backdrop}
        role="presentation"
      >
        <div
          ref={panelRef}
          // Typing in it opens it full, and it stays full: the keyboard takes
          // the bottom half of a phone, where a half sheet is, so its box and
          // whatever comes up under it (the places found, in Add to You) had
          // no room. As a phone's own sheets do with a search field in them
          // (the user, Dec 24: "I'm more asking about best practice").
          onFocus={draggable ? (e) => typedIn(e.target) && setSnap('full') : undefined}
          className={`flex w-full flex-col rounded-t-2xl ${surface ? 'bg-surface' : 'bg-white'} shadow-xl ${isClosing ? '' : 'animate-[sheetUp_220ms_ease-out]'} ${draggable || over ? '' : 'max-h-[85vh]'}`}
          // Covered: hidden once the one over it has slid up (SHEET_UP_MS).
          // Uncovered, back at once: a transition is read from the new style.
          style={covered ? { ...style, visibility: 'hidden', transition: [style.transition, `visibility 0s linear ${SHEET_UP_MS}ms`].filter(Boolean).join(', ') } : style}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          {draggable && !hug && (
            <div
              onPointerDown={onHandlePointerDown}
              onPointerMove={onHandlePointerMove}
              onPointerUp={onHandlePointerUp}
              onPointerCancel={onHandlePointerCancel}
              onKeyDown={onHandleKeyDown}
              className="flex shrink-0 touch-none cursor-grab justify-center py-2 active:cursor-grabbing"
              role="button"
              // From a keyboard too (item 61, Nov 22): Enter or Space as a
              // tap, the arrows up and down.
              tabIndex={0}
              aria-expanded={snap === 'full'}
              aria-label="Drag to resize"
            >
              <span className="h-1 w-9 rounded-full bg-slate-300" aria-hidden="true" />
            </div>
          )}
          {/* draggable: the whole header is a drag surface too, not just the
              handle above it — see onHandlePointerDown's own doc for why.
              touch-none here (not just on the handle) is load-bearing: without
              it, a touch starting on the title text tries to scroll/select
              first and the drag reads as sluggish to start, exactly the
              "not smooth" gap this exists to close. No close button of its
              own — a backdrop tap, Escape, or the drag-to-dismiss this whole
              surface already offers cover it, and a redundant X read as
              visual noise once every caller here had the drag (see close()'s
              own callers for the non-pointer paths). Non-draggable (a plain
              header WITH a real close button, same affordance
              ActionDialog gives desktop — it has no
              drag to fall back on) gets none of this — nothing here to
              grab, and it keeps its own X below. */}
          {!(draggable && titleHidden) && (
            <div
              {...(draggable
                ? {
                    onPointerDown: onHandlePointerDown,
                    onPointerMove: onHandlePointerMove,
                    onPointerUp: onHandlePointerUp,
                    onPointerCancel: onHandlePointerCancel,
                  }
                : {})}
              className={`flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0 ${draggable ? 'touch-none select-none cursor-grab active:cursor-grabbing' : ''}`}
            >
              <div className="flex min-w-0 items-center gap-3">
                {back && <BackIconButton onClick={back} />}
                {lead ? (
                  <div className="min-w-0">
                    <h2 className="text-[1.5rem] leading-tight font-extrabold text-slate-900">{title}</h2>
                    <p className="mt-0.5 text-[0.9375rem] leading-snug text-slate-600">{lead}</p>
                  </div>
                ) : (
                  // 18px bold, every phone sheet alike (the user, Dec 13: "Yes, 18px
                  // bold"); 16px semibold read as smaller than the computer's.
                  <h2 className="truncate text-[1.125rem] leading-tight font-bold text-slate-900">{title}</h2>
                )}
              </div>
              {action}
              {!draggable && (
                <button
                  type="button"
                  onClick={close}
                  aria-label="Close"
                  className="-m-2 flex cursor-pointer items-center justify-center rounded-full p-2 text-muted hover:text-slate-700"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>
          )}
          <div
            ref={contentRef}
            {...(draggable && !hug
              ? {
                  onPointerDown: onContentPointerDown,
                  onPointerMove: onContentPointerMove,
                  onPointerUp: onContentPointerUp,
                  onPointerCancel: onContentPointerCancel,
                }
              : {})}
            // The bottom padding clears the phone's home indicator, the way the
            // map's sheet already does: this panel runs to the screen's bottom
            // edge, and whatever ends its content (a form's Submit, a
            // listing's "Suggest an edit") would otherwise sit under it.
            // --sheet-pb is that padding, so a foot pinned to the bottom (Show
            // N listings) can cover it too, or the list shows through under it.
            className={`overflow-y-auto overscroll-contain px-5 pt-4 [--sheet-pb:calc(1rem+env(safe-area-inset-bottom))] pb-(--sheet-pb) ${draggable && !hug ? 'touch-none' : ''}`}
          >
            {fit || hug || openTo ? <div ref={fitRef}>{children}</div> : children}
            {/* Room to bring the last rows above an iPhone's keyboard, which
                comes up over the sheet (useKeyboardCover.ts). After the
                content, so a `fit` sheet's own height isn't measured with it. */}
            {keyboardCover > 0 && <div aria-hidden="true" data-testid="sheet-keyboard-room" style={{ height: keyboardCover }} />}
          </div>
        </div>
      </div>
    </BodyPortal>
  )
}
