'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { routes } from '@/lib/routes'
import type { SiteCounts as Counts } from '@/lib/siteCounts'

// The phone home's three numbers, flat on the page under Right now (board
// site-alive-dec14, E; the user, Dec 14: "Yes, build E"). Checked today and
// the 30 days open their proof on Activity, the night's "What was
// validated" and What changed, with blue words the way the title's link is
// (the user: "checked today can lead you to what was checked today from
// activity tab and last 30 days can take you to activity tab"). Places has
// no one page, so it's just the number. Fetched after the page, as the
// checks are; the row keeps its height while it comes, so nothing under it
// jumps.

type Answer = Counts & { linked: boolean }

const asked = new Map<string, Promise<Answer | null>>()

export function fetchSiteCounts(communitySlug: string): Promise<Answer | null> {
  let p = asked.get(communitySlug)
  if (!p) {
    p = fetch(`/api/counts?community=${encodeURIComponent(communitySlug)}`)
      .then((r) => r.json())
      .then((b) => (b?.ok && typeof b.places === 'number' && typeof b.changes === 'number' ? (b as Answer) : null))
      .catch(() => null)
    asked.set(communitySlug, p)
    // A failure isn't kept: the next page asks again.
    p.then((a) => a ?? asked.delete(communitySlug))
  }
  return p
}

/** For tests. */
export function clearSiteCounts(): void {
  asked.clear()
}

const NUMBER = 'flex items-center gap-1.5 text-[1.5rem] font-extrabold leading-8 tracking-[-0.02em] text-ink tabular-nums'
const LABEL = 'block whitespace-nowrap text-[0.8125rem] leading-5'

function Cell({ n, label, dot, href }: { n: number; label: string; dot?: boolean; href?: string | null }) {
  const body = (
    <>
      <span className={NUMBER}>
        {dot && <span aria-hidden="true" className="h-[9px] w-[9px] flex-none rounded-full bg-emerald-500" />}
        {n.toLocaleString('en-US')}
      </span>
      <span className={`${LABEL} ${href ? 'font-medium text-primary' : 'text-muted'}`}>{label}</span>
    </>
  )
  return href ? (
    <Link href={href} className="-my-1 block py-1">
      {body}
    </Link>
  ) : (
    <div>{body}</div>
  )
}

export default function SiteCounts({ communitySlug }: { communitySlug: string }) {
  const [counts, setCounts] = useState<Answer | null | undefined>(undefined)
  useEffect(() => {
    let live = true
    fetchSiteCounts(communitySlug).then((a) => live && setCounts(a))
    return () => {
      live = false
    }
  }, [communitySlug])

  // Couldn't be read: nothing, rather than numbers we can't stand behind.
  if (counts === null) return null
  return (
    <section data-testid="site-counts" aria-label="The guide in numbers" className="py-1.5">
      {counts === undefined ? (
        // The row's height while the numbers come.
        <div aria-hidden="true" className="h-[52px]" />
      ) : (
        // Three spread across the width, as drawn; two (before tonight's
        // checks) side by side from the left, not pushed to the edges.
        <div className={`flex ${counts.checkedToday ? 'justify-between gap-2' : 'gap-10'}`}>
          <Cell n={counts.places} label={counts.places === 1 ? 'place' : 'places'} />
          {counts.checkedToday && (
            <Cell
              n={counts.checkedToday.count}
              label="checked today"
              dot
              href={counts.linked ? routes.validatedNight(communitySlug, counts.checkedToday.night) : null}
            />
          )}
          <Cell
            n={counts.changes}
            label={`${counts.changes === 1 ? 'change' : 'changes'} in 30 days`}
            href={counts.linked ? routes.changes(communitySlug) : null}
          />
        </div>
      )}
    </section>
  )
}
