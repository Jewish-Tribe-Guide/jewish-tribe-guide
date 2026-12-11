// ─────────────────────────────────────────────────────────────────────────────
// How big a title is in the phone header (Nov 16, the user: the titles were
// too small next to an app like Spotify; "be aware of long names").
//
// 22px bold when it fits, stepping down to 15px (then two lines) before it is
// cut off. The room a title gets depends on the phone and on what sits
// beside it (127px on a 320px phone next to "Set location"), so FitTitle
// measures it; this is only its first guess, from the length, so the server
// draws something close and the step after it is small or none.
// The computer header has its own size and ignores both.
// ─────────────────────────────────────────────────────────────────────────────

export const TITLE_STEPS = [22, 19, 17, 15] as const

export function headerTitleSize(text: string): number {
  if (text.length <= 12) return 22
  if (text.length <= 18) return 19
  if (text.length <= 22) return 17
  return 15
}

/** The biggest step at which the title fits, asked by `fits` (which sets
 *  the size and measures); the smallest when none does. */
export function fitTitleSize(fits: (px: number) => boolean, steps: readonly number[] = TITLE_STEPS): number {
  for (const px of steps) if (fits(px)) return px
  return steps[steps.length - 1]
}

/** The site's name beside the logo: 20 bold, then 17 and 15 before two
 *  lines. It was 17 semibold, as WhatsApp's header names are (board
 *  phone-layout-7), and looked too small between a 44px logo and two 44px
 *  round buttons (the user, Dec 11: "you don't think the title looks too
 *  small compared to big buttons/logo?"); WhatsApp's icons are small and
 *  bare, ours are not. Bold, as a category's title is. */
export const SITE_NAME_STEPS = [20, 17, 15] as const

/** The first guess for the site's name, so the server draws it at the size
 *  a phone keeps: "Philly Jewish Guide" (19 letters) is 169px at 20 bold,
 *  which fits beside the logo and two buttons from 375px up. */
export function siteNameSize(text: string): number {
  if (text.length <= 20) return 20
  if (text.length <= 24) return 17
  return 15
}
