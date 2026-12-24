'use client'

import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { isShabbosDay, RELATIVE_ELIGIBLE, SEASON_LABELS, TEFILLAH_LABELS, TEFILLAH_ORDER, USUAL_TEFILLOS, formatDays, parseTimeToMinutes, type Minyan, type Season, type Tefillah } from '@/lib/davening'
import { BOX_DAYS, boxChangeCount, differsFrom, pairWithListing, type MinyanBox } from '@/lib/minyanimBox'
import type { MinyanWriting } from '@/lib/minyanText'
import type { MinyanPart } from '@/lib/categories'
import { RelativeTimeFields, ZMAN_ANCHOR_ORDER, useTimeModes } from '@/components/intake/ZmanTimeFields'
import { ChevronRightIcon, PlusIcon } from '@/components/icons'
import { SUBMIT_PILL } from './submitPill'
import { SignUpFields, signUpLinkOk } from './SignUp'
import { MARK_ROW, MarkTag, OldValue, type ChangeMark } from './editorParts'
import { CHOSEN } from '@/lib/chosen'

// ── Edit under a shul's usual box: a list, then one minyan (Oct 10) ─────────
// Canvas page "Minyan edit". The box's minyanim as the box reads, one row
// each; a tap opens that one minyan on Add a minyan's screen: the tefillah,
// its time (a clock time or from a zman), its days and a note. Time of year,
// earliest/latest and whether it only runs when enough sign up (Oct 16) sit
// under More, for the few shuls that need them.
// Done brings you back to the list with the change marked, and the list's
// one button sends every change together ("Send 2 changes"): sent one at a
// time, approving the second would undo the first, since each carries the
// shul's whole list.
//
// It replaced the old editor here, every minyan open at once with about
// seven controls each, a tiny ✕ and tiny day chips ("a bit scary", the
// user, Oct 10).

const input = 'h-11 rounded-xl border border-slate-300 bg-white px-3 text-[0.9375rem] text-slate-900 focus:border-slate-500 focus:outline-none'

const DAY_LABELS: Record<Minyan['days'][number], string> = {
  sun: 'Sun',
  mon: 'Mon',
  tue: 'Tue',
  wed: 'Wed',
  thu: 'Thu',
  fri: 'Fri',
  sat: 'Shabbos',
  rosh_chodesh: 'Rosh Chodesh',
  yom_tov: 'Yom Tov',
  holiday: 'Holiday',
  fast_day: 'Fast day',
}
/** A row of a week the shul sent out ('this_week') reads as Shabbos's or
 *  the week's, by its days. minyanText.ts's isShabbosRow, copied: the
 *  editor doesn't import from there (see the top of that file). */
const kindOf = (m: Minyan, box: MinyanBox): 'weekday' | 'shabbos' =>
  box !== 'this_week' ? box : m.days.length > 0 && m.days.every((d) => isShabbosDay(d, m)) ? 'shabbos' : 'weekday'

/** In the Shabbos box, Friday is Friday night. */
const dayLabel = (d: Minyan['days'][number], box: MinyanBox) => (box === 'shabbos' && d === 'fri' ? 'Friday night' : DAY_LABELS[d])

const chip = (on: boolean) =>
  `h-10 cursor-pointer rounded-full border-[1.5px] px-4 text-[0.90625rem] font-bold ${on ? `border-ink ${CHOSEN}` : 'border-slate-300 bg-white text-slate-600'}`

export default function MinyanBoxEditor({
  original,
  initial,
  box,
  boxTitle,
  place,
  writing,
  dayChoices,
  heading,
  empty,
  nameShown,
  onChange,
  onStep,
  reopen,
  send,
  off = [],
}: {
  /** The box's minyanim as they are (minyanimForBox). */
  original: Minyan[]
  /** Where the list starts, when it isn't `original`: the whole-listing
   *  editor reopening a box already changed. Changes are still marked
   *  against `original`. */
  initial?: Minyan[]
  box: MinyanBox
  /** "Usual Shabbos times", under a minyan's own title. */
  boxTitle: string
  /** The shul's name, under the title. */
  place: string
  /** How the listing writes a minyan, from the listing (minyanText.ts says
   *  why it's handed over rather than imported). */
  writing: MinyanWriting
  /** The days a minyan can be put on, when not the box's own: a week the
   *  shul sent out, its own days. */
  dayChoices?: Minyan['days']
  /** Over the list in place of the shul's name: one of several weeks
   *  edited together ("Oct 25–31"), the name said once above them. */
  heading?: string
  /** What the list says with no minyanim in it: "No minyan this week"
   *  for a week set to none (thisWeekEdit.ts). */
  empty?: string
  /** The page names the shul already (To do's place screen): no name line. */
  nameShown?: boolean
  onChange: (rows: Minyan[]) => void
  /** A minyan opened: its title and the way back to the list, for the
   *  sheet's header; null on the list. */
  onStep: (step: { title: string; back: () => void; id?: string } | null) => void
  /** A minyan to open, or none, asked for by the host (Back, Forward or a
   *  reload onto it, in the admin): by its place in the list, or 'new'. */
  reopen?: { id: string | null; n: number } | null
  /** The list's button, given how many minyanim changed. */
  send: (changes: number) => ReactNode
  /** The parts of a minyan the page doesn't ask about (its field's
   *  minyanOff). What a minyan already has of one still shows on the list. */
  off?: readonly MinyanPart[]
}) {
  const [rows, setRows] = useState<Minyan[]>(initial ?? original)
  // The host's list changed under it (Add a place's Read now filling the
  // times in while the box is open, Dec 17): show the new list. Its own
  // saves come back here too, as the same list, and close the minyan first.
  const given = JSON.stringify(initial ?? original)
  const [seen, setSeen] = useState(given)
  if (given !== seen) {
    setSeen(given)
    setRows(initial ?? original)
  }
  // The minyan open: an id, 'new' for one being added, or null for the list.
  const [open, setOpen] = useState<string | null>(null)
  const [asked, setAsked] = useState<number | null>(null)
  if (reopen && reopen.n !== asked) {
    setAsked(reopen.n)
    const id = reopen.id
    setOpen(id === null ? null : id === 'new' ? 'new' : (rows[Number(id)]?.id ?? null))
  }
  // Each row's own on the listing, by id or else by its day, tefillah
  // and time (pairWithListing): a week read again is the same minyanim.
  const was = pairWithListing(original, rows)
  const isChanged = (m: Minyan) => !was.has(m.id) || differsFrom(was.get(m.id)!, m)
  // The listing's that no row is paired with: taken off, and shown so,
  // crossed out (board T3c).
  const kept = new Set([...was.values()].map((m) => m.id))
  const gone = original.filter((m) => !kept.has(m.id))

  const editing = open === 'new' ? null : rows.find((m) => m.id === open)
  const title = open === null ? null : open === 'new' ? 'Add a minyan' : TEFILLAH_LABELS[editing!.tefillah]
  // Which it is, by its place in the list: what the address can say again
  // after a reload (a stored minyan's id is given anew each time).
  const stepId = open === null ? undefined : open === 'new' ? 'new' : String(rows.findIndex((m) => m.id === open))
  useEffect(() => {
    onStep(title ? { title, back: () => setOpen(null), id: stepId } : null)
  }, [title, stepId, onStep])
  useEffect(() => () => onStep(null), [onStep])

  const save = (next: Minyan[]) => {
    setRows(next)
    onChange(next)
    setOpen(null)
  }

  if (open !== null) {
    const choices = dayChoices ?? BOX_DAYS[box].choices
    const newRow = BOX_DAYS[box].newRow.filter((d) => choices.includes(d))
    const start: Minyan = editing ?? { id: crypto.randomUUID(), tefillah: 'shacharis', days: newRow.length || box === 'weekday' ? newRow : choices.slice(-1), time: '' }
    return (
      <OneMinyan
        key={open}
        start={start}
        box={box}
        choices={choices}
        under={`${boxTitle} · ${place}`}
        off={off}
        onDone={(m) => save(editing ? rows.map((r) => (r.id === m.id ? m : r)) : [...rows, m])}
        onRemove={editing ? () => save(rows.filter((r) => r.id !== editing.id)) : undefined}
      />
    )
  }

  return (
    <div className="space-y-4" data-testid="minyan-box-list">
      {heading ? <p className="text-[0.96875rem] font-extrabold text-slate-900">{heading}</p> : !nameShown && <p className="-mt-1 text-[0.875rem] text-muted">{place}</p>}
      <MinyanBoxRows rows={rows} box={box} writing={writing} mark={(m) => (isChanged(m) ? (was.has(m.id) ? 'Changed' : 'New') : null)} was={was} gone={gone} onOpen={setOpen} />
      {rows.length === 0 && (empty ? <p className="text-[0.96875rem] font-bold text-slate-900">{empty}</p> : <p className="text-[0.9375rem] text-slate-600">No times listed yet.</p>)}
      <button
        type="button"
        onClick={() => setOpen('new')}
        className="flex h-11.5 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-slate-300 bg-white text-[0.9375rem] font-bold text-ink hover:bg-slate-50"
      >
        <PlusIcon className="h-4 w-4" />
        Add a minyan
      </button>
      {send(boxChangeCount(original, rows))}
    </div>
  )
}

/** One minyan: Add a minyan's screen, with Remove, and More for the rest. */
/** A box's minyanim under their tefillah, as the listing has them: the
 *  editor's list (each opens), and a change's before and after in To do
 *  (board 20). `mark` says which are changed or new. */
export function MinyanBoxRows({
  rows,
  box,
  writing,
  mark,
  was,
  gone = [],
  onOpen,
}: {
  rows: readonly Minyan[]
  box: MinyanBox
  writing: MinyanWriting
  mark?: (m: Minyan) => Exclude<ChangeMark, 'Taken off'> | null
  /** The listing's own, by the row's id (pairWithListing): a changed
   *  time, days or note shows the old one crossed out before it (T3c). */
  was?: ReadonlyMap<string, Minyan>
  /** The listing's that are taken off: they stay, crossed out (T3c). */
  gone?: readonly Minyan[]
  onOpen?: (id: string) => void
}) {
  const { timeText, noteText, boxGroups } = writing
  const goneIds = new Set(gone.map((m) => m.id))
  return (
    <>
      {boxGroups([...rows, ...gone], box).map((g) => (
        <div key={g.label}>
          <p className="text-[0.8125rem] font-semibold text-muted">{g.label}</p>
          <ul className="divide-y divide-slate-200/70">
            {g.rows.map((m) => {
              // The week's rows are under their tefillah already: the time
              // and the days. Shabbos's say which tefillah.
              const kind = kindOf(m, box)
              const taken = goneIds.has(m.id)
              const old = taken ? undefined : was?.get(m.id)
              const daysText = (x: Minyan) => (kind === 'weekday' ? formatDays(x.days) : x.days.length > 1 ? x.days.map((d) => dayLabel(d, kind)).join(' and ') : null)
              const [days, oldDays] = [daysText(m), old ? daysText(old) : null]
              const daysShown = old && oldDays !== days ? <OldValue was={oldDays ?? 'Every day'} now={<span className="font-semibold text-slate-900">{days ?? 'Every day'}</span>} /> : days
              const parts: ReactNode[] = [daysShown, m.season ? SEASON_LABELS[m.season] : null, m.signUp ? 'Sign-up' : null, m.joinLink ? 'Online' : null, noteText(m.notes)].filter(Boolean)
              // A changed note: the old one crossed out under it (the user,
              // Nov 11).
              const oldNote = old && noteText(old.notes) !== noteText(m.notes) ? noteText(old.notes) : null
              const time = old && timeText(old) !== timeText(m) ? <OldValue was={timeText(old)} now={timeText(m)} /> : timeText(m)
              const marked: ChangeMark | null = taken ? 'Taken off' : (mark?.(m) ?? null)
              const inside = (
                <>
                  <span className={`min-w-0 flex-1 ${taken ? 'line-through' : ''}`}>
                    <span className={`block text-[0.96875rem] ${taken ? 'text-muted' : 'text-slate-900'}`}>
                      {kind === 'shabbos' && (
                        <>
                          <b>{TEFILLAH_LABELS[m.tefillah]}</b>{' '}
                        </>
                      )}
                      <span className={kind === 'weekday' ? 'font-bold' : taken ? '' : 'text-slate-700'}>{time}</span>
                    </span>
                    {parts.length > 0 && (
                      <span className="mt-0.5 block text-[0.84375rem] text-muted">
                        {parts.map((p, i) => (
                          <Fragment key={i}>
                            {i > 0 && ' · '}
                            {p}
                          </Fragment>
                        ))}
                      </span>
                    )}
                    {oldNote && <del className="mt-0.5 block text-[0.84375rem] text-slate-500">{oldNote}</del>}
                  </span>
                  {marked && <MarkTag mark={marked} />}
                  {onOpen && !taken && <ChevronRightIcon className="h-4 w-4 shrink-0 text-slate-400" />}
                </>
              )
              const look = `flex min-h-13 w-full items-center gap-2.5 py-2 text-left ${marked ? `-mx-2.5 w-[calc(100%+20px)] rounded-xl px-2.5 ${MARK_ROW[marked]}` : ''}`
              return (
                <li key={m.id} data-taken-off={taken || undefined}>
                  {onOpen && !taken ? (
                    <button type="button" onClick={() => onOpen(m.id)} className={`${look} cursor-pointer`}>
                      {inside}
                    </button>
                  ) : (
                    <div className={look}>{inside}</div>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </>
  )
}

function OneMinyan({
  start,
  box,
  choices,
  under,
  off,
  onDone,
  onRemove,
}: {
  start: Minyan
  box: MinyanBox
  choices: Minyan['days']
  under: string
  off: readonly MinyanPart[]
  onDone: (m: Minyan) => void
  onRemove?: () => void
}) {
  const asks = (part: MinyanPart) => !off.includes(part)
  const [row, setRow] = useState<Minyan>(start)
  const [more, setMore] = useState(!!((asks('season') && start.season) || start.notBefore || start.notAfter || (asks('signUp') && start.signUp) || (asks('joinLink') && start.joinLink)))
  const modes = useTimeModes()
  const set = (p: Partial<Minyan>) => setRow((r) => ({ ...r, ...p }))
  const relative = !!row.anchor
  // Nothing under More: no part asked, and a clock time has no bounds.
  const hasMore = relative || asks('season') || asks('signUp') || asks('joinLink')
  const readable = relative || Number.isFinite(parseTimeToMinutes(row.time))
  const view = modes.view(row)
  const canBeRelative = RELATIVE_ELIGIBLE.includes(row.tefillah)

  return (
    <div className="space-y-4" data-testid="minyan-box-one">
      <p className="-mt-1 text-[0.875rem] text-muted">{under}</p>
      <label className="block space-y-1.5">
        <span className="block text-[0.875rem] font-bold text-slate-700">Tefillah</span>
        <select
          value={row.tefillah}
          onChange={(e) => {
            const tefillah = e.target.value as Tefillah
            set(relative && !RELATIVE_ELIGIBLE.includes(tefillah) ? { ...modes.switchToClock(row), tefillah } : { tefillah })
          }}
          className={`${input} w-full font-semibold`}
        >
          {TEFILLAH_ORDER.filter((t) => t === row.tefillah || (USUAL_TEFILLOS.includes(t) && !(box === 'weekday' && (t === 'kabbalas_shabbos' || t === 'kabbalas_shabbos_maariv' || t === 'mincha_kabbalas_shabbos' || t === 'mincha_kabbalas_shabbos_maariv')))).map((t) => (
            <option key={t} value={t}>
              {TEFILLAH_LABELS[t]}
            </option>
          ))}
        </select>
      </label>

      <div className="space-y-2">
        <p className="text-[0.875rem] font-bold text-slate-700">Time</p>
        {canBeRelative && (
          <div className="flex gap-1 rounded-xl bg-slate-100 p-[3px]" role="group" aria-label="Clock time or from a zman">
            {([[false, 'Clock time'], [true, 'From a zman']] as const).map(([rel, label]) => (
              <button
                key={label}
                type="button"
                aria-pressed={relative === rel}
                onClick={() => set(rel ? modes.switchToRelative(row) : modes.switchToClock(row))}
                className={`h-10 flex-1 cursor-pointer rounded-[10px] text-[0.90625rem] ${relative === rel ? 'bg-white font-bold text-slate-900 shadow-sm' : 'font-semibold text-muted'}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {relative ? (
          <div className="flex flex-wrap items-center gap-2">
            <RelativeTimeFields
              anchors={ZMAN_ANCHOR_ORDER}
              anchor={view.anchor}
              direction={view.direction}
              magnitudeText={view.magnitudeText}
              time={row.time}
              inputClass={input}
              onChange={(a, d, m) => set(modes.setRelative(row, a, d, m))}
            />
          </div>
        ) : (
          <input type="text" value={row.time} onChange={(e) => set(modes.setClockTime(row, e.target.value))} placeholder="7:00am" aria-label="Time" className={`${input} w-36`} />
        )}
        {!readable && row.time.trim() && <p className="text-[0.8125rem] text-caution">The guide can’t read “{row.time}” as a time. Type it like 6:30pm{canBeRelative ? ', or choose From a zman' : ''}.</p>}
      </div>

      <div className="space-y-2">
        <p className="text-[0.875rem] font-bold text-slate-700">Which days?</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Days">
          {choices.map((d) => (
            <button key={d} type="button" aria-pressed={row.days.includes(d)} onClick={() => set({ days: row.days.includes(d) ? row.days.filter((x) => x !== d) : [...row.days, d] })} className={chip(row.days.includes(d))}>
              {dayLabel(d, box)}
            </button>
          ))}
        </div>
      </div>

      <input type="text" value={row.notes ?? ''} maxLength={120} onChange={(e) => set({ notes: e.target.value || undefined })} placeholder="Note (optional)" aria-label="Note" className={`${input} w-full`} />

      {!hasMore ? null : more ? (
        <div className="space-y-4 border-t border-slate-200/70 pt-4">
          {asks('season') && (
            <div className="space-y-2">
              <p className="text-[0.875rem] font-bold text-slate-700">Time of year</p>
              <div className="flex gap-1 rounded-xl bg-slate-100 p-[3px]" role="group" aria-label="Time of year">
                {([undefined, ...(Object.keys(SEASON_LABELS) as Season[])] as const).map((s) => (
                  <button
                    key={s ?? 'all'}
                    type="button"
                    aria-pressed={row.season === s}
                    onClick={() => set({ season: s })}
                    className={`h-10 flex-1 cursor-pointer rounded-[10px] text-[0.90625rem] ${row.season === s ? 'bg-white font-bold text-slate-900 shadow-sm' : 'font-semibold text-muted'}`}
                  >
                    {s ? `${s.charAt(0).toUpperCase()}${s.slice(1)}` : 'All year'}
                  </button>
                ))}
              </div>
            </div>
          )}
          {/* Earliest and latest clamp a zman that moves; a clock time has
              nothing to clamp. */}
          {relative && (
            <div className="space-y-2">
              <p className="text-[0.875rem] font-bold text-slate-700">But never before</p>
              <div className="flex items-center gap-2">
                <input type="time" value={row.notBefore ?? ''} onChange={(e) => set(modes.setBound(row, { notBefore: e.target.value }) ?? {})} aria-label="Earliest time" className={`${input} w-32`} />
                <span className="text-[0.90625rem] text-muted">or after</span>
                <input type="time" value={row.notAfter ?? ''} onChange={(e) => set(modes.setBound(row, { notAfter: e.target.value }) ?? {})} aria-label="Latest time" className={`${input} w-32`} />
              </div>
            </div>
          )}
          {asks('signUp') && <SignUpFields signUp={row.signUp} onChange={(signUp) => set({ signUp })} />}
          {asks('joinLink') && (
            <label className="block space-y-1.5">
              <span className="block text-[0.875rem] font-bold text-slate-700">Zoom or livestream link</span>
              <input
                type="url"
                inputMode="url"
                value={row.joinLink ?? ''}
                maxLength={300}
                onChange={(e) => set({ joinLink: e.target.value.trim() || undefined })}
                placeholder="https://zoom.us/j/…"
                aria-label="Zoom or livestream link"
                className={`${input} w-full`}
              />
              {!signUpLinkOk(row.joinLink) && <span className="block text-[0.8125rem] text-caution">Paste the whole link, starting https://</span>}
            </label>
          )}
          {/* Folds it away again; what's set stays set. */}
          <button type="button" onClick={() => setMore(false)} className="inline-flex cursor-pointer items-center gap-1 text-[0.90625rem] font-bold text-ink">
            Less
            <ChevronRightIcon className="h-4 w-4 -rotate-90" />
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setMore(true)} className="inline-flex cursor-pointer items-center gap-1 text-[0.90625rem] font-bold text-ink">
          More
          <ChevronRightIcon className="h-4 w-4 rotate-90" />
        </button>
      )}

      <div className="space-y-1 pt-2">
        {onRemove && (
          <button type="button" onClick={onRemove} className="min-h-11 w-full cursor-pointer text-center text-[0.9375rem] font-bold text-red-700 hover:underline">
            Remove this minyan
          </button>
        )}
        <button type="button" disabled={!readable || !row.time.trim() || row.days.length === 0 || !signUpLinkOk(row.signUp?.link) || !signUpLinkOk(row.joinLink)} onClick={() => onDone(row)} className={SUBMIT_PILL}>
          Done
        </button>
      </div>
    </div>
  )
}
