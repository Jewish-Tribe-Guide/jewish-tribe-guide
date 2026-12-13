'use client'

import { greeting } from '@/lib/phoneHome'

/** The top of the phone's home (board H2b, Dec 12): "Good evening", and
 *  "Saturday night in Philadelphia" under it. The page is built ahead of
 *  time, so the words wait for the clock; the room for them doesn't, so
 *  the search under it never moves. */
export default function HomeGreeting({ now, timezone, region }: { now: number | null; timezone: string; region: string }) {
  const g = greeting(now, timezone)
  return (
    <div data-testid="home-greeting" className="min-h-[3.75rem]">
      {g && (
        <>
          <p className="text-[1.625rem] font-extrabold leading-[1.15] tracking-[-0.015em] text-ink">{g.hello}</p>
          <p className="mt-[3px] text-[0.9375rem] font-medium text-muted">
            {g.when}
            {region && ` in ${region}`}
          </p>
        </>
      )}
    </div>
  )
}
