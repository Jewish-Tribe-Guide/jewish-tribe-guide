'use client'

import { useMemo, useSyncExternalStore } from 'react'

/** The part of the screen a person can actually see, keyboard left out.
 *
 *  An iPhone's keyboard slides over the page rather than shrinking it, so
 *  `position: fixed; bottom: 0` lands under the keyboard and `innerHeight`
 *  never changes. `visualViewport` is the visible part: its height loses the
 *  keyboard, and its offsetTop is how far Safari scrolled the page to keep a
 *  field in view. Android Chrome shrinks the page itself, so there the two
 *  agree and nothing moves.
 *
 *  Null while inactive, without visualViewport, or while nothing covers the
 *  page, so a caller's ordinary layout stands. */
export type VisibleArea = { top: number; height: number }

export function visibleAreaNow(): VisibleArea | null {
  if (typeof window === 'undefined' || !window.visualViewport) return null
  const vv = window.visualViewport
  // Under a pixel is rounding, not a keyboard.
  if (vv.offsetTop < 1 && window.innerHeight - vv.height < 1) return null
  return { top: Math.round(vv.offsetTop), height: Math.round(vv.height) }
}

function subscribe(onChange: () => void): () => void {
  const vv = window.visualViewport
  if (!vv) return () => {}
  vv.addEventListener('resize', onChange)
  vv.addEventListener('scroll', onChange)
  return () => {
    vv.removeEventListener('resize', onChange)
    vv.removeEventListener('scroll', onChange)
  }
}

// A string, so an unchanged area is an unchanged snapshot.
const key = () => {
  const a = visibleAreaNow()
  return a ? `${a.top},${a.height}` : ''
}
const subscribeNone = () => () => {}
const none = () => ''

export function useVisibleArea(active: boolean): VisibleArea | null {
  const k = useSyncExternalStore(active ? subscribe : subscribeNone, active ? key : none, none)
  return useMemo(() => {
    if (!k) return null
    const [top, height] = k.split(',').map(Number)
    return { top, height }
  }, [k])
}
