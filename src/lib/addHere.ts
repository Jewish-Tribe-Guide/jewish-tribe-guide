'use client'

import { useEffect, useEffectEvent } from 'react'

// The computer's "Tell us" sits in the site header (tracker 115, board D1),
// the same on every screen, but what it opens depends on the screen: a
// category page's own box knows its category (its "Add a place yourself"
// goes straight to "Add to Food") and the listing open on it (which comes
// along, board L2), and everywhere else the site's own box opens. So the
// header asks the screen first: ADD_HERE, which a screen with its own box
// takes (preventDefault), and only if none does, OPEN_ADD, the site's own
// box (SiteAddButton).
//
// Every Add starts the same way (tracker 115, "one path for every Add"): at
// "Add a place" (S1), or at "Add to <page>" (S2) where the page is known,
// with what was typed already in "What's it called?". The site's is
// openSiteAdd; a category page's is its own tellAdd.

export const ADD_HERE = 'jpc:add-here'
export const OPEN_ADD = 'jpc:open-add'

/** What OPEN_ADD carries: `add` opens the site's box on "Add a place"
 *  rather than on Tell us, already searching for `query`. */
export type OpenAddDetail = { add?: boolean; query?: string; category?: string } | undefined

/** Opens the site's own Add, "Add a place", with `query` already in
 *  "What's it called?" (the home search's nothing-found card, Nov 28).
 *  With `category` it opens on that kind, "Add to Food", wherever the
 *  visitor is: "how do I add a restaurant" went to the Food page and an
 *  older form of its own until Dec 29. */
export function openSiteAdd(query?: string, category?: string): void {
  document.dispatchEvent(new CustomEvent<OpenAddDetail>(OPEN_ADD, { detail: { add: true, ...(query ? { query } : {}), ...(category ? { category } : {}) } }))
}

/** Opens Tell us: the screen's own box, if it has one, else the site's. */
export function requestTellUs(): void {
  const here = new CustomEvent(ADD_HERE, { cancelable: true })
  document.dispatchEvent(here)
  if (!here.defaultPrevented) document.dispatchEvent(new CustomEvent(OPEN_ADD))
}

/** A screen with its own box takes the header's Tell us, while `enabled`. */
export function useAddHere(enabled: boolean, onAdd: () => void): void {
  const add = useEffectEvent(onAdd)
  useEffect(() => {
    if (!enabled) return
    const take = (e: Event) => {
      e.preventDefault()
      add()
    }
    document.addEventListener(ADD_HERE, take)
    return () => document.removeEventListener(ADD_HERE, take)
  }, [enabled])
}
