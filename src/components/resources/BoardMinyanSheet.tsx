'use client'

import { anchorKey } from '@/lib/useZmanAnchors'
import { dayKeysFor, useMinyanSchedule } from '@/lib/useMinyanSchedule'
import { nextSevenDays } from '@/lib/nextSevenDays'
import { dayChecked } from '@/lib/nextDaysChecked'
import { readSchedules, schedulesKey } from '@/lib/schedules'
import { milesText } from '@/lib/geo'
import { neighborhoodsFor, placeName, townsFrom } from '@/lib/places'
import { directionsUrl, destinationQuery } from '@/lib/googleMapsLinks'
import { useOptionalLocation } from '@/lib/locationContext'
import { useActiveCommunity } from '@/lib/communityContext'
import { routes } from '@/lib/routes'
import { listingSlug } from '@/lib/listingSlug'
import type { CategoryConfig } from '@/lib/categories'
import type { DirectoryResource } from '@/types'
import MinyanDaySheet, { type DaySheetDay, type DaySheetShul } from './MinyanDaySheet'
import { readMinyanSheetKey } from './MinyanimView'

// ─────────────────────────────────────────────────────────────────────────────
// A minyan tapped on "Minyanim by time" (board "Tapping a minyan on the
// board", Dec 16): its day at its shul, the tapped one shaded, with the
// shul's name opening its page, how far, Directions and when it was checked.
// Over the board on a phone; on a computer in a small box beside the row,
// over the map (take two, Dec 16: it replaced a panel in the map's place,
// which made the eye and the mouse cross the screen to read it and close
// it). Replaces Oct 16's "opens its place on that minyan" and the
// tapped-minyan box.
// ─────────────────────────────────────────────────────────────────────────────

type Open = { item: DirectoryResource; day: DaySheetDay; shul: DaySheetShul; checked?: string; tapped: string }

function useOpenMinyan(openKey: string | null, items: readonly DirectoryResource[], category: CategoryConfig): Open | null {
  const schedule = useMinyanSchedule(null, items)
  const location = useOptionalLocation()
  const { community } = useActiveCommunity()
  const at = readMinyanSheetKey(openKey)
  const item = at ? items.find((i) => i.id === at.shulId) : undefined
  const shul = item && schedule?.shuls.find((s) => s.id === item.id)
  const key = category.detailFields.find((f) => f.type === 'minyanim')?.key
  if (!at || !item || !shul || !schedule || !key) return null
  const next = nextSevenDays({
    minyanim: shul.minyanim,
    posting: schedule.posting[item.id],
    schedules: readSchedules(item[schedulesKey(key)]),
    dates: schedule.week,
    keysFor: dayKeysFor,
    season: schedule.season,
    anchors: schedule.anchors[anchorKey(item.geo)],
  })
  const day = next.days.find((d) => d.date === at.date)
  if (!day) return null
  const far = item.milesFromAddress != null ? `${Math.max(1, Math.round(item.milesFromAddress * 25))} min walk` : item.milesFromCenter != null ? milesText(item.milesFromCenter) : null
  const where = [far, category.hasAddress === false ? null : placeName(item, neighborhoodsFor(community.slug), townsFrom(items))].filter(Boolean).join(' · ') || null
  const directions = item.address
    ? directionsUrl(destinationQuery(item.name, item.address, { alwaysIncludeName: !!item.verifiedPlaceId }), {
        origin: location?.directionsOrigin ?? null,
        placeId: (item.placeId ?? item.verifiedPlaceId) as string | undefined,
      })
    : null
  return {
    item,
    day,
    shul: { name: item.name, href: routes.listing(community.slug, category.id, listingSlug(item)), where, directions, phone: item.phone },
    checked: dayChecked(item, day.rows),
    tapped: at.minyanId,
  }
}

export default function BoardMinyanSheet({
  openKey,
  items,
  category,
  onClose,
}: {
  openKey: string | null
  items: readonly DirectoryResource[]
  category: CategoryConfig
  onClose: () => void
}) {
  const open = useOpenMinyan(openKey, items, category)
  return (
    <MinyanDaySheet
      day={open?.day ?? null}
      resourceId={open?.item.id ?? ''}
      shul={open?.shul}
      tapped={open?.tapped}
      checked={open?.checked}
      onClose={onClose}
      // The shaded row is the open one (MinyanimView).
      anchor={() => document.querySelector<HTMLElement>('[data-testid="minyanim-box"] li[data-on] [data-testid="minyan-open"]')}
    />
  )
}
