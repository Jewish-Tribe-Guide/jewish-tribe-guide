'use client'

import Link, { useLinkStatus } from 'next/link'
import { useState, type ComponentProps } from 'react'

/** A link that starts loading its page the moment someone shows they mean
 *  to open it, and shows the tap at once (the slow first click, Dec 6).
 *
 *  Before then it prefetches nothing, as every home link did: a phone's
 *  home has a dozen-plus category links, and prefetching them all as they
 *  scroll past costs data nobody asked for (budgets.spec.ts). Once a
 *  pointer rests on it, a finger touches it or the keyboard reaches it, it
 *  prefetches in full (`prefetch={true}`), so by the time the finger lifts
 *  the page's data and code are on their way. That is Next's own
 *  hover-prefetch pattern (docs: guides/prefetching, "Hover-triggered
 *  prefetch"), with a touch counting as a hover, since a phone has no
 *  hover and a finger is down about a tenth of a second before the tap.
 *
 *  Put <LinkPending /> inside it where the tap should show: Next marks a
 *  link pending from the tap until its page is drawn, and a category page
 *  can take a moment to draw (Food, 75 places, about half a second on a
 *  phone), with nothing else on screen saying the tap landed. */
export default function IntentLink({ onPointerEnter, onPointerDown, onFocus, ...props }: Omit<ComponentProps<typeof Link>, 'prefetch'>) {
  const [intent, setIntent] = useState(false)
  return (
    <Link
      {...props}
      prefetch={intent}
      data-intent={intent ? '' : undefined}
      onPointerEnter={(e) => {
        setIntent(true)
        onPointerEnter?.(e)
      }}
      onPointerDown={(e) => {
        setIntent(true)
        onPointerDown?.(e)
      }}
      onFocus={(e) => {
        setIntent(true)
        onFocus?.(e)
      }}
    />
  )
}

/** The tapped link's own sign that its page is coming: a pale wash over
 *  the box it sits in (which needs `relative`), fading in. Always there,
 *  only its opacity changes, so nothing moves (Next's advice for
 *  useLinkStatus). Must be inside the link. */
export function LinkPending({ className = 'rounded-[inherit]' }: { className?: string }) {
  const { pending } = useLinkStatus()
  return (
    <span
      aria-hidden="true"
      data-testid="link-pending"
      data-pending={pending ? '' : undefined}
      className={`pointer-events-none absolute inset-0 bg-white/55 transition-opacity duration-150 ${pending ? 'animate-pulse opacity-100' : 'opacity-0'} ${className}`}
    />
  )
}
