'use client'

import { useEffect, useRef, useState } from 'react'

/** How far a finger moves before it's a drag, not a tap (as the search
 *  screen's DRAG_PX). */
const DRAG_PX = 10

/** A box in the page (a category page's search) lets go when a finger drags
 *  the page, as the search screen's rows do and an iPhone app's search
 *  does: the keyboard goes down and more of the list shows (the user, Dec
 *  15). Only while the box has the focus; a drag that starts on the box
 *  itself (moving the caret) doesn't count, and a tap isn't a drag. */
export function useLetGoOnPageDrag<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [focused, setFocused] = useState(false)
  useEffect(() => {
    const box = ref.current
    if (!focused || !box) return
    let startY: number | null = null
    const start = (e: TouchEvent) => {
      startY = e.target instanceof Node && box.contains(e.target) ? null : (e.touches[0]?.clientY ?? null)
    }
    const move = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY
      if (startY === null || y === undefined || Math.abs(y - startY) < DRAG_PX) return
      startY = null
      if (document.activeElement === box) box.blur()
    }
    document.addEventListener('touchstart', start, { passive: true })
    document.addEventListener('touchmove', move, { passive: true })
    return () => {
      document.removeEventListener('touchstart', start)
      document.removeEventListener('touchmove', move)
    }
  }, [focused])
  return { ref, onFocus: () => setFocused(true), onBlur: () => setFocused(false) }
}
