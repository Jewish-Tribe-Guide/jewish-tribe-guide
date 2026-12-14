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
// activity tab and last 30 days can take you to activity tab"); places opens All places, every place A to Z (board F:
// "all buttons should be clickable to somewhere"). Fetched after the page, as the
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

const NUMBER = 'block text-[1.5rem] font-extrabold leading-8 tracking-[-0.02em] text-ink tabular-nums'
const LABEL = 'block whitespace-nowrap text-[0.8125rem] leading-5'

// Each number centred over its words, the three spread with space alone
// between them (F4: no dots, no lines; the user, Dec 14: "maybe no dots").
function Cell({ n, label, href }: { n: number; label: string; href?: string | null }) {
  const number = <span className={NUMBER}>{n.toLocaleString('en-US')}</span>
  // A link's words are blue, as the title's link is; a plain number's grey.
  return href ? (
    <Link href={href} data-testid="site-count" className="-my-1 block flex-auto py-1 text-center">
      {number}
      <span className={`${LABEL} font-medium text-primary`}>{label}</span>
    </Link>
  ) : (
    <div data-testid="site-count" className="flex-auto text-center">
      {number}
      <span className={`${LABEL} text-muted`}>{label}</span>
    </div>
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
    // Lines above and below, as Right now's rows have none (E4, F).
    <section data-testid="site-counts" aria-label="The guide in numbers" className="border-y border-slate-100 py-4">
      {counts === undefined ? (
        // The row's height while the numbers come.
        <div aria-hidden="true" className="h-[52px]" />
      ) : (
        // Three across the width (two before tonight's checks), each
        // number over its words.
        <div className="flex items-start gap-2">
          <Cell n={counts.places} label={counts.places === 1 ? 'place' : 'places'} href={routes.allPlaces(communitySlug)} />
          {counts.checkedToday && (
            <Cell
              n={counts.checkedToday.count}
              label="checked today"
              href={counts.linked ? routes.validatedNight(communitySlug, counts.checkedToday.night) : null}
            />
          )}
          <Cell
            n={counts.changes}
            label={`${counts.changes === 1 ? 'update' : 'updates'} in 30 days`}
            href={counts.linked ? routes.changes(communitySlug) : null}
          />
        </div>
      )}
    </section>
  )
}
