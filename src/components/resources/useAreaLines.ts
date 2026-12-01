'use client'

import type { DirectoryResource } from '@/types'
import { useCommunitySlug } from '@/lib/communityContext'
import { useNow } from '@/lib/useNow'
import { useEruvMaps, useEruvStatuses } from '@/lib/useEruvStatuses'
import { eruvView, isEruv, type EruvTone } from '@/lib/eruv'
import type { EruvLineFile } from '@/lib/eruvLine'

export type AreaLine = { id: string; name: string; tone: EruvTone; map: EruvLineFile }

/** The lines of the listings that have one (a Map field's), each in its
 *  status's colour: none until the status service and the clock are
 *  known, and none for a listing without a line (board F8, Nov 30). */
export function useAreaLines(items: readonly DirectoryResource[], on = true): AreaLine[] {
  const community = useCommunitySlug()
  const live = useEruvStatuses(community, on)
  const maps = useEruvMaps(community, on && !!live?.available, live?.available ? live.mapsVersion : null)
  const clock = useNow()
  if (!on || !live?.available || !maps || clock === null) return []
  const now = new Date(clock)
  return items.flatMap((item) => {
    const eruv = live.eruvim.find((e) => isEruv(e, item.id))
    const map = eruv ? maps.get(eruv.id) : undefined
    return eruv && map ? [{ id: item.id, name: item.name, tone: eruvView(eruv, now, live.timezone, live.candles).tone, map }] : []
  })
}
