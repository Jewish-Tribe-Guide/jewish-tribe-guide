'use client'

import { useState } from 'react'
import { useNow } from '@/lib/useNow'
import { useCommunityTimezone } from '@/lib/communityContext'
import { isStale } from '@/lib/listingView'
import { useFetchOrPreview } from '@/lib/previewSend'
import { EditButton, shortDate } from './listingParts'
import { PencilIcon } from '@/components/icons'
import { confirmedAtHere, recordConfirmed } from '@/lib/confirmedHere'


type Props = {
  resourceId: string
  confirmedAt?: string
  /** What's checked, where it isn't the whole listing: "Times". */
  subject?: string
  /** False for what hardly changes: just when it was last checked, with no
   *  "Still right?" and no button ("Kosher details checked Aug 20"). */
  ask?: boolean
  /** One section's own date, not the listing's: a mikvah's women's hours
   *  ("womenTevillah", Oct 6). */
  section?: string
  /** Edit, at the line's end, for a box's own editor (Oct 10): "Checked
   *  Oct 4 · Edit", and once the date is old, "Still right?" with Yes and
   *  Edit, one question with two answers. The box's title isn't said again:
   *  the line is under it. */
  onEdit?: () => void
}

/** A box's dated line: "Checked" and a date, nothing about who checked
 *  (the user, Dec 16: Shtetly "just says checked and a date and I believe
 *  them"; "as a user I'd blame the website, not the source"). Who gave a
 *  date (boxDate's source and by) is the admin's, on the admin screens.
 *  A quiet date while it's recent, "Still right?" once it's
 *  ASK_AFTER_DAYS old, and "Not checked yet" with a way to say so when
 *  nobody has. `subject` names what's checked where that isn't the whole
 *  listing ("Times").
 *
 *  It used to carry a quiet "Suggest a correction" link opposite it too. It
 *  sat at the same weight as the date and read as part of it; every
 *  surface has the "Suggest an edit" bar instead (ListingEditBar). What
 *  stays is the check itself: a one-tap contribution of its own, not a
 *  second door to the edit form. */
export default function FreshnessFooter(props: Props) {
  return <FreshnessStatus {...props} />
}

function FreshnessStatus({ resourceId, confirmedAt: initialConfirmedAt, subject, ask = true, section, onEdit }: Props) {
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
  // "Checked Oct 4", or "Times checked Oct 4" for a part of the listing.
  // With the rows' tick and their cool blue-grey (the user, Dec 24: "should
  // we have a check mark like we do on the rows?"): one mark for "checked"
  // everywhere. What's asked after it ("Still right?") keeps the line's own
  // colour.
  const checked = (at: string) => (
    <span className="text-checked" data-testid="freshness-checked">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="mr-1 inline h-3.5 w-3.5 align-[-2px]">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
      {`${subject ? `${subject} checked` : 'Checked'} ${shortDate(at, timezone, now)}`}
    </span>
  )
  const notYet = subject ? `${subject} not checked yet` : 'Not checked yet'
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
          {confirmedAt ? checked(confirmedAt) : notYet}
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
    return (
      <p className="text-[0.84375rem] leading-snug text-slate-600" data-testid="freshness">
        {confirmedAt ? <>{checked(confirmedAt)}.</> : `${notYet}.`}
      </p>
    )
  }

  if (justConfirmedNow) {
    return (
      <p className="text-[0.84375rem] leading-snug text-emerald-700" data-testid="freshness">
        <span className="font-semibold">✓ Checked. Thanks!</span>{' '}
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
        {checked(confirmedAt)}.
        {stale && <> Still right? {button('Yes')}</>}
        {failed}
      </p>
    )
  }

  return (
    <p className="text-[0.84375rem] leading-snug text-slate-600" data-testid="freshness">
      {notYet}. Right? {button('Yes')}
      {failed}
    </p>
  )
}
