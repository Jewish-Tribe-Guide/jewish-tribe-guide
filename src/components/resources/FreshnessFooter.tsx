'use client'

import { useState } from 'react'
import { useNow } from '@/lib/useNow'
import { useCommunityTimezone } from '@/lib/communityContext'
import { isStale } from '@/lib/listingView'
import { useFetchOrPreview } from '@/lib/previewSend'
import { EditButton, shortDate } from './listingParts'
import { PencilIcon } from '@/components/icons'
import { GOOGLE, THEIR_WEBSITE } from '@/lib/sourceNames'
import { confirmedAtHere, recordConfirmed } from '@/lib/confirmedHere'
import type { ConfirmedBy, ConfirmedFrom } from '@/types'


type Props = {
  resourceId: string
  confirmedAt?: string
  /** Said first: "Phone and website from Google, Sep 30". */
  lead?: string
  /** What's confirmed, where it isn't the whole listing: "Times". */
  subject?: string
  /** False for what hardly changes: just when it was last checked, with no
   *  "Still right?" and no button ("Kosher details last checked Aug 20"). */
  ask?: boolean
  /** One section's own date, not the listing's: a mikvah's women's hours
   *  ("womenTevillah", Oct 6). */
  section?: string
  /** Edit, at the line's end, for a box's own editor (Oct 10): "Confirmed
   *  Oct 4 · Edit", and once the date is old, "Still right?" with Yes and
   *  Edit, one question with two answers. The box's title isn't said again:
   *  the line is under it. */
  onEdit?: () => void
  /** The listing's `confirmedFrom`: which outside source dated it, said in
   *  place of "Confirmed" while the date shown is the one it gave
   *  (datedBy): "Confirmed by Keystone-K, Oct 12". */
  source?: ConfirmedFrom
  /** Who gave the date shown, when a person did (confirmedByFor): "Confirmed
   *  by community, Oct 17" while the date shown is theirs. An admin's bulk
   *  stamp has none: plain "Confirmed". */
  by?: ConfirmedBy
}

// Shown at the end of every opened listing, and in a shul's times card: when
// someone last confirmed the listing, and a one-tap way to confirm it again.
/** The listing's dated line (agreed Sep 30): a quiet date while the last
 *  confirmation is recent, "Still right?" once it's ASK_AFTER_DAYS old, and
 *  a plain "not confirmed by anyone yet" with a way to confirm when nobody
 *  has. `lead` goes first: which of its details Google keeps, and when.
 *  `subject` names what's confirmed where that isn't the whole listing ("Times"
 *  in a shul's times card).
 *
 *  It used to carry a quiet "Suggest a correction" link opposite it too. It
 *  sat at the same weight as the date and read as part of it; every
 *  surface has the "Suggest an edit" bar instead (ListingEditBar). What
 *  stays is the confirmation itself: a one-tap contribution of its own, not
 *  a second door to the edit form. */
/** Who gave a listing's date, said in place of plain "Confirmed" while the
 *  date shown is the one they gave (the user, Oct 18): an authority by name
 *  ("Confirmed by Keystone-K", "Confirmed by Refuah"), Google ("Checked with
 *  Google": it isn't the source of truth for anything, so it doesn't
 *  confirm), or a person ("Confirmed by community": a visitor's Yes, an
 *  approved edit, an admin). Null when nobody is known: an older date, or
 *  an admin's bulk stamp. */
export function datedBy(confirmedAt: string | undefined, source?: ConfirmedFrom, by?: ConfirmedBy): string | null {
  if (!confirmedAt) return null
  // A place's own website, read by the watch, is checked, not confirmed:
  // only a person confirms (the user, Dec 16).
  if (source && source.at === confirmedAt) return source.from === GOOGLE ? 'Checked with Google' : source.from === THEIR_WEBSITE ? 'Checked on their website' : `Confirmed by ${source.from}`
  if (by && by.at === confirmedAt) return 'Confirmed by community'
  return null
}

export default function FreshnessFooter(props: Props) {
  return <FreshnessStatus {...props} />
}

function FreshnessStatus({ resourceId, confirmedAt: initialConfirmedAt, lead, subject, ask = true, section, onEdit, source, by }: Props) {
  const now = useNow()
  const timezone = useCommunityTimezone()
  const fetchOrPreview = useFetchOrPreview()
  // A Yes given here earlier this visit, if the page's copy predates it.
  const [confirmedAt, setConfirmedAt] = useState(() => confirmedAtHere(resourceId, section, initialConfirmedAt))
  // What confirmedAt was right before the most recent confirm — lets a
  // misclick be undone back to the prior state instead of just cleared.
  const [previousConfirmedAt, setPreviousConfirmedAt] = useState<string | undefined>(undefined)
  const [justConfirmedNow, setJustConfirmedNow] = useState(false)
  // What the server handed back for this browser's own confirmation, sent
  // back on undo: `undo` is the server's signed note of the date before
  // (only the server says what an undo restores, src/lib/confirmUndo.ts),
  // and the activity id takes it back out of the log.
  // `undoable` is false when the tap landed inside the server's cooldown
  // (someone confirmed minutes ago): nothing changed, so there's nothing to
  // undo, and offering Undo would restore a stamp this browser never set.
  const [mine, setMine] = useState<{ undo: string | null; activityId: number | null; undoable: boolean } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)

  async function confirm() {
    setLoading(true)
    setError(false)
    try {
      const res = await fetchOrPreview(
        `/api/resource/${resourceId}/confirm`,
        section ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ section }) } : { method: 'POST' },
        { confirmedAt: new Date().toISOString(), changed: true, activityId: null },
      )
      const json = (await res.json()) as { ok: boolean; confirmedAt?: string; changed?: boolean; activityId?: number | null; undo?: string | null }
      if (json.ok && json.confirmedAt) {
        setPreviousConfirmedAt(confirmedAt)
        setConfirmedAt(json.confirmedAt)
        recordConfirmed(resourceId, section, json.confirmedAt)
        setMine({ undo: json.undo ?? null, activityId: json.activityId ?? null, undoable: json.changed !== false })
        setJustConfirmedNow(true)
      } else {
        setError(true)
      }
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }

  async function undo() {
    setLoading(true)
    setError(false)
    try {
      const res = await fetchOrPreview(
        `/api/resource/${resourceId}/confirm`,
        {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ undo: mine?.undo, activityId: mine?.activityId, ...(section ? { section } : {}) }),
        },
        { confirmedAt: previousConfirmedAt ?? null },
      )
      const json = (await res.json()) as { ok: boolean; confirmedAt?: string | null }
      if (json.ok) {
        setConfirmedAt(json.confirmedAt ?? undefined)
        recordConfirmed(resourceId, section, json.confirmedAt ?? undefined)
        setMine(null)
        setJustConfirmedNow(false)
      } else {
        setError(true)
      }
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }

  const failed = error && <span className="ml-1 text-red-600">Didn’t save. Try again.</span>
  // Who gave the date shown (datedBy): "Confirmed by Keystone-K", "Checked
  // with Google", "Confirmed by community"; null for plain "Confirmed".
  const giver = datedBy(confirmedAt, source, by)
  const lower = giver ? giver[0].toLowerCase() + giver.slice(1) : null
  const leadText = lead ? `${lead}. ` : ''
  const button = (label: string) => (
    <button onClick={confirm} disabled={loading} className="cursor-pointer font-bold text-ink hover:underline disabled:opacity-50">
      {loading ? 'Saving…' : label}
    </button>
  )

  if (onEdit && !justConfirmedNow) {
    const asking = !confirmedAt || isStale(confirmedAt, now)
    const pill = 'flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 text-[0.90625rem] font-bold transition-colors hover:bg-slate-50 disabled:opacity-50'
    const edit = asking ? (
      <button type="button" onClick={onEdit} className={`${pill} text-ink`}>
        <PencilIcon className="h-3.5 w-3.5" />
        Edit
      </button>
    ) : (
      <EditButton onClick={onEdit} />
    )
    return (
      <div className="flex items-center gap-2" data-testid="freshness">
        <p className={`min-w-0 flex-1 text-[0.84375rem] leading-snug ${asking ? 'text-caution' : 'text-slate-600'}`}>
          {leadText}
          {confirmedAt ? `${giver ? `${giver},` : 'Confirmed'} ${shortDate(confirmedAt, timezone, now)}` : 'Not confirmed yet'}
          {asking && (confirmedAt ? ' · Still right?' : ' · Right?')}
          {failed}
        </p>
        {asking && (
          <button type="button" onClick={confirm} disabled={loading} className={`${pill} text-slate-900`}>
            {loading ? 'Saving…' : 'Yes'}
          </button>
        )}
        {edit}
      </div>
    )
  }

  if (!ask) {
    const what = subject ?? 'Listing'
    // No subject, under a box's own times (a shul's week, board 5e): "Confirmed
    // by Mekor Habracha, Nov 6", the box's name saying what.
    const said = subject ? `${what} ${lower ? `${lower},` : 'last checked'}` : giver ? `${giver},` : 'Confirmed'
    return (
      <p className="text-[0.84375rem] leading-snug text-slate-600" data-testid="freshness">
        {leadText}
        {confirmedAt ? `${said} ${shortDate(confirmedAt, timezone, now)}.` : subject ? `${what} not checked by anyone yet.` : 'Not confirmed by anyone yet.'}
      </p>
    )
  }

  if (justConfirmedNow) {
    return (
      <p className="text-[0.84375rem] leading-snug text-emerald-700" data-testid="freshness">
        <span className="font-semibold">✓ Confirmed. Thanks!</span>{' '}
        {mine?.undoable !== false && (
          <button onClick={undo} disabled={loading} className="cursor-pointer text-slate-500 hover:text-slate-700 hover:underline disabled:opacity-50">
            {loading ? 'Undoing…' : 'Undo'}
          </button>
        )}
        {failed}
      </p>
    )
  }

  if (confirmedAt) {
    const stale = isStale(confirmedAt, now)
    return (
      <p className="text-[0.84375rem] leading-snug text-slate-600" data-testid="freshness">
        {leadText}
        {subject ? `${subject} ${lower ? `${lower},` : 'confirmed'}` : giver ? `${giver},` : 'Confirmed'} {shortDate(confirmedAt, timezone, now)}.
        {stale && <> Still right? {button('Yes')}</>}
        {failed}
      </p>
    )
  }

  return (
    <p className="text-[0.84375rem] leading-snug text-slate-600" data-testid="freshness">
      {leadText}
      {subject ? `${subject} not confirmed by anyone yet.` : 'Not confirmed by anyone yet.'} Right? {button('Yes')}
      {failed}
    </p>
  )
}
