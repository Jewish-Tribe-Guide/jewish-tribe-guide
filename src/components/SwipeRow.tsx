'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type Dispatch,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type Ref,
  type SetStateAction,
} from 'react'
import { BookmarkIcon, ExternalIcon, PencilIcon } from '@/components/icons'

// ── Swipe-to-reveal for a list row — the ONE implementation ──────────────
//
// Both lists that let you swipe a row use this: the map's nearby list and
// the category directory's cards. The gesture was built and tuned for the
// map list first (NearbyList), against how iMessage and Mail feel, and the
// category cards briefly had a second, separately-written copy with a
// different feel. That was the wrong call — two implementations of one
// gesture drift apart, and every fix has to be made twice. So the map's
// version moved here unchanged, and everything that swipes renders it. A
// change to how a swipe feels or looks happens in this file, once.
//
// Deliberately a SHORTCUT, never the only route to anything it reveals. A
// gesture is invisible and can't be reached by keyboard, so everything here
// is also a button on the opened listing (ListingView: Save beside the name,
// Share among Directions and Call).

/** Width of one revealed action, iMessage's (the user, Dec 12): a 50px
 *  circle with its glyph alone, no caption, 8px clear on each side, so the
 *  circles stand apart from each other and from the row. The whole column
 *  is the button. Still narrower than the full-height boxes this once
 *  revealed (84px on the map list, 74px on the category cards), reported
 *  as too big on a real phone. */
const ACTION_WIDTH = 66

// How far a drag/swipe has to travel before release commits it open, absent
// a fast flick (see FLICK_VELOCITY below), as a fraction of the reveal width.
// 50% made this feel like it needed "swipe far" next to iMessage/Mail's own
// row actions, which commit noticeably sooner. 30% is close to where those
// apps' own reveal visually crosses the halfway point of the FIRST button
// (Save, at the row's edge), which reads as "I've clearly exposed something"
// well before the whole strip is out. A fraction rather than a pixel count,
// so that reasoning holds at any strip width — which does mean narrowing the
// strip shortened the absolute distance too.
//
// Then too far the other way (the user, Oct 16, on the map's list: the
// swipe was "too aggressive", rows opening while scrolling): 40%, ~42px.
const OPEN_FRACTION = 0.4
// A fast flick commits open/closed regardless of how far the drag actually
// got — the other half of why iMessage/Mail feel quicker: a quick flick that
// only travels a few px still reads as a deliberate swipe, not an aborted
// one. px/ms; ~0.5 is a brisk but ordinary flick, well below a hard fling.
const FLICK_VELOCITY = 0.5
// …but a flick has to go somewhere (Oct 16): a 20px twitch while scrolling
// read as a flick and opened the row.
const FLICK_MIN_PX = 28
// A drag is the row's only once it's this far sideways, and clearly more
// sideways than up or down (Oct 16): at just "more sideways than not", a
// diagonal scroll of the map's list opened rows.
const CLAIM_PX = 10
const CLAIM_RATIO = 1.5
// A trackpad gesture ends when its ticks pause this long: they arrive
// ~every 16ms, momentum included, so this is a pause, not a tick gap.
const GESTURE_GAP_MS = 150

// Whether a finished drag/swipe should leave the row open, given where it
// ended up (dragXValue), where THIS gesture started (startX — 0 if it began
// closed, -revealWidth if it began already open) and its velocity at
// release. The threshold is measured as distance traveled *this gesture*,
// not absolute position, so opening from closed and closing from open both
// need the same threshold worth of travel — using an absolute-position
// midpoint instead ties the two together: lowering it to make opening easier
// makes closing correspondingly harder, since the same line now sits closer
// to the open end.
function resolveOpenState(dragXValue: number, startX: number, velocity: number, revealWidth: number): boolean {
  const traveled = dragXValue - startX
  if (velocity <= -FLICK_VELOCITY && traveled <= -FLICK_MIN_PX) return true
  if (velocity >= FLICK_VELOCITY && traveled >= FLICK_MIN_PX) return false
  const threshold = revealWidth * OPEN_FRACTION
  return startX === 0 ? traveled < -threshold : !(traveled > threshold)
}

// The settle animation after release, snapping open/closed.
//
// Been through two wrong attempts already:
// - A "back out" curve that dips past the target before easing into it
//   (cubic-bezier(0.34, 1.56, 0.64, 1)) — looked slow and rubbery, the
//   dip-then-correct motion reading as bouncy rather than crisp.
// - An aggressive ease-out (cubic-bezier(0.16, 1, 0.3, 1), "expo out") —
//   effectively full speed the instant it starts, then decelerating hard.
//   Reported live as aggressive and sudden: no ramp-up at all, just an
//   immediate burst of motion.
// This is Material Design's own "decelerate" curve: a moderate
// acceleration at the very start (not an instant burst) into a smooth
// deceleration, at a slightly longer duration so the motion has room to
// read as a glide rather than a snap.
const SETTLE_EASING = 'cubic-bezier(0, 0, 0.2, 1)'
// background-color rides along so a row with its own hover/press tint (the
// category card has one) doesn't lose that transition to this inline style,
// which overrides any transition a class sets.
const SETTLE_TRANSITION = `transform 230ms ${SETTLE_EASING}, background-color 150ms ease-out`

// Mouse/trackpad users get a trackpad swipe instead of a touch drag (see the
// wheel handler below) — there's no natural "release" moment for a held
// mouse the way lifting a finger reads as committing. useSyncExternalStore
// (not state+effect) because this is genuinely reading an external source of
// truth — starts false to match SSR, then the real value on the client.
const HOVER_QUERY = '(hover: hover) and (pointer: fine)'
function subscribeHoverCapable(callback: () => void) {
  const mql = window.matchMedia(HOVER_QUERY)
  mql.addEventListener('change', callback)
  return () => mql.removeEventListener('change', callback)
}
const getHoverCapableSnapshot = () => window.matchMedia(HOVER_QUERY).matches
const getHoverCapableServerSnapshot = () => false

export type SwipeAction = {
  /** `remove` takes a row off a list of the visitor's own (You), or an
   *  admin's (a kosher list); `edit` opens it to change (board L2g). */
  id: 'save' | 'share' | 'remove' | 'edit'
  /** What the action is — "Save"/"Saved", "Share"/"Copied!", "Remove".
   *  Not drawn (the circles have no caption, as iMessage's); the glyph says
   *  it, and a copied Share shows a tick. */
  label: string
  /** The caption plus the listing's name. Every row in a list has a "Save",
   *  so the caption alone doesn't say which listing it acts on. */
  ariaLabel: string
  active: boolean
  onSelect: () => void
}

// The colours these actions have always had on the map list. A saved row's
// Save is grey: tapping it takes the place off.
// Share is near-black, and on a dark page a lighter grey (Apple's
// systemGray2): navy on black can't be seen (Dec 12). light-dark() follows
// the page's color-scheme, dark only on the public site in dark mode.
const SHARE_COLOR = 'light-dark(#0f172a, #636366)'
const SAVE_COLOR = '#2563eb'
const SAVED_COLOR = '#64748b'
const REMOVE_COLOR = '#b91c1c'
const EDIT_COLOR = '#2563eb'

function actionColor(action: SwipeAction) {
  if (action.id === 'share') return SHARE_COLOR
  if (action.id === 'remove') return REMOVE_COLOR
  if (action.id === 'edit') return EDIT_COLOR
  return action.active ? SAVED_COLOR : SAVE_COLOR
}

function ActionGlyph({ action }: { action: SwipeAction }) {
  // Filled once saved, as the bookmark is everywhere.
  if (action.id === 'save') return <BookmarkIcon filled={action.active} className="h-[22px] w-[22px]" />
  if (action.id === 'remove') {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" className="h-[22px] w-[22px]">
        <path d="M18 6 6 18M6 6l12 12" />
      </svg>
    )
  }
  if (action.id === 'edit') return <PencilIcon className="h-[22px] w-[22px]" />
  // Copied: a tick where the caption used to say "Copied!".
  if (action.active) {
    return (
      <svg aria-hidden="true" data-testid="swipe-copied" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="h-[22px] w-[22px]">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    )
  }
  return <ExternalIcon className="h-[22px] w-[22px]" />
}

// ── Pressed, on a touch screen (Oct 16) ──────────────────────────────────
// A row shows it's being pressed only once the finger has rested on it a
// moment without moving, as a phone's own lists do. CSS :active lit it the
// instant a finger touched down, before a tap could be told from a swipe or
// a scroll, so swiping a row flashed it. The row's class styles
// `data-pressed`; a mouse keeps its own :active, which comes with a click.
const PRESS_DELAY_MS = 100
const NO_TAP_HIGHLIGHT: CSSProperties = { WebkitTapHighlightColor: 'transparent' }
const PRESS_SLOP_PX = 6

function useTouchPress() {
  const [pressed, setPressed] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  const stop = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    start.current = null
    setPressed(false)
  }, [])
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])
  const handlers = {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse') return
      if (timer.current) clearTimeout(timer.current)
      start.current = { x: e.clientX, y: e.clientY }
      timer.current = setTimeout(() => setPressed(true), PRESS_DELAY_MS)
    },
    onPointerMove: (e: React.PointerEvent) => {
      const from = start.current
      if (from && (Math.abs(e.clientX - from.x) > PRESS_SLOP_PX || Math.abs(e.clientY - from.y) > PRESS_SLOP_PX)) stop()
    },
    onPointerUp: stop,
    onPointerCancel: stop,
  }
  return { pressed, handlers }
}

// ── One-open-at-a-time ───────────────────────────────────────────────────
// Only one row's actions stay revealed within a list — opening a second row
// snaps the first shut, same as iOS Mail's swipe actions. A row outside any
// group keeps its own open state instead.
//
// And anything else puts an open row away, as iPhone lists do (the user,
// Oct 16), on a phone and a computer alike: a scroll, over the row too, or
// a tap or click elsewhere. A tap on another row of the same list does only
// that — it doesn't also open that row's listing; the group notes the press
// that did it, so that row knows to swallow its click.
type Dismissal = {
  /** This touch put a row away. */
  note: (touch: Event) => void
  /** Forgets it, unless `touch` is the one noted. */
  forgetUnless: (touch: Event) => void
  /** Whether a row was just put away, forgetting it. */
  take: () => boolean
}
type Group = {
  id: string
  openId: string | null
  setOpenId: Dispatch<SetStateAction<string | null>>
  dismissal: Dismissal
}
const SwipeRowGroupContext = createContext<Group | null>(null)

export function SwipeRowGroup({ children }: { children: ReactNode }) {
  const id = useId()
  const [openId, setOpenId] = useState<string | null>(null)
  const dismissedBy = useRef<Event | null>(null)
  const dismissal = useMemo<Dismissal>(
    () => ({
      note: (touch) => {
        dismissedBy.current = touch
      },
      forgetUnless: (touch) => {
        if (dismissedBy.current !== touch) dismissedBy.current = null
      },
      take: () => {
        const was = dismissedBy.current !== null
        dismissedBy.current = null
        return was
      },
    }),
    [],
  )
  const value = useMemo(() => ({ id, openId, setOpenId, dismissal }), [id, openId, dismissal])
  return <SwipeRowGroupContext.Provider value={value}>{children}</SwipeRowGroupContext.Provider>
}

export default function SwipeRow({
  rowId,
  actions,
  enabled = true,
  className = '',
  contentClassName = '',
  contentRef,
  onContentClick,
  children,
}: {
  /** Identifies this row within its SwipeRowGroup. */
  rowId: string
  actions: SwipeAction[]
  /** False renders the row with no gesture at all — for a surface that
   *  reveals these actions some other way (the category card's desktop
   *  hover row), or a row with nothing to act on (a hospital). */
  enabled?: boolean
  /** Classes for the wrapper, which spans the content and the revealed
   *  strip both. The component adds what the gesture itself depends on. */
  className?: string
  /** The sliding element — the row itself, which moves to reveal the strip.
   *  It must paint an opaque background, or the strip shows through it. */
  contentClassName?: string
  contentRef?: Ref<HTMLDivElement>
  /** The row's own tap. Never fires for the click a swipe ends with, or for
   *  a tap on a row that's open — that tap closes it instead. */
  onContentClick?: () => void
  children: ReactNode
}) {
  // Share sits left of Save, which stays at the row's edge — that's the
  // button a visitor already has muscle memory for, so a small swipe still
  // reveals it first.
  const ordered = useMemo(() => [...actions].sort((a, b) => (a.id === 'save' ? 1 : 0) - (b.id === 'save' ? 1 : 0)), [actions])
  const revealWidth = ordered.length * ACTION_WIDTH
  const active = enabled && ordered.length > 0

  const group = useContext(SwipeRowGroupContext)
  const [localOpen, setLocalOpen] = useState(false)
  const isOpen = group ? group.openId === rowId : localOpen
  const setGroupOpenId = group?.setOpenId
  const onOpenChange = useCallback(
    (open: boolean) => {
      // Closing only clears the group if THIS row is the open one, so a
      // stale close from one row can't shut another that was opened since.
      if (setGroupOpenId) setGroupOpenId((prev) => (open ? rowId : prev === rowId ? null : prev))
      else setLocalOpen(open)
    },
    [setGroupOpenId, rowId],
  )

  const hoverCapable = useSyncExternalStore(subscribeHoverCapable, getHoverCapableSnapshot, getHoverCapableServerSnapshot)
  const press = useTouchPress()
  // No grey tap highlight of the browser's own either: the row's pressed
  // look is press's, after the same pause.
  const contentProps = { ...press.handlers, 'data-pressed': press.pressed ? '' : undefined }

  const [dragX, setDragX] = useState(0)
  const dragXRef = useRef(0)
  // True while a touch drag or a trackpad swipe gesture is actively moving
  // the row — covers both so the sync effect below doesn't fight either one.
  const activeGestureRef = useRef(false)
  // The same fact as activeGestureRef, as state, for RENDERING only — it
  // drops the settle transition while a finger or trackpad is moving the
  // row, so the row tracks it exactly. The ref keeps driving the drag maths:
  // reading state in the pointer-event closures can lag behind rapid-fire
  // move events across renders in a way a ref never does, and that's exactly
  // the math this file's comments are tuned around. Setting this changes
  // nothing about the gesture; it's written only when a gesture is claimed
  // and when it ends, both moments that re-render anyway.
  const [gestureLive, setGestureLive] = useState(false)
  const movedRef = useRef(false)
  const startXRef = useRef<number | undefined>(undefined)
  const startYRef = useRef(0)
  const startDragXRef = useRef(0)
  // Instantaneous velocity of the most recent pointer move (px/ms, negative
  // = moving left/opening), for the flick-commits-regardless-of-distance
  // check in endDrag — see FLICK_VELOCITY.
  const velocityRef = useRef(0)
  const lastMoveXRef = useRef(0)
  const lastMoveTimeRef = useRef(0)
  // Trackpad-path equivalent of startDragXRef — see the wheel handler below.
  const wheelStartXRef = useRef(0)
  const wheelSettleTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // The trackpad gesture in progress: how far it's gone, and what it's
  // become — undecided, the row's swipe, or the list's scroll.
  const wheelGestureRef = useRef<{ x: number; y: number; last: number; mode: 'undecided' | 'row' | 'scroll' } | null>(null)
  const wrapperRef = useRef<HTMLDivElement>(null)

  // Keeps the row in sync when it's closed externally (another row opened,
  // an action fired, or an outside click landed) without fighting an
  // in-progress drag/swipe.
  useEffect(() => {
    if (!activeGestureRef.current) {
      dragXRef.current = isOpen ? -revealWidth : 0
      setDragX(dragXRef.current)
    }
  }, [isOpen, revealWidth])

  // Anything else puts an open row away, as iPhone lists do (the user,
  // Oct 16), and the same on a computer (the user, the same day): see
  // SwipeRowGroup. On pressing down, not on the click, so a scroll that
  // starts elsewhere on a touch screen puts the row away too.
  const groupId = group?.id
  const dismissal = group?.dismissal
  useEffect(() => {
    if (!active || !isOpen) return
    function onDocPointerDown(e: PointerEvent) {
      const target = e.target as Element | null
      if (!target || wrapperRef.current?.contains(target)) return
      onOpenChange(false)
      if (dismissal && groupId && target.closest(`[data-swipe-group="${CSS.escape(groupId)}"]`)) dismissal.note(e)
    }
    document.addEventListener('pointerdown', onDocPointerDown, true)
    return () => document.removeEventListener('pointerdown', onDocPointerDown, true)
  }, [active, isOpen, onOpenChange, groupId, dismissal])

  // A computer's scroll is a wheel, with no press to see: a scroll anywhere,
  // over this row too, puts it away. Decided per gesture as the row's own
  // wheel handler decides one, so a sideways swipe (closing this row, or
  // opening another) isn't taken for a scroll. Watching starts once the row
  // is open, after its opening swipe has settled.
  useEffect(() => {
    if (!active || !hoverCapable || !isOpen) return
    let gesture: { x: number; y: number; last: number } | null = null
    function onDocWheel(e: WheelEvent) {
      if (!gesture || e.timeStamp - gesture.last > GESTURE_GAP_MS) gesture = { x: 0, y: 0, last: e.timeStamp }
      gesture.last = e.timeStamp
      gesture.x += e.deltaX
      gesture.y += e.deltaY
      if (Math.abs(gesture.y) >= CLAIM_PX && Math.abs(gesture.y) > Math.abs(gesture.x)) onOpenChange(false)
    }
    document.addEventListener('wheel', onDocWheel, { capture: true, passive: true })
    return () => document.removeEventListener('wheel', onDocWheel, { capture: true })
  }, [active, hoverCapable, isOpen, onOpenChange])

  function onPointerDown(e: React.PointerEvent) {
    // A touch that didn't put another row away clears the note that one did.
    dismissal?.forgetUnless(e.nativeEvent)
    // Desktop uses a trackpad swipe (the wheel handler below), not a
    // held-mouse drag.
    if (hoverCapable || !active) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    startXRef.current = e.clientX
    startYRef.current = e.clientY
    startDragXRef.current = dragX
    activeGestureRef.current = false
    movedRef.current = false
    velocityRef.current = 0
    lastMoveXRef.current = e.clientX
    lastMoveTimeRef.current = e.timeStamp
  }

  function onPointerMove(e: React.PointerEvent) {
    if (hoverCapable || !active || startXRef.current === undefined) return
    const delta = e.clientX - startXRef.current
    if (!activeGestureRef.current) {
      // Claims the gesture only once it's CLEARLY horizontal — not just past
      // a flat threshold, but past it with more horizontal movement than
      // vertical. A plain `abs(delta) >= 8` check still let a
      // mostly-vertical drag claim the row the moment its horizontal
      // component ticked past 8px, even while the same drag was also moving
      // the list up/down — exactly the "swiping left still triggers the
      // up/down scroll" feel Spotify/WhatsApp don't have. Comparing against
      // deltaY is what actually locks the two apart: a vertical-dominant
      // drag never satisfies this, so it never captures here and never
      // calls stopPropagation below, leaving any ancestor's own vertical
      // handling (the map sheet's) completely unaffected for that gesture.
      const deltaY = e.clientY - startYRef.current
      if (Math.abs(delta) < CLAIM_PX || Math.abs(delta) <= Math.abs(deltaY) * CLAIM_RATIO) {
        // A scroll starting on this row, open, puts it away, as one
        // starting anywhere else does.
        if (isOpen && Math.abs(deltaY) >= CLAIM_PX && Math.abs(deltaY) > Math.abs(delta)) onOpenChange(false)
        return
      }
      activeGestureRef.current = true
      setGestureLive(true)
      movedRef.current = true
      // Can throw if the pointer was already released between events (fast
      // flicks) — capture is a nicety here, not required for the drag math.
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {}
    }
    // Claimed as horizontal (this event or an earlier one in the same
    // gesture) — stop it from also bubbling to an ancestor's vertical-drag
    // listener (the map sheet's): once a gesture is horizontal, it should
    // never also read as a vertical drag/scroll.
    e.stopPropagation()
    dragXRef.current = Math.min(0, Math.max(-revealWidth, startDragXRef.current + delta))
    setDragX(dragXRef.current)
    // Instantaneous, not averaged over the whole gesture — a drag that
    // starts slow and ends in a fast flick should commit on that flick, not
    // get diluted by the slow start.
    const dt = e.timeStamp - lastMoveTimeRef.current
    if (dt > 0) velocityRef.current = (e.clientX - lastMoveXRef.current) / dt
    lastMoveXRef.current = e.clientX
    lastMoveTimeRef.current = e.timeStamp
  }

  function endDrag(e: React.PointerEvent) {
    if (hoverCapable || !active) return
    startXRef.current = undefined
    if (activeGestureRef.current) {
      // Same reasoning as onPointerMove's own stopPropagation — without it,
      // an ancestor's pointerup (the map sheet's) could still resolve a
      // snap-point change from whatever small residual vertical delta it
      // saw before this gesture locked itself to horizontal.
      e.stopPropagation()
      const shouldOpen = resolveOpenState(dragX, startDragXRef.current, velocityRef.current, revealWidth)
      onOpenChange(shouldOpen)
      dragXRef.current = shouldOpen ? -revealWidth : 0
      setDragX(dragXRef.current)
    } else if (e.type === 'pointercancel' && isOpen) {
      // The browser took the touch for its own scroll, before this row
      // saw it move far enough to tell.
      onOpenChange(false)
    }
    activeGestureRef.current = false
    setGestureLive(false)
  }

  // Registered as a native, non-passive listener rather than React's onWheel
  // prop — React attaches wheel handlers passively by default, which
  // silently ignores preventDefault() and lets the list scroll sideways
  // underneath the swipe.
  //
  // On the wrapper, not the content — once a row is open, the content has
  // slid out from under the cursor, and a swipe-to-close gesture starting
  // over the revealed buttons would land on them and never reach a
  // content-level handler at all. The wrapper spans the whole row (content
  // and the revealed strip both), so a swipe closes the row no matter where
  // over it it starts.
  useEffect(() => {
    if (!active || !hoverCapable) return
    const el = wrapperRef.current
    if (!el) return
    function onWheel(e: WheelEvent) {
      // Any real horizontal component gets prevented, not just events where
      // it dominates deltaY — Chrome/Safari decide whether to hijack the
      // *whole* gesture as swipe-navigation from its first couple of ticks,
      // which often start diagonal before settling into a clean horizontal
      // swipe. Waiting for deltaX to clearly win before calling
      // preventDefault() left those opening ticks unconsumed, which was
      // enough on its own to trigger the browser's back gesture — most
      // noticeable swiping right to close a row that's already open. A tiny
      // noise floor keeps genuine vertical scrolling (deltaX ~ 0) untouched.
      //
      // Then one gesture is one thing (the user, Oct 16: a row's swipe
      // sometimes pulled the whole list with it, and before that, rows
      // opened while scrolling). Like a finger's drag, a gesture is decided
      // once it has gone CLAIM_PX: clearly sideways, it's the row's, and
      // takes every tick until it settles, its up-and-down too, so the list
      // stays put; otherwise it's a scroll, whose sideways drift opens
      // nothing. Until it's decided, and all through a scroll, sideways
      // ticks are still kept from the browser, per the paragraph above.
      // Deciding on the first tick instead let a swipe whose fingers landed
      // a little up-and-down count as a scroll, and its sideways ticks
      // went on to slide the whole page toward Back (the user, Oct 16).
      const now = e.timeStamp
      let gesture = wheelGestureRef.current
      if (!gesture || now - gesture.last > GESTURE_GAP_MS) gesture = { x: 0, y: 0, last: now, mode: 'undecided' }
      wheelGestureRef.current = gesture
      gesture.last = now
      const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY)
      let deltaX = e.deltaX
      if (gesture.mode !== 'row') {
        if (gesture.mode === 'undecided') {
          gesture.x += e.deltaX
          gesture.y += e.deltaY
          if (Math.abs(gesture.x) >= CLAIM_PX && Math.abs(gesture.x) > Math.abs(gesture.y) * CLAIM_RATIO) {
            gesture.mode = 'row'
            // The ticks held while it was undecided count toward the swipe.
            deltaX = gesture.x
          } else if (Math.abs(gesture.y) >= CLAIM_PX) gesture.mode = 'scroll'
        }
        if (gesture.mode !== 'row') {
          if (sideways) e.preventDefault()
          return
        }
      }
      e.preventDefault()
      // The first tick since the last settle is this gesture's baseline for
      // resolveOpenState's traveled-distance check.
      if (!activeGestureRef.current) wheelStartXRef.current = dragXRef.current
      activeGestureRef.current = true
      setGestureLive(true)
      // Trackpad "swipe left" reports positive deltaX under macOS's default
      // natural-scrolling direction — subtracting it moves the row left, the
      // same direction the fingers moved, mirroring the touch-drag math above.
      dragXRef.current = Math.min(0, Math.max(-revealWidth, dragXRef.current - deltaX))
      setDragX(dragXRef.current)
      if (wheelSettleTimer.current) clearTimeout(wheelSettleTimer.current)
      // Wheel events have no discrete "end" the way pointerup does — treat a
      // short gap since the last tick as the gesture finishing, then snap
      // open or closed the same way a touch drag resolves on release. No
      // velocity signal on this path (trackpad ticks don't carry timestamps
      // worth trusting the way pointermove's do), so it's distance-only.
      wheelSettleTimer.current = setTimeout(() => {
        activeGestureRef.current = false
        wheelGestureRef.current = null
        setGestureLive(false)
        const shouldOpen = resolveOpenState(dragXRef.current, wheelStartXRef.current, 0, revealWidth)
        onOpenChange(shouldOpen)
        dragXRef.current = shouldOpen ? -revealWidth : 0
        setDragX(dragXRef.current)
      }, GESTURE_GAP_MS)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [active, hoverCapable, onOpenChange, revealWidth])

  function onContentClickCapture(e: ReactMouseEvent) {
    // Swallow the click that follows a drag/swipe, and use a click on an
    // already-open row to close it instead of firing the row's normal
    // action — same "dismiss before you can act again" rule on both touch
    // and desktop.
    const dismissing = dismissal?.take() ?? false
    if (movedRef.current || isOpen || dismissing) {
      e.preventDefault()
      e.stopPropagation()
      movedRef.current = false
      if (isOpen) onOpenChange(false)
    }
  }

  if (!active) {
    return (
      <div className={`relative ${className}`}>
        <div ref={contentRef} className={contentClassName} style={NO_TAP_HIGHLIGHT} onClick={onContentClick} {...contentProps}>
          {children}
        </div>
      </div>
    )
  }

  const displaced = dragX !== 0 || isOpen
  const contentStyle: CSSProperties = {
    // Only while displaced. A transform — even translateX(0) — makes the
    // content its own stacking context, and the category card has a hover
    // tooltip on its cert badge that has to paint over the card below it;
    // scoped to the row, the next card in the list covers it.
    transform: dragX ? `translateX(${dragX}px)` : undefined,
    transition: gestureLive ? 'none' : SETTLE_TRANSITION,
    ...NO_TAP_HIGHLIGHT,
  }

  return (
    <div
      ref={wrapperRef}
      // overscroll-x-none opts this element's own axis out of the browser's
      // native horizontal overscroll handling — its swipe-navigation
      // recognizer (the elastic full-page slide during a trackpad swipe)
      // isn't a scroll-chaining question at all, and doesn't reliably back
      // off just because the wheel event was preventDefault()'d down here.
      // Gmail and X suppress the same "whole page rubber-bands during a
      // horizontal gesture" glitch the same way.
      //
      // touch-pan-y hands vertical scrolling back to the browser natively
      // and keeps only horizontal movement for the gesture. It's here on the
      // wrapper, with the pointer handlers, for the same reason the wheel
      // listener is: a drag starting over the revealed buttons has to close
      // the row too.
      //
      // overflow-hidden only while displaced: at rest this element is
      // transparent to layout, which the category card needs, since its cert
      // badge's hover tooltip spills past the card and clipping would cut it
      // off. Nobody hovers a badge mid-swipe.
      className={`relative overscroll-x-none touch-pan-y ${displaced ? 'overflow-hidden' : ''} ${className}`}
      data-swipe-group={groupId}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      {/* Mounted only while there's a displacement to reveal it. An
          always-mounted strip behind an opaque row is invisible either way,
          but it isn't gone: its buttons stay in the tab order and the
          accessibility tree, so a keyboard or screen-reader visitor would
          land on controls nobody can see — the map list did exactly that
          until it moved onto this component. NOT aria-hidden while it's up,
          though: a VoiceOver user performs this swipe like anyone else, and
          hiding what it reveals would leave them holding controls their
          screen reader says aren't there. */}
      {displaced && (
        <div className="absolute inset-y-0 right-0 flex" style={{ width: revealWidth }}>
          {ordered.map((action) => (
            <button
              key={action.id}
              type="button"
              aria-label={action.ariaLabel}
              onClick={(e) => {
                e.stopPropagation()
                action.onSelect()
                // Share doesn't close the row: the clipboard fallback's
                // "Copied!" is its own caption, and closing would hide it
                // before anyone reads it.
                if (action.id !== 'share') onOpenChange(false)
              }}
              className="group/act flex flex-1 cursor-pointer items-center justify-center"
            >
              {/* active:brightness-90, a filter, not an active:bg-* class:
                  the circle's colour is an inline style, which a Tailwind
                  background class can't darken. A filter darkens whatever's
                  painted regardless of how the colour got there. */}
              <span
                data-testid="swipe-circle"
                className="flex h-[50px] w-[50px] items-center justify-center rounded-full text-white transition-[filter] group-active/act:brightness-90"
                style={{ backgroundColor: actionColor(action) }}
              >
                <ActionGlyph action={action} />
              </span>
            </button>
          ))}
        </div>
      )}
      {/* While it's moved aside, the row is a grey card with round corners,
          as iMessage's is (the user, Dec 12). bg-slate-100! beats the row's
          own bg-white; both are themed, so it's right in dark too. */}
      <div
        ref={contentRef}
        className={displaced ? `${contentClassName} overflow-hidden rounded-2xl bg-slate-100!` : contentClassName}
        style={contentStyle}
        onClickCapture={onContentClickCapture}
        onClick={onContentClick}
        {...contentProps}
      >
        {children}
      </div>
    </div>
  )
}
