'use client'

import { useEffect, useLayoutEffect, useRef, useState, type AnimationEvent } from 'react'
import { consumeBackReveal } from './backReveal'

/** For a screen that another is drawn over and then taken away from (a
 *  list under a place, a place under its editor): what to put on it so it
 *  slides back in from the left when one of the site's own ‹ uncovers it
 *  (backReveal.ts), once. The class comes off when it has played: left on,
 *  it plays again whenever the screen is shown again after being hidden,
 *  which a screen kept alive behind another is every time it is come back
 *  to (the owner, Dec 29: "the movement of search bar lags behind the
 *  listings"), and a `translate` left on an element makes it the box that
 *  anything `fixed` inside it is measured from. */
export function useBackReveal(shown: boolean) {
  const [revealing, setRevealing] = useState(false)
  const was = useRef(shown)
  // Before paint, so it never shows a frame at rest first.
  useLayoutEffect(() => {
    if (shown && !was.current && consumeBackReveal()) setRevealing(true)
    was.current = shown
  }, [shown])
  useEffect(() => {
    if (!revealing) return
    // If its end is never heard (hidden part way through).
    const late = setTimeout(() => setRevealing(false), 700)
    return () => clearTimeout(late)
  }, [revealing])
  return {
    className: revealing ? 'reveal-slide-back' : undefined,
    onAnimationEnd: (e: AnimationEvent) => {
      if (e.target === e.currentTarget && e.animationName === 'slide') setRevealing(false)
    },
  }
}
