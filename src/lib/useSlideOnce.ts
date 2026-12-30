'use client'

import { useEffect, useState, type AnimationEvent } from 'react'

// A slide that plays once and is then taken off its element. Left on, its
// class plays again whenever the element is shown again after being
// hidden, which a screen kept alive behind another is every time it is
// come back to: the list slid in from the left on a second visit to its
// category, against the page sliding in from the right (the owner,
// Dec 29: "the movement of search bar lags behind the listings").
export function useSlideOnce(start = false) {
  const [sliding, setSliding] = useState(start)
  useEffect(() => {
    if (!sliding) return
    // If its end is never heard (hidden part way through).
    const late = setTimeout(() => setSliding(false), 700)
    return () => clearTimeout(late)
  }, [sliding])
  return {
    sliding,
    slide: () => setSliding(true),
    /** For the sliding element: the slide's end takes the class off (its
     *  fade ends sooner and is not the end of it). */
    onAnimationEnd: (e: AnimationEvent) => {
      if (e.target === e.currentTarget && e.animationName === 'slide') setSliding(false)
    },
  }
}
