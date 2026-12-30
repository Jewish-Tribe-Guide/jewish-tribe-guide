'use client'

import { useEffect, useState } from 'react'

// ── How much of the screen's foot the keyboard is over ──────────────────────
// An iPhone's keyboard comes up over the page: the page keeps its height
// and only the part still in view (the visual viewport) gets shorter. So a
// list that fits the screen has nothing to scroll, though its last rows
// are under the keys. Set location's results on a phone did that (the
// owner, Dec 28: "I can't scroll but my keyboard is definitely blocking
// some listings", beside a DoorDash screen whose list still scrolls).
//
// This is the height covered, in CSS pixels: what a scroller adds under
// its content so every row can be brought above the keys. Zero where the
// keyboard shrinks the page itself (Android's default) and on a computer.

/** A sliver of difference is the browser's own bars, not a keyboard. */
const LEAST_PX = 60

export function keyboardCover(win: Pick<Window, 'innerHeight' | 'visualViewport'>): number {
  const view = win.visualViewport
  if (!view) return 0
  const covered = Math.round(win.innerHeight - (view.height + view.offsetTop))
  return covered >= LEAST_PX ? covered : 0
}

export function useKeyboardCover(on = true): number {
  const [cover, setCover] = useState(0)
  useEffect(() => {
    const view = on ? window.visualViewport : null
    if (!view) return
    const read = () => setCover(keyboardCover(window))
    read()
    view.addEventListener('resize', read)
    view.addEventListener('scroll', read)
    return () => {
      view.removeEventListener('resize', read)
      view.removeEventListener('scroll', read)
      setCover(0)
    }
  }, [on])
  return cover
}
