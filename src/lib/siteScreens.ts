import type { CategoryConfig, CategoryKind } from './categories'

// Candle Lighting: a screen of the site rather than a list of places, so an
// admin switches it on or off and that's all (it looks the same everywhere,
// Nov 3). It is still a `category` row underneath, which is what the public
// site reads. No row and a hidden row both read as off.
//
// Every other page is a list of places (tracker 110, Nov 30): the Eruv is a
// listing page whose fields include a Status and a Map, the Map is the site's
// own screen with no row at all (its zoom is a site setting), and Jewish
// Medical Resources is gone (the hospitals took its place, Oct 31).

export type SiteScreen = {
  kind: Extract<CategoryKind, 'zmanim'>
  label: string
  icon: string
}

export const SITE_SCREENS: readonly SiteScreen[] = [
  { kind: 'zmanim', label: 'Candle Lighting & Zmanim', icon: '🕯️' },
]

/** The screens with a row in Category pages' list. */
export const LISTED_SCREENS: readonly SiteScreen[] = SITE_SCREENS

/** A screen, its row if it has one, and whether it's on. */
export function screenState(categories: readonly CategoryConfig[], screen: SiteScreen) {
  const row = categories.find((c) => c.kind === screen.kind)
  return { screen, row, on: !!row && row.active !== false }
}

/** Each switched screen, its row if it has one, and whether it's on. */
export function siteScreenState(categories: readonly CategoryConfig[]) {
  return SITE_SCREENS.map((screen) => screenState(categories, screen))
}
