'use client'

import { useRef, useState } from 'react'
import type { DirectoryResource } from '@/types'
import { RELATIVE_ELIGIBLE, TEFILLAH_LABELS, TEFILLAH_ORDER, parseTimeToMinutes, type Tefillah } from '@/lib/davening'
import { DAY_KEYS, dayLabel, type DayKey } from '@/lib/hours'
import { milesText } from '@/lib/geo'
import { dateText, type DateFacts } from '@/lib/schedules'
import type { UpdateRow } from '@/lib/scheduleUpdate'
import { useIsMobile } from '@/lib/useIsMobile'
import { useFetchOrPreview } from '@/lib/previewSend'
import { RelativeTimeFields, TimeModeToggle, useTimeModes, ZMAN_ANCHOR_ORDER } from '@/components/intake/ZmanTimeFields'
import TurnstileWidget from '@/components/TurnstileWidget'
import ActionDialog from './ActionDialog'
import MobileSheet from './MobileSheet'
import { useTurnstileActive } from './useListingSubmit'
import { CHOSEN } from '@/lib/chosen'

// "+ Add a minyan" on the Minyanim tab (the user's note 2, agreed Oct 2):
// adding a minyan where the minyanim are, rather than going to the shul.
// Which shul (nearest first; skipped when the search named one), then the
// tefillah, its time (a clock time or from a zman, as the shul's own editor
// sets it) and the days, starting on the day being looked at, with "Only
// Hoshana Rabbah" one tap away for a one-off. Sent for an admin's check
// like any update to a shul's times (/api/resource/:id/times).
//
// Tidied Oct 6: Back is the header's chevron (it was "· Change" by the
// shul's denomination); the time sits beside its tefillah; the days need no
// explaining, and "Only Hoshana Rabbah" is offered only on a day with a
// name. "Have their whole schedule?" is gone (the user, Oct 10): this
// screen is for one minyan, and a whole schedule has its ways in already,
// the shul's Suggest an edit and its "Add this week's schedule".

const inputClass = 'rounded-md border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-500 focus:outline-none'

const dayName = (d: DayKey) => (d === 'sat' ? 'Shabbos' : dayLabel(d).slice(0, 3))

/** How far a shul is: from the visitor, or from the community's centre. */
function far(item: DirectoryResource): string | null {
  const miles = item.milesFromAddress ?? item.milesFromCenter
  return miles != null ? milesText(miles) : null
}

export default function AddMinyanSheet({
  isOpen,
  onClose,
  shuls,
  day,
  shulId: presetShul,
  tefillah: presetTefillah,
  shulText,
}: {
  isOpen: boolean
  onClose: () => void
  /** Every shul on the page. */
  shuls: readonly DirectoryResource[]
  /** The day being looked at. */
  day: DateFacts
  /** The one shul the search named, when it named one. */
  shulId?: string
  /** The tefillah searched for, when one was. */
  tefillah?: Tefillah
  /** A shul's denomination, under its name. */
  shulText: (item: DirectoryResource) => string
}) {
  const isMobile = useIsMobile()
  const [shulId, setShulId] = useState<string | null>(presetShul ?? null)
  const shul = shulId ? shuls.find((s) => s.id === shulId) : undefined
  const [sent, setSent] = useState(false)
  const title = shul ? `Add a minyan at ${shul.name}` : 'Add a minyan'
  // Back: from the minyan to "Which shul?" when it was picked here (none
  // when the search named it, or once sent).
  const onBack = shul && !presetShul && !sent ? () => setShulId(null) : undefined
  const body = (
    <AddMinyanBody
      key={shulId ?? 'pick'}
      shuls={shuls}
      shul={shul}
      day={day}
      presetTefillah={presetTefillah}
      shulText={shulText}
      onPick={setShulId}
      sent={sent}
      onSent={() => setSent(true)}
      onClose={onClose}
    />
  )
  return isMobile ? (
    <MobileSheet isOpen={isOpen} onClose={onClose} title={title} onBack={onBack} draggable>
      {body}
    </MobileSheet>
  ) : (
    <ActionDialog isOpen={isOpen} onClose={onClose} title={title} onBack={onBack}>
      {body}
    </ActionDialog>
  )
}

function AddMinyanBody({
  shuls,
  shul,
  day,
  presetTefillah,
  shulText,
  onPick,
  sent,
  onSent,
  onClose,
}: {
  shuls: readonly DirectoryResource[]
  shul: DirectoryResource | undefined
  day: DateFacts
  presetTefillah?: Tefillah
  shulText: (item: DirectoryResource) => string
  onPick: (id: string) => void
  sent: boolean
  onSent: () => void
  onClose: () => void
}) {
  if (!shul) return <PickShul shuls={shuls} dayLine={`${dateText(day.date, { weekday: true })}${day.name ? ` · ${day.name}` : ''}`} shulText={shulText} onPick={onPick} />
  return <MinyanTime shul={shul} day={day} presetTefillah={presetTefillah} sent={sent} onSent={onSent} onClose={onClose} />
}

/** Which shul: nearest first, searchable, the closest few then all. */
function PickShul({ shuls, dayLine, shulText, onPick }: { shuls: readonly DirectoryResource[]; dayLine: string; shulText: (item: DirectoryResource) => string; onPick: (id: string) => void }) {
  const [q, setQ] = useState('')
  const [all, setAll] = useState(false)
  const miles = (s: DirectoryResource) => s.milesFromAddress ?? s.milesFromCenter ?? Infinity
  const sorted = [...shuls].sort((a, b) => miles(a) - miles(b) || a.name.localeCompare(b.name))
  const typed = q.trim().toLowerCase()
  const found = typed ? sorted.filter((s) => s.name.toLowerCase().includes(typed)) : sorted
  const shown = typed || all ? found : found.slice(0, 5)
  return (
    <div className="space-y-2" data-testid="add-minyan-shul">
      <p className="text-[0.875rem] text-muted">{dayLine}</p>
      <p className="pt-1 text-[0.875rem] font-bold text-slate-900">Which shul?</p>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the shuls" aria-label="Search the shuls" className={`${inputClass} h-11 w-full text-[0.9375rem]`} />
      <ul className="divide-y divide-slate-100">
        {shown.map((s) => (
          <li key={s.id}>
            <button type="button" onClick={() => onPick(s.id)} className="flex w-full cursor-pointer items-center justify-between gap-3 py-2.5 text-left hover:bg-slate-50">
              <span className="min-w-0">
                <span className="block truncate text-[0.9375rem] font-bold text-slate-900">{s.name}</span>
                {shulText(s) && <span className="block truncate text-[0.8125rem] text-muted">{shulText(s)}</span>}
              </span>
              {far(s) && <span className="shrink-0 text-[0.84375rem] text-muted">{far(s)}</span>}
            </button>
          </li>
        ))}
      </ul>
      {!typed && !all && found.length > shown.length && (
        <button type="button" onClick={() => setAll(true)} className="cursor-pointer text-[0.875rem] font-bold text-primary hover:underline">
          Nearest first, all {found.length} ›
        </button>
      )}
      {typed && found.length === 0 && <p className="text-[0.84375rem] text-muted">No shul called that in the guide.</p>}
    </div>
  )
}

/** The tefillah and its time, then its days, for one shul. */
function MinyanTime({
  shul,
  day,
  presetTefillah,
  sent,
  onSent,
  onClose,
}: {
  shul: DirectoryResource
  day: DateFacts
  presetTefillah?: Tefillah
  sent: boolean
  onSent: () => void
  onClose: () => void
}) {
  const fetchOrPreview = useFetchOrPreview()
  const turnstileActive = useTurnstileActive()
  const [row, setRow] = useState<UpdateRow>({ id: 'new', day: day.weekday, tefillah: presetTefillah ?? 'shacharis', time: '', status: 'new' })
  const [days, setDays] = useState<DayKey[]>([day.weekday])
  const [oneOff, setOneOff] = useState(false)
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const modes = useTimeModes()
  const pending = useRef<(token: string) => void>(() => {})
  const set = (p: Partial<UpdateRow>) => setRow((r) => ({ ...r, ...p }))
  const relative = !!row.anchor
  const readable = relative || Number.isFinite(parseTimeToMinutes(row.time))
  const view = modes.view(row)
  // Only a day with a name gets a one-off of its own ("Only Hoshana
  // Rabbah"): that's when one is likely. Any other, the note says it.
  const oneOffName = day.name

  if (sent) {
    return (
      <div className="space-y-3">
        <p role="status" className="text-[0.9375rem] font-semibold text-emerald-700">
          Thanks! An admin checks it before everyone sees it.
        </p>
        <button type="button" onClick={onClose} className="h-11 w-full cursor-pointer rounded-xl bg-primary text-[0.9375rem] font-bold text-white hover:bg-primary-dark">
          Done
        </button>
      </div>
    )
  }

  const send = async (token: string) => {
    try {
      const base = { tefillah: row.tefillah, time: row.time, ...(row.anchor ? { anchor: row.anchor, offsetMinutes: row.offsetMinutes ?? 0 } : {}), ...(notes.trim() ? { notes: notes.trim() } : {}), status: 'new' as const }
      const rows = oneOff && oneOffName
        ? [{ ...base, id: crypto.randomUUID(), day: day.date, occasion: oneOffName }]
        : days.map((d) => ({ ...base, id: crypto.randomUUID(), day: d }))
      const res = await fetchOrPreview(`/api/resource/${shul.id}/times`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ update: { kind: 'schedule', complete: false, season: null, title: null, startsOn: null, from: null, to: null, rows }, turnstileToken: token, company: '' }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) throw new Error(json.error ?? 'failed')
      onSent()
    } catch (e) {
      setError(e instanceof Error && e.message !== 'failed' ? e.message : 'That didn’t send. Please try again.')
    } finally {
      setBusy(false)
    }
  }
  const start = () => {
    setBusy(true)
    setError(null)
    setAttempt((n) => n + 1)
    pending.current = (token) => void send(token)
    if (!turnstileActive) void send('')
  }
  const chip = (on: boolean) =>
    `cursor-pointer rounded-full border-[1.5px] px-3 py-1.5 text-[0.8125rem] font-semibold ${on ? `border-ink ${CHOSEN}` : 'border-slate-300 bg-white text-slate-600'}`

  return (
    <div className="space-y-4" data-testid="add-minyan-time">
      {/* The tefillah and its time, one row: "Shacharis 7:00 AM". */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-2">
          <select
            value={row.tefillah}
            onChange={(e) => {
              const tefillah = e.target.value as Tefillah
              set(relative && !RELATIVE_ELIGIBLE.includes(tefillah) ? { ...modes.switchToClock(row), tefillah } : { tefillah })
            }}
            aria-label="Tefillah"
            className={`${inputClass} h-11 min-w-0 flex-1 text-[0.9375rem] font-semibold`}
          >
            {TEFILLAH_ORDER.map((t) => (
              <option key={t} value={t}>
                {TEFILLAH_LABELS[t]}
              </option>
            ))}
          </select>
          {!relative && (
            <input type="text" value={row.time} onChange={(e) => set(modes.setClockTime(row, e.target.value))} placeholder="7:00am" aria-label="Time" className={`${inputClass} h-11 w-28 shrink-0 text-[0.9375rem]`} />
          )}
        </div>
        {relative && (
          <div className="flex flex-wrap items-center gap-2">
            <RelativeTimeFields
              anchors={ZMAN_ANCHOR_ORDER}
              anchor={view.anchor}
              direction={view.direction}
              magnitudeText={view.magnitudeText}
              time={row.time}
              inputClass={inputClass}
              onChange={(a, d, m) => set(modes.setRelative(row, a, d, m))}
            />
          </div>
        )}
        {RELATIVE_ELIGIBLE.includes(row.tefillah) && <TimeModeToggle relative={relative} label="From a zman" onClock={() => set(modes.switchToClock(row))} onRelative={() => set(modes.switchToRelative(row))} />}
        {!readable && row.time.trim() && <p className="text-[0.78125rem] text-caution">The guide can’t read “{row.time}” as a time. Type it like 6:30pm, or choose From a zman.</p>}
      </div>

      <div>
        <p className="text-[0.875rem] font-bold text-slate-900">Which days?</p>
        {oneOff && oneOffName ? (
          <p className="mt-1.5 text-[0.875rem] text-slate-700">
            Only {oneOffName}, {dateText(day.date, { weekday: true })}.{' '}
            <button type="button" onClick={() => setOneOff(false)} className="cursor-pointer font-bold text-primary hover:underline">
              Every week instead
            </button>
          </p>
        ) : (
          <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Days">
            {DAY_KEYS.map((d) => (
              <button key={d} type="button" aria-pressed={days.includes(d)} onClick={() => setDays((ds) => (ds.includes(d) ? ds.filter((x) => x !== d) : [...ds, d]))} className={chip(days.includes(d))}>
                {dayName(d)}
              </button>
            ))}
            {oneOffName && (
              <button type="button" onClick={() => setOneOff(true)} className={chip(false)}>
                Only {oneOffName}
              </button>
            )}
          </div>
        )}
      </div>
      <input type="text" value={notes} maxLength={120} onChange={(e) => setNotes(e.target.value)} placeholder="Note (optional)" aria-label="Note" className={`${inputClass} h-11 w-full text-[0.9375rem]`} />
      <div className="space-y-2">
        <button
          type="button"
          disabled={busy || !row.time.trim() || !readable || (!oneOff && days.length === 0)}
          onClick={start}
          className="h-12 w-full cursor-pointer rounded-xl bg-primary text-[1rem] font-bold text-white hover:bg-primary-dark disabled:cursor-default disabled:opacity-45"
        >
          {busy ? 'Sending…' : 'Send for a check'}
        </button>
        {error && (
          <p role="alert" className="text-[0.84375rem] text-red-700">
            {error}
          </p>
        )}
        <p className="text-center text-[0.78125rem] leading-snug text-muted">An admin checks it before anyone sees it.</p>
      </div>
      {busy && turnstileActive && <TurnstileWidget key={attempt} onVerify={(token) => pending.current(token)} />}
    </div>
  )
}
