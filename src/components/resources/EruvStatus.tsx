'use client'

import { eruvView, isEruv, type Eruv } from '@/lib/eruv'
import { TONE_DOT, TONE_WORDS } from '@/lib/eruvTone'
import { useEruvStatuses } from '@/lib/useEruvStatuses'
import { useCommunitySlug } from '@/lib/communityContext'
import { useNow } from '@/lib/useNow'
import { Card } from './listingParts'

/** "● Up for this Shabbos", and under it when the guide checked. */
export function EruvStatusLine({ eruv, now, timezone, candles }: { eruv: Eruv; now: Date; timezone: string; candles: number | null }) {
  const view = eruvView(eruv, now, timezone, candles)
  return (
    <div data-testid="eruv-status" data-tone={view.tone}>
      <p className="mt-1 flex items-baseline gap-2">
        <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${TONE_DOT[view.tone]}`} />
        <span className={`text-[0.9375rem] font-extrabold ${TONE_WORDS[view.tone]}`}>{view.label}</span>
      </p>
      {view.checked && <p className="mt-0.5 text-[0.8125rem] leading-snug text-muted">{view.checked}</p>}
    </div>
  )
}

/** A listing's Status field, as its first box (board S1, Nov 30): whether
 *  the eruv is up and where that was read, as /api/eruv says it now. Drawn by
 *  the shared listing for any page with a Status field, so an eruv opens on
 *  the same screen as every other place. Nothing until it's known: a status
 *  that might be old is the one thing this box mustn't show. */
export function EruvStatusBox({ itemId }: { itemId: string }) {
  const community = useCommunitySlug()
  const live = useEruvStatuses(community)
  const clock = useNow()
  const eruv = live?.available ? live.eruvim.find((e) => isEruv(e, itemId)) : undefined
  if (!live || clock === null) return null
  if (!live.available || !eruv) {
    return (
      <Card testId="listing-eruv-status">
        <p className="py-2 text-sm text-muted">{live.available ? 'Not checked yet.' : 'Couldn’t check the status just now.'}</p>
      </Card>
    )
  }
  return (
    <Card testId="listing-eruv-status">
      <div className="py-2">
        <EruvStatusLine eruv={eruv} now={new Date(clock)} timezone={live.timezone} candles={live.candles} />
      </div>
    </Card>
  )
}
