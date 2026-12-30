// A slide is coming to the screen that Back is about to show.
//
// A screen one level down slides in by the browser's own page transition
// (React's <ViewTransition>, navTransitions.ts). Going back can't: the
// browser's Back carries no name for a transition, and React draws it at
// once, outside any transition, so the page is right before the browser
// puts its scroll back. So the screen being gone back to slides in by a
// plain class (`.reveal-slide-back`), and only when one of the site's own
// ‹ asked for it here, just before going back. The browser's own Back and
// an iPhone's edge swipe say nothing here and slide nothing: the swipe has
// already shown the move.
//
// A plain module-level value, not a CustomEvent. While a screen is hidden
// behind another, Next keeps it alive but its effects are torn down
// (React's <Activity>), so a listener added in one of its effects isn't
// there to hear an event sent as the ‹ is tapped. A value just sits until
// something reads it. It is good for a second: a ‹ that went somewhere
// else (a place opened from a search goes back to the search) mustn't
// slide whatever screen is shown next.
let markedAt: number | null = null
const GOOD_FOR_MS = 1000

/** Called by a screen's own ‹ just before it goes back, on a phone. */
export function markBackReveal(): void {
  markedAt = Date.now()
}

/** Called by the screen being shown again. One-shot: reading it clears it,
 *  so a later re-run (a resize, a second screen) doesn't replay it. */
export function consumeBackReveal(): boolean {
  const at = markedAt
  markedAt = null
  return at !== null && Date.now() - at <= GOOD_FOR_MS
}
