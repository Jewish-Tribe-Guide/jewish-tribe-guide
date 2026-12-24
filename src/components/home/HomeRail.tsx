'use client'

// The computer home's right column (board T6, Dec 16): Set location and
// Tell us, what's coming up on the calendar, and the visitor's saved
// places. Twitter's "What's happening" and "Who to follow" boxes, carrying
// this site's own answers. Computer only: a phone has none of it here.
import Link from 'next/link'
import type { ReactNode } from 'react'
import type { ZmanimData } from '@/types'
import type { CategoryConfig } from '@/lib/categories'
import { routes } from '@/lib/routes'
import { milesText, type LatLng } from '@/lib/geo'
import { comingUpRows } from '@/lib/homeRail'
import { WithMinyans, milesFrom, placeHref, placeName, placeStatus, usePinnedPlaces, type PinnedPlace } from '@/components/home/PinnedPlaces'
import { useNextMinyan } from '@/components/resources/nextMinyans'

const BOX = 'rounded-2xl border border-slate-200 px-4 pb-4 pt-3'
const HEADING = 'text-[1.25rem] font-extrabold text-ink'
const MORE = 'mt-4 inline-block text-[0.9375rem] text-primary hover:underline'

export default function HomeRail({
  rightNow,
  actions,
  menu,
  yourPlaces = true,
  zmanim,
  categories,
  communitySlug,
  timezone,
  now,
  from,
}: {
  /** Right now, the rail's first box (the user, Dec 16). */
  rightNow: ReactNode
  actions: ReactNode
  /** A page's own menu ("On this page"), over Right now: on a page that
   *  isn't the home (PageRail). */
  menu?: ReactNode
  /** False where the rail is the page's own (its menu): no Your places. */
  yourPlaces?: boolean
  zmanim: ZmanimData | null
  categories: CategoryConfig[]
  communitySlug: string
  timezone: string
  now: number | null
  from: LatLng
}) {
  const zmanimHref = categories.some((c) => c.kind === 'zmanim') ? routes.slug(communitySlug, 'zmanim') : null
  return (
    <aside aria-label="Coming up and your places" data-testid="home-rail" className="space-y-4">
      {/* At the rail's right edge, where Right now's box ends (the user,
          Dec 24: they "don't extend to end of right now"). */}
      <div className="flex items-center justify-end gap-2 [&_button]:!border [&_button]:!border-slate-200 [&_button]:!bg-surface [&_button]:!px-4 [&_button]:!py-2 [&_button]:!shadow-none [&_button:hover]:!bg-slate-100">{actions}</div>
      {menu && <section className={BOX} data-testid="rail-menu">{menu}</section>}
      {rightNow && <section className={`${BOX} [&_h2]:!text-[1.25rem] [&_h2]:!font-extrabold`} data-testid="rail-right-now">{rightNow}</section>}
      <ComingUp zmanim={zmanim} timezone={timezone} now={now} href={zmanimHref} />
      {yourPlaces && <YourPlaces communitySlug={communitySlug} now={now} from={from} />}
    </aside>
  )
}

function ComingUp({ zmanim, timezone, now, href }: { zmanim: ZmanimData | null; timezone: string; now: number | null; href: string | null }) {
  if (!zmanim || now === null) return null
  const rows = comingUpRows(zmanim, now, timezone)
  if (rows.length === 0) return null
  return (
    <section className={BOX} data-testid="rail-coming-up">
      <h2 className={HEADING}>Coming up</h2>
      <ul className="mt-2 space-y-4">
        {rows.map((r) => (
          <li key={r.key}>
            <p className="text-[0.8125rem] text-muted">{r.over}</p>
            <p className="text-[0.9375rem] font-bold text-ink">{r.title}</p>
            {r.under && <p className="text-[0.875rem] text-muted">{r.under}</p>}
          </li>
        ))}
      </ul>
      {href && (
        <Link href={href} className={MORE}>
          All zmanim
        </Link>
      )}
    </section>
  )
}

function YourPlaces({ communitySlug, now, from }: { communitySlug: string; now: number | null; from: LatLng }) {
  const places = usePinnedPlaces()
  if (!places || places.length === 0) return null
  const shown = places.slice(0, 3)
  return (
    <section className={BOX} data-testid="rail-your-places">
      <h2 className={HEADING}>Your places</h2>
      <WithMinyans places={shown}>
        <ul className="mt-2 space-y-3">
          {shown.map((p) => (
            <SavedRow key={p.id} place={p} communitySlug={communitySlug} now={now} from={from} />
          ))}
        </ul>
      </WithMinyans>
      <Link href={routes.you(communitySlug)} className={MORE}>
        {places.length > shown.length ? `All ${places.length} saved` : 'All saved'}
      </Link>
    </section>
  )
}

function SavedRow({ place, communitySlug, now, from }: { place: PinnedPlace; communitySlug: string; now: number | null; from: LatLng }) {
  const shul = useNextMinyan(place.id)
  const status = placeStatus(place, now, shul)
  const miles = place.category.hasAddress === false ? null : milesFrom(from, place.item)
  const parts = [...status, ...(miles != null ? [{ text: milesText(miles), className: '' }] : [])]
  return (
    <li>
      <Link href={placeHref(communitySlug, place)} prefetch={false} className="block rounded-lg hover:underline">
        <span className="block truncate text-[0.9375rem] font-bold text-ink">{placeName(place)}</span>
        {parts.length > 0 && (
          <span className="block truncate text-[0.875rem] text-muted">
            {parts.map((f, i) => (
              <span key={i}>
                {i > 0 && ' · '}
                <span className={f.className}>{f.text}</span>
              </span>
            ))}
          </span>
        )}
      </Link>
    </li>
  )
}

