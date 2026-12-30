'use client'

import { createContext, useContext, useEffect } from 'react'

// Whether what a sheet holds has changes that haven't been sent. The
// sheet asks "Discard changes?" before a tap outside it, a pull down or
// Escape closes it over them (Sheet.tsx); what it holds says so here,
// with no prop to thread through whatever is between the two. Outside a
// sheet (a computer's dialog, a page) saying so does nothing.
const SheetUnsent = createContext<(unsent: boolean) => void>(() => {})

export const SheetUnsentProvider = SheetUnsent.Provider

/** Tells the sheet this is drawn in that it holds unsent changes, for as
 *  long as `unsent` is true and this is on the screen. */
export function useUnsentInSheet(unsent: boolean): void {
  const say = useContext(SheetUnsent)
  useEffect(() => {
    if (!unsent) return
    say(true)
    return () => say(false)
  }, [unsent, say])
}
