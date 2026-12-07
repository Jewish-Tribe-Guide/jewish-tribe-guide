'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { moveBackTo, moveTo } from '@/components/admin/useScreenHistory'
import { stepsIn, withSteps } from '@/lib/stepAddress'

// ─────────────────────────────────────────────────────────────────────────────
// A sheet over a page, in the address (AGENTS.md: "A screen of its own is an
// entry in the browser's history"): ?sheet=filters while the Filters are
// open on a category page or the Map.
//
// Opening it is an entry, so the phone's Back (or the browser's) closes the
// sheet and stays on the page, and Forward opens it again. Until Dec 6 it
// was state alone: Back left the page under it, and Forward came back to the
// page with the sheet still up, the way it was left (a tester).
//
// Closed on the page (Show N, the backdrop, a drag down), it steps back over
// its entry, unless a filter chosen in it has changed the address (they are
// written in place, not pushed): the entry behind is then out of date, and
// the page's address is written over the sheet's instead.
//
// Read on opening (a reload with ?sheet=filters opens it) and on every Back
// and Forward.
// ─────────────────────────────────────────────────────────────────────────────

/** Whether the address has the sheet named `name` open. */
export const sheetOpenIn = (search: string, name: string) => {
  const path = stepsIn(search, 'sheet')
  return path.length === 1 && path[0] === name
}

export function useSheetInAddress(name: string): { open: boolean; setOpen: (open: boolean) => void } {
  const router = useRouter()
  const [open, setOpenState] = useState(false)
  // As of the last move, for a second one before the next render.
  const now = useRef(false)
  // Our own step back, on its way: its popstate is ours, not the visitor's.
  const ownBacks = useRef(0)
  // The page's address when it opened: the entry behind the sheet's.
  const openedFrom = useRef<string | null>(null)

  useEffect(() => {
    const read = () => {
      now.current = sheetOpenIn(window.location.search, name)
      setOpenState(now.current)
    }
    read()
    const onPop = () => {
      if (ownBacks.current === 0) read()
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [name])

  const setOpen = useMemo(() => {
    const at = (path: string[]) => () => withSteps(window.location.pathname, window.location.search, 'sheet', path)
    return (to: boolean) => {
      if (now.current === to) return
      now.current = to
      setOpenState(to)
      if (to) {
        void moveTo(router, 'push', () => {
          openedFrom.current = at([])()
          return at([name])()
        }, { keepState: true })
        return
      }
      // Back over its entry while the page behind it is what it shows; once
      // a filter has changed the address, that entry is out of date, so the
      // page's address is written in place instead. Not left to moveBackTo's
      // own look behind: Safari before 26 has no Navigation API to look with.
      const from = openedFrom.current
      openedFrom.current = null
      ownBacks.current++
      void moveBackTo(router, () => (from !== null && at([])() === from ? 1 : 0), at([]), { keepState: true }).finally(() => ownBacks.current--)
    }
  }, [router, name])

  return { open, setOpen }
}
