'use client'

import { startTransition, useEffect, useState } from 'react'
import { useHydrated } from '@/lib/useHydrated'

/** About a screen of rows: a phone shows six or seven two-line rows, a
 *  computer's two columns a dozen or so. */
export const FIRST_SCREEN_ROWS = 16

/** How many of a category page's rows to draw now: all of them, except on
 *  the first draw of a page opened from inside the site, which draws about
 *  a screen and the rest just after (Dec 6). Food's 75 rows took about half
 *  a second to draw on a phone, with the page before still on screen; a
 *  screen's worth takes a fifth of that, and the rest are below the fold.
 *
 *  The page built on the server, and the hydration that has to match it,
 *  always have every row: crawlers, a link preview and a visitor without
 *  JavaScript see the whole list. `useHydrated` is false there, and the
 *  state keeps its first value, so a hydrated page never drops rows.
 *
 *  The rest come in a transition, so a tap or a scroll that lands first
 *  isn't kept waiting. Returns Infinity once everything is drawn. */
export function useFirstScreenFirst(): number {
  const mountedInBrowser = useHydrated()
  const [firstScreenOnly, setFirstScreenOnly] = useState(mountedInBrowser)
  useEffect(() => {
    if (firstScreenOnly) startTransition(() => setFirstScreenOnly(false))
  }, [firstScreenOnly])
  return firstScreenOnly ? FIRST_SCREEN_ROWS : Infinity
}

/** A category page's groups cut to the rows being drawn, counted down the
 *  page across groups. A folded group (hidden) is out of sight, so its rows
 *  wait for the rest, but its line stays: it is the button that unfolds it.
 *  A group wholly below the first screen waits, heading and all. */
export function firstScreenSections<T, S extends { items: T[]; hidden?: boolean } = { items: T[]; hidden?: boolean }>(sections: S[], drawn: number): { section: S; waits: boolean; items: T[] }[] {
  let before = 0
  return sections.map((section) => {
    const take = section.hidden
      ? drawn === Infinity ? section.items.length : 0
      : Math.max(0, Math.min(section.items.length, drawn - before))
    const waits = !section.hidden && section.items.length > 0 && take === 0
    if (!section.hidden) before += section.items.length
    return { section, waits, items: take === section.items.length ? section.items : section.items.slice(0, take) }
  })
}
