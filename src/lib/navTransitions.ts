'use client'

import { useIsMobile } from '@/lib/useIsMobile'

// ── Shared enter/exit config for the <ViewTransition> wrapping a screen's
// own top-level content (Landing's <main>, SlugScreen's <main>) — the
// directional slide for "one level deeper" / "back" navigation between the
// home grid and a category, matching the OS convention native apps use for
// drill-down (see globals.css's .nav-forward/.nav-back rules for the actual
// animation).
//
// Mobile only — but that gating happens at the SOURCE of each navigation
// (Card in sections.tsx, SlugScreen's own onUp), not here. This used to read
// useIsMobile() right here instead, on the theory that whether the tag
// produces an animation could be decided entirely by the destination's own
// wrapper. That's exactly what broke it: useIsMobile() is documented "not
// for anything that must be correct on the very first paint" (it starts
// false and only corrects after an effect runs), and this config is read at
// the exact moment SlugScreen/Landing mounts fresh — the very case that
// doc warns about. A forward nav landed on a freshly-mounted SlugScreen
// whose own isMobile hadn't corrected yet, so the map silently fell back to
// NO_TRANSITION_MAP and the slide never played; Landing remounts on every
// "back to home" nav, so back was wrong close to every time. The source
// components tagging transitionTypes are already-mounted and stable by the
// time a visitor actually clicks — their own useIsMobile() has long since
// corrected — so the mobile check belongs there, and this map can just be
// an unconditional constant.
const NAV_TRANSITION_MAP = {
  'nav-forward': 'nav-forward',
  'nav-back': 'nav-back',
  default: 'none',
} as const

// Every phone, an iPhone included. From Sep 10 to Dec 29 an iPhone was
// given neither `enter` nor `exit` here: with both set around a <Suspense>
// that has a fallback (SlugScreen's shape) it froze, in Safari and in
// Chrome, which is Safari underneath (facebook/react#35336). That report
// was closed as fixed on Dec 17, 2025, and the owner's iPhone ran with
// both set for about forty moves on Dec 29 with nothing frozen. If it
// comes back, the cure was leaving both props off for those devices, not
// mapping them to 'none'.
export function useNavTransitionProps() {
  return { enter: NAV_TRANSITION_MAP, exit: NAV_TRANSITION_MAP, default: 'none' as const }
}

const FORWARD = ['nav-forward']

/** What a link one level down gives as its `transitionTypes`, so the page
 *  it opens slides in from the right: a category from the home. On a phone
 *  only; a computer's pages don't slide. Read where the link is drawn,
 *  which has long been on the screen by the time it is tapped, and not
 *  where the page arrives (see the note at the top). Nothing asked for the
 *  slide from October, when the home's cards that did were replaced, to
 *  Dec 29, so it ran on no phone and no test noticed:
 *  `e2e/slide.spec.ts` watches it now. */
export function useForwardSlide(): string[] | undefined {
  return useIsMobile() ? FORWARD : undefined
}

const NO_SLIDE = { enter: 'none', exit: 'none', default: 'none' } as const
// A screen one level down comes in from the right when a move named
// forward puts it in. Taken out, it is gone at once, and the screen under
// it is what moves (backReveal.ts).
const PLACE_SLIDE = {
  enter: { 'nav-forward': 'nav-forward', default: 'none' },
  exit: 'none',
  default: 'none',
} as const
// The screen it is drawn in place of (a place, when its editor opens)
// leaves to the left as it comes.
const UNDER_SLIDE = {
  enter: 'none',
  exit: { 'nav-forward': 'nav-forward', default: 'none' },
  default: 'none',
} as const

/** For the <ViewTransition> round a screen one level down from the one it
 *  is drawn over, on a phone: a place over its list. It slides in from the
 *  right when a move puts it in. The browser's own Back and Forward don't
 *  run a transition at all (React draws them at once, so the page is right
 *  before the browser restores its scroll), so a place left by Back has no
 *  slide of this kind: see backReveal.ts. Read from the
 *  screen it is drawn over, which is long on the screen by then (see the
 *  note at the top on why not from the arriving screen). Nothing slides on
 *  a computer. */
export function usePlaceSlide(phone: boolean) {
  return phone ? PLACE_SLIDE : NO_SLIDE
}

/** For the <ViewTransition> round the screen a deeper one replaces on a
 *  phone (a place, replaced by its editor): it leaves to the left as the
 *  other comes in from the right. */
export function useUnderSlide(phone: boolean) {
  return phone ? UNDER_SLIDE : NO_SLIDE
}

/** The name a move one level down goes by, for a change the page makes
 *  itself inside a transition (`addTransitionType`). */
export const FORWARD_SLIDE = FORWARD[0]
