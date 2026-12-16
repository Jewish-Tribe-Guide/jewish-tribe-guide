'use client'

import type { ReactNode } from 'react'

import { useEffect, useState } from 'react'
import type { Tefillah } from '@/lib/davening'
import Link from 'next/link'
import type { DirectoryResource } from '@/types'
import { routes } from '@/lib/routes'
import { listingSlug } from '@/lib/listingSlug'
import { useActiveCommunity } from '@/lib/communityContext'
import { TEFILLAH_LABELS } from '@/lib/davening'
import { milesText } from '@/lib/geo'
import { dayLabel } from '@/lib/hours'
import { clockTime, minyanimOn, type MinyanSlot } from '@/lib/upcomingDavening'
import { dayKeysFor, useMinyanSchedule } from '@/lib/useMinyanSchedule'
import { dateText, type DateFacts, type DayPosting } from '@/lib/schedules'
import { asksToday, dayIndexFor, fromMinutes, readMinyanimSearch, shulMatches, tefillosLabel } from '@/lib/minyanimSearch'
import dynamic from 'next/dynamic'
import ListHeading from './ListHeading'
import { pointerHover } from '@/lib/pointerHover'
import { tappedMinyanParam } from './TappedMinyan'

// Loaded when a schedule is being added, not with the page (Nov 22).
const AddScheduleBox = dynamic(() => import('./AddScheduleBox'), { loading: () => null })

// Loaded when Add a minyan is opened, not with the page (Nov 22).

// ── The Synagogues page's Minyanim view (step 4, agreed Oct 1) ───────────────
// The same page's shuls, as every minyan by time: from now on into
// tomorrow, or a day picked in Filters from the week ahead (board M4, Dec
// 14). Each minyan with its shul, how far, and whose times they are: the shul's own
// festival times, or its regular ones marked "Sukkos not posted". On a Yom
// Tov, shuls with nothing posted are folded into one note: their regular
// times are too likely wrong to list as if they applied.
//
// No sentence over the list (Oct 13, "search takes you to the page"): the
// first row, in time order, is the next minyan, and the home search says it
// on its line before anyone lands here. The sentence stays only to say why
// a list is empty: nothing more today, no shul by that name, not posted.
//
// Times are worked out exactly as the shul's card and the Next minyan card
// work them out (useMinyanSchedule), so the three can't disagree.

/** Walking at 25 minutes a mile in a straight line, as the hotel walk lists
 *  reckon it (walkList.ts): from the visitor's location. Otherwise the
 *  rows' own distance from the community's centre. */
function howFar(item: DirectoryResource | undefined): string | null {
  if (!item) return null
  if (item.milesFromAddress != null) return `${Math.max(1, Math.round(item.milesFromAddress * 25))} min walk`
  return item.milesFromCenter != null ? milesText(item.milesFromCenter) : null
}

/** Today and the six days after it: a week, so next Shabbos is always
 *  there, and no further. Past a week, times set by sunset (worked out from
 *  today's) drift, and the calendar's days thin out; a shul's usual times
 *  are on its own page. */
const DAYS_SHOWN = 7

export default function MinyanimView({
  items,
  categoryId,
  chosenDay = null,
  chosenTime = null,
  onChooseTime,
  kindOf = () => '',
  onHoverShul,
  search = '',
  canAdd = false,
  shulText = () => '',
  namedShuls,
  tefillos = null,
  withinMiles = null,
  filters,
  onShowing,
  heading,
  mapHref,
}: {
  items: readonly DirectoryResource[]
  categoryId: string
  /** The day picked in Filters (its weekday, "fri"; "fri,sat" from an
   *  older link), in the address as `?day=`; null for the list from now. */
  chosenDay?: string | null
  /** The time picked ("18:15"), in the address as `?at=`: the board runs
   *  from it instead of from now, as a transit board's "leave at" does
   *  (job 13, Dec 16); null for now. */
  chosenTime?: string | null
  /** Picks a time, or null for now again. Without it, no From control. */
  onChooseTime?: (time: string | null) => void
  /** The shul's denomination for a row ("Orthodox"), as its own row says it. */
  kindOf?: (item: DirectoryResource) => string
  /** A row hovered (its shul's id) or left (null): lights the shul's pin on
   *  the map beside the list, as a shul's own row does. */
  onHoverShul?: (shulId: string | null) => void
  /** What's typed in the tab's search ("mincha", "shabbos", "mekor"): it
   *  narrows the minyanim, and a day typed picks that day (the user's note
   *  4, agreed Oct 2; see minyanimSearch.ts). */
  search?: string
  /** Whether minyanim can be added here: "+ Add a minyan" as the list's
   *  last row, and "Add their times" for a shul that hasn't posted. */
  canAdd?: boolean
  /** A shul's pick-list values ("Orthodox (Ashkenazi)"): searched, and
   *  shown when choosing a shul to add a minyan to. */
  shulText?: (item: DirectoryResource) => string
  /** The shuls the rest of the search finds, past its tefillos, days and
   *  "near me": GenericDirectory reads them with the page's own search, so
   *  the two find the same shuls. Without it, names and pick-lists here. */
  namedShuls?: readonly DirectoryResource[] | null
  /** Tefillah, from the Filters sheet (minyanimFilters.ts): only these. */
  tefillos?: readonly Tefillah[] | null
  /** How far, from the Filters sheet: only shuls this close. */
  withinMiles?: number | null
  /** The heading's Filters: the page's sheet, with Tefillah and How far
   *  added while this view is open (Oct 15). */
  filters?: { active: number; onOpen: () => void }
  /** How many minyanim the list shows, for the sheet's "Show 7 minyanim". */
  onShowing?: (count: number) => void
  /** Synagogues' switch back to the list (MinyanSwitch): it heads the
   *  view, over the days, in place of the count of minyanim. */
  heading?: ReactNode
  /** The phone's Map button in the heading (ListHeading's mapHref): shown
   *  in the Minyan view too, so it doesn't come and go with the switch
   *  (the user, Nov 16). */
  mapHref?: string
}) {
  const schedule = useMinyanSchedule(null, items)
  const { community } = useActiveCommunity()
  const [earlier, setEarlier] = useState(false)
  const [notPostedOpen, setNotPostedOpen] = useState(false)
  const [addingTimes, setAddingTimes] = useState<string | null>(null)
  const [sentTimes, setSentTimes] = useState<string[]>([])
  const sought = readMinyanimSearch(search)
  if (!schedule) return <div aria-hidden="true" className="h-40 animate-pulse rounded-xl bg-slate-100" />

  const days = schedule.week.slice(0, DAYS_SHOWN)
  // The day picked in Filters ("fri"), else one typed ("mincha friday"),
  // else none: the list runs from now on into tomorrow, as a train board
  // does (board M4, the user, Dec 14: "just have one list and if someone
  // is looking ahead they can filter on day").
  const chosen = chosenDay ? days.findIndex((d) => chosenDay.split(',').includes(d.weekday)) : -1
  const typedDay = dayIndexFor(sought?.when ?? null, days)
  const index = chosen >= 0 ? chosen : typedDay >= 0 ? typedDay : null
  const at = index ?? 0
  const day = days[at]
  const isToday = at === 0
  const byId = new Map(items.map((i) => [i.id, i]))
  // The shuls the search names ("mekor", "orthodox"), or all of them.
  const named = namedShuls !== undefined ? namedShuls : sought?.terms.length ? items.filter((i) => shulMatches(i, sought.terms, shulText(i))) : null
  const namedIds = named ? new Set(named.map((i) => i.id)) : null
  // Each minyan opens its shul's own page, on that minyan (TappedMinyan);
  // back returns here (?davening=1).
  const hrefOf = ({ slot: s, date }: Listed) => {
    const item = s.shulId ? byId.get(s.shulId) : undefined
    if (!item) return null
    const page = routes.listing(community.slug, categoryId, listingSlug(item))
    return s.minyanId ? `${page}?minyan=${encodeURIComponent(tappedMinyanParam(s.minyanId, date.date, s.minutes))}` : page
  }
  const postingOf = (id: string | undefined, on: DateFacts = day): DayPosting => (id && schedule.posting[id]?.[on.date]) || { kind: 'regular' }
  const kindOfShul = (s: MinyanSlot) => {
    const shul = byId.get(s.shulId ?? '')
    return shul ? kindOf(shul) : ''
  }

  // On the same minute, the nearer shul first, as the Next minyan card has
  // it (then by name).
  const miles = (s: MinyanSlot) => {
    const item = byId.get(s.shulId ?? '')
    return item?.milesFromAddress ?? item?.milesFromCenter ?? Infinity
  }
  const asked = sought?.tefillos ?? null
  // A day's minyanim, as narrowed by the search and the Filters.
  const minyanimFor = (d: DateFacts) =>
    minyanimOn(schedule.shuls, dayKeysFor(d), schedule.season, schedule.anchors)
      // A tefillah named is the Tefillah chip when the page passes its own
      // (GenericDirectory ticks it), so ticking Shacharis beside a typed
      // "mincha" shows both; a part of the day ("morning") still narrows.
      .filter((s) => (!asked || (tefillos && sought?.named) || asked.includes(s.tefillah)) && (!namedIds || namedIds.has(s.shulId ?? '')))
      // The Filters sheet's Tefillah and How far, on top of what's typed.
      .filter((s) => (!tefillos || tefillos.includes(s.tefillah)) && (withinMiles == null || miles(s) <= withinMiles))
      .sort((a, b) =>
        // "Maariv near me": the nearest first.
        sought?.nearMe
          ? miles(a) - miles(b) || a.minutes - b.minutes
          : a.minutes - b.minutes || miles(a) - miles(b) || a.shulName.localeCompare(b.shulName),
      )
  // A Yom Tov's regular times nobody has posted for: too likely wrong to
  // list as if they applied.
  const unposted = (d: DateFacts) => (s: MinyanSlot) => !!d.yomTov && postingOf(s.shulId, d).kind === 'not-posted'
  const slots = minyanimFor(day)
  const folded = slots.filter(unposted(day))
  const listed = slots.filter((s) => !folded.includes(s))
  // A time picked or typed moves the board to it, on whichever day it
  // shows; else today runs from now.
  const from = fromMinutes(chosenTime, sought, schedule.nowMinutes)
  const cutoff = from ?? (isToday ? schedule.nowMinutes : null)
  const upcoming = cutoff === null ? listed : listed.filter((s) => s.minutes >= cutoff)
  const past = cutoff === null ? [] : listed.filter((s) => s.minutes < cutoff)
  // Shabbos is Friday night to Havdalah (board M4): Friday's minyanim from
  // Mincha on come first.
  const friday = index !== null && day.weekday === 'sat' && at > 0 ? days[at - 1] : null
  const fridayNight = friday
    ? minyanimFor(friday).filter((s) => s.tefillah !== 'shacharis' && !unposted(friday)(s) && (at - 1 > 0 || s.minutes >= schedule.nowMinutes))
    : []
  const rows: Listed[] = [...fridayNight.map((slot) => ({ slot, date: friday! })), ...upcoming.map((slot) => ({ slot, date: day }))]
  // With no day picked, tomorrow follows today under its own heading, so
  // the list is never empty at night.
  const tomorrow = index === null && !asksToday(search) ? days[1] : undefined
  const tomorrowRows: Listed[] = tomorrow ? minyanimFor(tomorrow).filter((s) => !unposted(tomorrow)(s)).map((slot) => ({ slot, date: tomorrow })) : []
  const notPostedShuls = [...new Set(folded.map((s) => s.shulName))]
  const notPostedIds = [...new Set(folded.map((s) => s.shulId).filter((id): id is string => !!id))]

  const festival = day.festival
  const postedCount = festival ? new Set(slots.filter((s) => postingOf(s.shulId).kind === 'schedule').map((s) => s.shulId)).size : 0
  const shulCount = schedule.shuls.length
  const first = rows[0]
  const next = first?.slot
  const nextWhose = first ? whose(postingOf(first.slot.shulId, first.date), true) : ''
  const dayName = (d: DateFacts) => (d.weekday === 'sat' ? 'Shabbos' : dayLabel(d.weekday))
  // "Mincha on Friday"; "Minyanim Shabbos morning" when a part of the day
  // was typed, which says it better than "Shacharis & Shabbos Mussaf".
  const partOfDay = sought && !sought.named && sought.when?.tefillos ? sought.when.label : null
  const fromWord = from !== null ? ` from ${clockTime(from)}` : ''
  const dayWord = (partOfDay ?? (isToday ? 'today' : `on ${dayName(day)}`)) + fromWord
  const label = sought?.named ? tefillosLabel(asked) : 'Minyanim'
  const lead = partOfDay && !sought?.named ? partOfDay[0].toUpperCase() + partOfDay.slice(1) : `${label} ${dayWord}`
  const far = (s: MinyanSlot) => howFar(byId.get(s.shulId ?? '')) || null
  const more = rows.length > 1 ? ` ${rows.length - 1} more.` : ''
  // A search answers what it asked: "Mincha on Friday: first 6:23 PM at…".
  const searchedAnswer = !sought
    ? null
    : named && named.length === 0
      ? `No shul in the guide matches “${search.trim()}”.`
      : next
        ? sought.nearMe
          ? `${lead}, nearest first: ${next.shulName}${far(next) ? `, ${far(next)}` : ''}, at ${clockTime(next.minutes)}${nextWhose}.${more}`
          : `${lead}: first ${clockTime(next.minutes)} at ${next.shulName}${far(next) ? `, ${far(next)}` : ''}${nextWhose}.${more}`
        : notPostedShuls.length
          ? `No shul has posted ${day.name ?? festival} times yet. The regular times of ${notPostedShuls.length} ${notPostedShuls.length === 1 ? 'shul are' : 'shuls are'} below, and may not apply.`
          : past.length && from !== null
            ? `No ${label === 'Minyanim' ? 'minyanim' : label} listed ${dayWord}.`
            : isToday && past.length
            ? `No more ${label === 'Minyanim' ? 'minyanim' : label} today.`
            : `No ${label === 'Minyanim' ? 'minyanim' : label} listed ${dayWord}.`
  // The one shul the search named, for adding a minyan to it.
  const answer = searchedAnswer ?? (next
    ? `${from !== null ? `First${fromWord}` : isToday ? 'Next' : `First on ${dayName(day)}`}: ${TEFILLAH_LABELS[next.tefillah]} ${clockTime(next.minutes)} at ${next.shulName}${howFar(byId.get(next.shulId ?? '')) ? `, ${howFar(byId.get(next.shulId ?? ''))}` : ''}${nextWhose}.`
    : notPostedShuls.length
      ? `No shul has posted ${day.name ?? festival} times yet. The regular times of ${notPostedShuls.length} ${notPostedShuls.length === 1 ? 'shul are' : 'shuls are'} below, and may not apply.`
      : past.length && from !== null
        ? `Nothing listed${fromWord}.`
        : isToday && past.length
        ? 'Nothing more today.'
        : 'Nothing listed for this day.')
  // A day picked says which over the list: "Shabbos · Fri night to
  // Havdalah", "Wed · Dec 16 · Chanukah".
  const dayHeading = index === null
    ? null
    : friday
      ? 'Shabbos · Fri night to Havdalah'
      : `${isToday ? 'Today' : day.weekday === 'sat' ? 'Shabbos' : dayLabel(day.weekday).slice(0, 3)} · ${dateText(day.date)}${day.name ? ` · ${day.name}` : ''}`
  const row = (r: Listed, key: string) => (
    <MinyanRow
      key={key}
      tile
      slot={r.slot}
      far={howFar(byId.get(r.slot.shulId ?? ''))}
      posting={postingOf(r.slot.shulId, r.date)}
      kind={kindOfShul(r.slot)}
      href={hrefOf(r)}
      onHover={onHoverShul}
      minutesAway={r.date === days[0] && from === null ? r.slot.minutes - schedule.nowMinutes : null}
    />
  )
  const heading2 = 'mt-4 mb-1 text-[0.9375rem] font-bold text-slate-900'
  const todayOver = index === null && rows.length === 0 && tomorrowRows.length > 0 && named?.length !== 0 && notPostedShuls.length === 0

  return (
    <div data-testid="minyanim-view">
      {/* The switch heads the view, and nothing beside it: no count of
          what's left (the user, Nov 11: "we don't need to say how many
          minyanim left today"). The rows say it. */}
      {heading && <ListHeading count={rows.length} total={rows.length} lead={heading} filters={filters} mapHref={mapHref} />}
      {/* How many the list shows, with Filters beside it (Oct 15): today,
          what's still ahead; what's passed is folded away and not counted. */}
      {!heading && <div className="mt-2">
        <ListHeading
          count={rows.length}
          total={rows.length}
          units={['minyan', 'minyanim']}
          suffix={onChooseTime ? undefined : index === null ? 'from now' : from !== null ? `from ${clockTime(from)}` : undefined}
          filters={filters}
          mapHref={mapHref}
        />
      </div>}
      {onChooseTime && <FromTime picked={chosenTime} from={from} onChoose={onChooseTime} />}
      {onShowing && <Showing count={rows.length + tomorrowRows.length} onShowing={onShowing} />}

      {/* No box and no day pills (board M4, Dec 14): the rows sit on the
          page as every category's list does, and a day is picked in
          Filters. */}
      <div className="mt-1" data-testid="minyanim-box">
        {/* What's passed is something you do, not a title (the user,
            Dec 15): a plain "Show 11 earlier", ink as a button that shows
            more is, and a Today heading under it like Tomorrow's, so
            nobody reads it as the heading of today's rows. */}
        {past.length > 0 && (
          <div>
            <button type="button" onClick={() => setEarlier((v) => !v)} aria-expanded={earlier} className="flex min-h-11 cursor-pointer items-center text-[0.875rem] text-ink hover:underline">
              {earlier ? 'Hide earlier' : `Show ${past.length} earlier`}
            </button>
            {earlier && (
              <ul className="divide-y divide-slate-100 opacity-60" data-testid="minyanim-earlier">
                {past.map((slot, i) => row({ slot, date: day }, `p:${slot.shulId}:${slot.tefillah}:${slot.minutes}:${i}`))}
              </ul>
            )}
          </div>
        )}
        {dayHeading && <h3 className={heading2} data-testid="minyanim-day">{dayHeading}</h3>}
        {!dayHeading && rows.length > 0 && named?.length !== 0 && (
          <h3 className={heading2} data-testid="minyanim-today">
            Today · {dateText(day.date)}
            {day.name ? ` · ${day.name}` : ''}
          </h3>
        )}
        {/* Today over with tomorrow's below: the Tomorrow heading says so,
            as a train board's date line does, with no "Nothing more today"
            first (the user, Dec 14). */}
        {(rows.length === 0 || named?.length === 0) && !todayOver && (
          <p className="py-2 text-[0.90625rem] font-semibold leading-snug text-slate-900" data-testid="minyanim-answer">{answer}</p>
        )}
        {festival && (
          <p className="py-2 text-[0.84375rem] leading-snug text-slate-600">
            {day.name ?? festival}. <b>{postedCount} of {shulCount} shuls</b> have posted {festival} times
            {day.yomTov ? '.' : '; the rest show their regular times, marked.'}
          </p>
        )}
        {rows.length > 0 && (
          <ul className="divide-y divide-slate-100" data-testid="minyanim-rows">
            {rows.map((r, i) => row(r, `${r.date.date}:${r.slot.shulId}:${r.slot.tefillah}:${r.slot.minutes}:${i}`))}
          </ul>
        )}
        {tomorrow && tomorrowRows.length > 0 && named?.length !== 0 && (
          <>
            <h3 className={heading2} data-testid="minyanim-tomorrow">
              Tomorrow · {dateText(tomorrow.date)}
              {tomorrow.name ? ` · ${tomorrow.name}` : ''}
            </h3>
            <ul className="divide-y divide-slate-100" data-testid="minyanim-tomorrow-rows">
              {tomorrowRows.map((r, i) => row(r, `t:${r.slot.shulId}:${r.slot.tefillah}:${r.slot.minutes}:${i}`))}
            </ul>
          </>
        )}
      </div>
      {notPostedShuls.length > 0 && (
        <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-3" data-testid="minyanim-not-posted">
          <p className="text-[0.875rem] font-bold text-caution">
            Not posted for {day.name ?? festival} · {notPostedShuls.length} {notPostedShuls.length === 1 ? 'shul' : 'shuls'}
          </p>
          {canAdd ? (
            <>
              <p className="mt-0.5 text-[0.8125rem] leading-snug text-amber-900">Their regular times may not apply. Have a shul’s message or flyer? Add it here.</p>
              <ul className="mt-1.5" data-testid="not-posted-shuls">
                {(notPostedOpen ? notPostedIds : notPostedIds.slice(0, 4)).map((id) => {
                  const shul = byId.get(id)
                  if (!shul) return null
                  const festivalOf = postingOf(id)
                  return (
                    <li key={id} className="border-t border-amber-200 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate text-[0.875rem] text-amber-900">
                          <b className="text-slate-900">{shul.name}</b>
                          {howFar(shul) ? ` · ${howFar(shul)}` : ''}
                        </span>
                        {sentTimes.includes(id) ? (
                          <span className="shrink-0 text-[0.8125rem] font-semibold text-emerald-700">✓ Sent</span>
                        ) : (
                          addingTimes !== id && (
                            <button type="button" onClick={() => setAddingTimes(id)} className="shrink-0 cursor-pointer text-[0.84375rem] font-bold text-ink hover:underline">
                              Add their times
                            </button>
                          )
                        )}
                      </div>
                      {addingTimes === id && festivalOf.kind === 'not-posted' && (
                        <AddScheduleBox
                          item={shul}
                          festival={festivalOf.festival}
                          onSent={() => {
                            setSentTimes((ids) => [...ids, id])
                            setAddingTimes(null)
                          }}
                          onClose={() => setAddingTimes(null)}
                        />
                      )}
                    </li>
                  )
                })}
              </ul>
            </>
          ) : (
            <p className="mt-0.5 text-[0.8125rem] leading-snug text-amber-900">
              Their regular times may not apply. {notPostedShuls.slice(0, 3).join(', ')}
              {notPostedShuls.length > 3 && !notPostedOpen ? `, +${notPostedShuls.length - 3}` : ''}
            </p>
          )}
          <button type="button" onClick={() => setNotPostedOpen((v) => !v)} className="mt-1 cursor-pointer text-[0.84375rem] font-bold text-ink">
            {notPostedOpen ? 'Hide their regular times' : canAdd && notPostedIds.length > 4 ? `+${notPostedIds.length - 4} more shuls · their regular times` : 'Their regular times'}
          </button>
          {notPostedOpen && (
            <ul className="mt-1 divide-y divide-amber-200">
              {folded.map((slot, i) => row({ slot, date: day }, `n:${slot.shulId}:${slot.tefillah}:${slot.minutes}:${i}`))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

/** ", its times for this week", ", its Sukkos times", ", regular times
 *  (Sukkos not posted)": said in the answer's sentence. A row says it its
 *  own way (MinyanRow). */
function whose(p: DayPosting, inSentence = true): string {
  if (!inSentence) return ''
  if (p.kind === 'schedule' && p.thisWeek) return ', its times for this week'
  if (p.kind === 'schedule') return `, its ${p.name.replace(/\s+\d{4}$/, '')} times`
  if (p.kind === 'not-posted') return `, regular times (${p.festival} not posted)`
  return ''
}

/** A minyan as a list shows it. */
type Listed = { slot: MinyanSlot; date: DateFacts }

/** Reports how many the list shows, after it changes: its own component,
 *  so the effect sits below the view's early return. */
/** The board's "From" (job 13, Dec 16): now, or a time picked, as a
 *  transit app's "Leave now" is. The phone's own time wheel opens from it:
 *  the input lies over the pill, unseen, so a tap lands on it. */
function FromTime({ picked, from, onChoose }: { picked: string | null; from: number | null; onChoose: (time: string | null) => void }) {
  const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
  return (
    <div className="mt-1 flex items-center gap-2" data-testid="minyanim-from">
      <label className="relative inline-flex min-h-11 cursor-pointer items-center">
        <span className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-[0.875rem] font-semibold ${from !== null ? 'border-primary bg-primary/10 text-primary' : 'border-slate-300 text-ink'}`}>
          {from !== null ? `From ${clockTime(from)}` : 'From now'}
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
        <input
          type="time"
          aria-label="From what time"
          value={picked ?? (from !== null ? hhmm(from) : '')}
          onChange={(e) => onChoose(e.target.value || null)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          data-testid="minyanim-from-input"
        />
      </label>
      {picked && (
        <button type="button" onClick={() => onChoose(null)} className="min-h-11 cursor-pointer text-[0.875rem] font-semibold text-primary hover:underline">
          Now
        </button>
      )}
    </div>
  )
}

function Showing({ count, onShowing }: { count: number; onShowing: (count: number) => void }) {
  useEffect(() => onShowing(count), [count, onShowing])
  return null
}

/** One minyan, time first (board M, A rows, Dec 14): the time, the
 *  tefillah under it as a train board puts the line beside the time
 *  (Dec 15), and within the hour how soon; the shul and how far. A third line
 *  only when something is wrong with the time: nobody has confirmed it,
 *  or a Yom Tov's times aren't posted. A usual time someone checked says
 *  nothing (its date is in the listing), and this week's times say so in
 *  green. The shul's denomination under the shul; no notes, which
 *  are on the minyan's own page (the user, Dec 14: "too noisy for a
 *  row"). Also a hotel's
 *  minyanim within a walk (WalkList) and the search screen's. */
export function MinyanRow({
  slot,
  far,
  kind = '',
  posting,
  href,
  onHover,
  minutesAway = null,
  tile = false,
}: {
  slot: MinyanSlot
  far: string | null
  kind?: string
  posting: DayPosting
  href: string | null
  onHover?: (shulId: string | null) => void
  /** Minutes from now, for today's: "in 12 min" within the hour. */
  minutesAway?: number | null
  /** The time in a logo-sized tile and the tefillah on the second line,
   *  so the row is a place row's shape (search, board T1/T2, Dec 15; the
   *  Minyanim by time page too, the user Dec 15). The walk list keeps the
   *  time column. */
  tile?: boolean
}) {
  const posted = posting.kind === 'schedule' ? (posting.thisWeek ? 'this week’s times' : `${posting.name.replace(/\s+\d{4}$/, '')} times`) : null
  const note = posting.kind === 'not-posted' ? `Regular times · ${posting.festival} not posted` : null
  const soon = minutesAway != null && minutesAway >= 0 && minutesAway <= 60 ? (minutesAway === 0 ? 'now' : `in ${minutesAway} min`) : null
  const body = (
    <>
      <span className="w-[4.75rem] shrink-0">
        <span data-testid="minyan-time" className="block text-[1.0625rem] font-extrabold leading-snug text-slate-900">{clockTime(slot.minutes)}</span>
        <span className="block text-[0.9375rem] font-semibold leading-snug text-slate-700" data-testid="minyan-tefillah">{TEFILLAH_LABELS[slot.tefillah]}</span>
        {soon && <span className="block text-[0.8125rem] font-bold text-green-700" data-testid="minyan-soon">{soon}</span>}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate text-[1.0625rem] font-semibold text-slate-900">{slot.shulName}</span>
          {far && <span className="shrink-0 whitespace-nowrap text-[0.875rem] text-slate-500">{far}</span>}
        </span>
        {(kind || posted) && (
          <span className="block text-[0.9375rem] text-slate-600">
            {kind}
            {posted && (
              <>
                {kind ? ' · ' : ''}
                <span className="font-semibold text-green-700" data-testid="minyan-whose">{posted}</span>
              </>
            )}
          </span>
        )}
        {note && (
          <span className={`block text-[0.9375rem] ${posting.kind === 'not-posted' ? 'font-semibold text-caution' : 'text-slate-500'}`} data-testid="minyan-whose">
            {note}
          </span>
        )}
      </span>
    </>
  )
  if (tile) return <TileRow slot={slot} far={far} kind={kind} posted={posted} note={note} posting={posting} href={href} onHover={onHover} soon={soon} />
  const row = 'flex w-full items-start gap-3 py-2.5 text-left hover:bg-slate-50'
  return (
    <li {...(onHover ? pointerHover(() => slot.shulId && onHover(slot.shulId), () => onHover(null)) : {})}>
      {href ? (
        <Link href={href} className={row}>
          {body}
        </Link>
      ) : (
        <div className={row}>{body}</div>
      )}
    </li>
  )
}

/** Board T: the time where a place row has its logo, the tefillah (or "in
 *  12 min", green) first on the second line, then what kind of shul. */
function TileRow({ slot, far, kind, posted, note, posting, href, onHover, soon }: { slot: MinyanSlot; far: string | null; kind: string; posted: string | null; note: string | null; posting: DayPosting; href: string | null; onHover?: (shulId: string | null) => void; soon: string | null }) {
  const [hm, ap] = clockTime(slot.minutes).split(' ')
  const prayer = TEFILLAH_LABELS[slot.tefillah]
  const body = (
    <>
      <span data-testid="minyan-time" className="flex h-13 w-13 shrink-0 flex-col items-center justify-center rounded-xl bg-slate-100 leading-none inset-ring-[1.5px] inset-ring-slate-300">
        <span className="text-[1.0625rem] font-extrabold text-slate-900">{hm}</span>
        <span className="sr-only"> </span>
        <span className="mt-0.5 text-[0.6875rem] font-bold text-slate-500">{ap}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate text-[1.0625rem] font-semibold text-slate-900">{slot.shulName}</span>
          {far && <span className="shrink-0 whitespace-nowrap text-[0.875rem] text-slate-500">{far}</span>}
        </span>
        <span className="block truncate text-[0.9375rem] text-slate-600">
          {soon ? (
            <span className="font-medium text-green-700" data-testid="minyan-tefillah">
              {prayer} <span data-testid="minyan-soon">{soon}</span>
            </span>
          ) : (
            <span className="font-medium text-slate-900" data-testid="minyan-tefillah">{prayer}</span>
          )}
          {kind && (
            <>
              <span className="px-1 text-slate-400">·</span>
              {kind}
            </>
          )}
          {posted && (
            <>
              <span className="px-1 text-slate-400">·</span>
              <span className="font-semibold text-green-700" data-testid="minyan-whose">{posted}</span>
            </>
          )}
        </span>
        {note && (
          <span className={`block text-[0.9375rem] ${posting.kind === 'not-posted' ? 'font-semibold text-caution' : 'text-slate-500'}`} data-testid="minyan-whose">
            {note}
          </span>
        )}
      </span>
    </>
  )
  const row = 'flex w-full items-center gap-3 py-[9px] text-left hover:bg-slate-50'
  return (
    <li {...(onHover ? pointerHover(() => slot.shulId && onHover(slot.shulId), () => onHover(null)) : {})}>
      {href ? (
        <Link href={href} className={row}>
          {body}
        </Link>
      ) : (
        <div className={row}>{body}</div>
      )}
    </li>
  )
}
