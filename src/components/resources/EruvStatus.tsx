'use client'

import { eruvRowLine, eruvView, isEruv, type Eruv } from '@/lib/eruv'
import { TONE_DOT, TONE_WORDS } from '@/lib/eruvTone'
import { useEruvStatuses } from '@/lib/useEruvStatuses'
import { readEruvStatus } from '@/lib/eruvFieldTypes'
import { useCommunitySlug } from '@/lib/communityContext'
import { useNow } from '@/lib/useNow'
import { Card } from './listingParts'

/** "● Up for this Shabbos", and under it when the guide checked, unless
 *  `noChecked`: the Status box says that at its foot instead. */
export function EruvStatusLine({ eruv, now, timezone, candles, noChecked = false }: { eruv: Eruv; now: Date; timezone: string; candles: number | null; noChecked?: boolean }) {
  const view = eruvView(eruv, now, timezone, candles)
  return (
    <div data-testid="eruv-status" data-tone={view.tone}>
      <p className="mt-1 flex items-baseline gap-2">
        <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${TONE_DOT[view.tone]}`} />
        <span className={`text-[0.9375rem] font-extrabold ${TONE_WORDS[view.tone]}`}>{view.label}</span>
      </p>
      {!noChecked && view.checked && <p className="mt-0.5 text-[0.8125rem] leading-snug text-muted">{view.checked}</p>}
    </div>
  )
}

/** A row's answer on a page with a Status field (board P3, Nov 30):
 *  "● Up · Checked 8:21 PM", one line (the user, Dec 12: the check time
 *  beside the status, not a line of its own), never where (that's the
 *  listing's). Nothing until the status and the clock are known. */
export function StatusRowLines({ itemId }: { itemId: string }) {
  const community = useCommunitySlug()
  const live = useEruvStatuses(community)
  const clock = useNow()
  const eruv = live?.available ? live.eruvim.find((e) => isEruv(e, itemId)) : undefined
  if (!live?.available || !eruv || clock === null) return null
  const now = new Date(clock)
  const view = eruvView(eruv, now, live.timezone, live.candles)
  const line = eruvRowLine(eruv, now, live.timezone)
  return (
    <div data-testid="eruv-status" data-tone={view.tone}>
      <p className="flex min-w-0 items-baseline gap-2">
        <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${TONE_DOT[view.tone]}`} />
        <span className={`shrink-0 text-[0.90625rem] font-extrabold ${TONE_WORDS[view.tone]}`}>{view.label}</span>
        {line && (
          <span className="min-w-0 truncate text-[0.8125rem] text-muted" data-testid="row-checked">
            <span aria-hidden="true" className="text-slate-400">{' · '}</span>
            {line}
          </span>
        )}
      </p>
    </div>
  )
}

/** A listing's Status field, as its first box (board S1, Nov 30): whether
 *  the eruv is up and where that was read, as /api/eruv says it now. Drawn by
 *  the shared listing for any page with a Status field, so an eruv opens on
 *  the same screen as every other place. Nothing until it's known: a status
 *  that might be old is the one thing this box mustn't show. */
export function EruvStatusBox({ itemId, onEdit }: { itemId: string; onEdit?: () => void }) {
  const community = useCommunitySlug()
  const live = useEruvStatuses(community)
  const clock = useNow()
  const eruv = live?.available ? live.eruvim.find((e) => isEruv(e, itemId)) : undefined
  if (!live || clock === null) return null
  if (!live.available || !eruv) {
    return (
      <Card testId="listing-eruv-status" onEdit={onEdit}>
        <p className="py-2 text-sm text-muted">{live.available ? 'Not checked yet.' : 'Couldn’t check the status just now.'}</p>
      </Card>
    )
  }
  // Where and when it was read sits at the box's foot beside Edit, where
  // every box says its source (the user, Dec 1): "From centercityeruv.com,
  // 9:30 PM", without how often.
  const now = new Date(clock)
  const from = eruvView(eruv, now, live.timezone, live.candles).checked?.split(' · ')[0]
  return (
    <Card testId="listing-eruv-status" onEdit={onEdit} footer={from && <span data-testid="eruv-status-from">{from}</span>}>
      <div className="py-2">
        <EruvStatusLine eruv={eruv} now={now} timezone={live.timezone} candles={live.candles} noChecked />
      </div>
    </Card>
  )
}

/** A Status field put in a box (board F8, Nov 30): its line, inside the
 *  box, as the Status box says it. */
export function EruvStatusIn({ itemId }: { itemId: string }) {
  const community = useCommunitySlug()
  const live = useEruvStatuses(community)
  const clock = useNow()
  const eruv = live?.available ? live.eruvim.find((e) => isEruv(e, itemId)) : undefined
  if (!live || clock === null) return null
  if (!live.available || !eruv) return <p className="py-2 text-sm text-muted">{live.available ? 'Not checked yet.' : 'Couldn’t check the status just now.'}</p>
  return (
    <div className="py-2">
      <EruvStatusLine eruv={eruv} now={new Date(clock)} timezone={live.timezone} candles={live.candles} />
    </div>
  )
}

/** A visitor's Status in Edit listing (board G2, Nov 30): Up or Down, the
 *  eruv's own status picked to start with, and under it what the eruv says
 *  now and where. Picking the other is the change an admin approves; it
 *  then stands until the eruv posts something new. Where the status is read
 *  from is never a visitor's to change (visitorEruvStatus). */
export function EruvSayInput({ itemId, label, labelHidden = false, initial, value, onChange }: { itemId: string; label: string; labelHidden?: boolean; initial: unknown; value: unknown; onChange: (v: unknown) => void }) {
  const community = useCommunitySlug()
  const live = useEruvStatuses(community)
  const clock = useNow()
  const eruv = live?.available ? live.eruvim.find((e) => isEruv(e, itemId)) : undefined
  const view = eruv && live?.available && clock !== null ? eruvView(eruv, new Date(clock), live.timezone, live.candles) : null
  const now = view?.tone === 'green' ? 'up' : view?.tone === 'red' ? 'down' : null
  const sent = readEruvStatus(value)?.said
  const before = readEruvStatus(initial)?.said
  const changed = !!sent && (sent.status !== before?.status || sent.at !== before?.at)
  const picked = changed ? sent.status : now
  const pick = (status: 'up' | 'down') => onChange(status === now ? (initial ?? null) : { ...(readEruvStatus(initial) ?? {}), said: { status, at: new Date().toISOString() } })
  return (
    <div>
      {!labelHidden && <p className="mb-2 text-[0.8125rem] font-bold text-slate-700">{label}</p>}
      <div role="group" aria-label={label} className="grid grid-cols-2 gap-1 rounded-[12px] bg-slate-200/70 p-1">
        {(['up', 'down'] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={picked === s}
            onClick={() => pick(s)}
            className={`h-10 rounded-[9px] text-[0.9375rem] font-bold ${picked === s ? `bg-white shadow-sm ${s === 'down' ? 'text-red-700' : 'text-emerald-700'}` : 'text-slate-600'}`}
          >
            {s === 'up' ? 'Up' : 'Down'}
          </button>
        ))}
      </div>
      {view && <p className="mt-2 text-[0.8125rem] leading-snug text-muted">Now {view.label}{view.checked ? `, ${view.checked.split(' · ')[0].replace(/^From/, 'from')}` : ''}</p>}
    </div>
  )
}
