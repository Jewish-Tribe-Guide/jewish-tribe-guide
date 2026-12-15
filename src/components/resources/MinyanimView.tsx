'use client'

import type { ReactNode } from 'react'

import { useEffect, useState } from 'react'
import type { Tefillah } from '@/lib/davening'
import Link from 'next/link'
import type { DirectoryResource } from '@/types'
import { routes } from '@/lib/routes'
import { listingSlug } from '@/lib/listingSlug'
import { useActiveCommunity } from '@/lib/communityContext'
import { SIGN_UP_MARK, TEFILLAH_LABELS } from '@/lib/davening'
import { milesText } from '@/lib/geo'
import { dayLabel } from '@/lib/hours'
import { clockTime, minyanimOn, type MinyanSlot } from '@/lib/upcomingDavening'
import { dayKeysFor, useMinyanSchedule } from '@/lib/useMinyanSchedule'
import { dateText, type DateFacts, type DayPosting } from '@/lib/schedules'
import { ChevronRightIcon } from '@/components/icons'
import { dayIndexFor, readMinyanimSearch, shulMatches, tefillosLabel } from '@/lib/minyanimSearch'
import dynamic from 'next/dynamic'
import ListHeading from './ListHeading'
import { pointerHover } from '@/lib/pointerHover'
import { SignUpMark } from './SignUp'
import { tappedMinyanParam } from './TappedMinyan'
import { usualCheckedAt } from '@/lib/usualChecked'
import { useSheetInAddress } from './useSheetInAddress'

// Loaded when a schedule is being added, not with the page (Nov 22).
const AddScheduleBox = dynamic(() => import('./AddScheduleBox'), { loading: () => null })

// Loaded when Add a minyan is opened, not with the page (Nov 22).
const AddMinyanSheet = dynamic(() => import('./AddMinyanSheet'), { loading: () => null })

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
  // In the address (?sheet=add-minyan): Back closes it (the user, Dec 14).
  const { open: adding, setOpen: setAdding } = useSheetInAddress('add-minyan')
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
  const shulRows = new Map(schedule.shuls.map((s) => [s.id, s.minyanim]))
  const kindOfShul = (s: MinyanSlot) => {
    const shul = byId.get(s.shulId ?? '')
    return shul ? kindOf(shul) : ''
  }
  const checkedOf = (s: MinyanSlot) => {
    const item = s.shulId ? byId.get(s.shulId) : undefined
    return item && usualCheckedAt(item, shulRows.get(item.id)?.find((m) => m.id === s.minyanId))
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
  const upcoming = isToday ? listed.filter((s) => s.minutes >= schedule.nowMinutes) : listed
  const past = isToday ? listed.filter((s) => s.minutes < schedule.nowMinutes) : []
  // Shabbos is Friday night to Havdalah (board M4): Friday's minyanim from
  // Mincha on come first.
  const friday = index !== null && day.weekday === 'sat' && at > 0 ? days[at - 1] : null
  const fridayNight = friday
    ? minyanimFor(friday).filter((s) => s.tefillah !== 'shacharis' && !unposted(friday)(s) && (at - 1 > 0 || s.minutes >= schedule.nowMinutes))
    : []
  const rows: Listed[] = [...fridayNight.map((slot) => ({ slot, date: friday! })), ...upcoming.map((slot) => ({ slot, date: day }))]
  // With no day picked, tomorrow follows today under its own heading, so
  // the list is never empty at night.
  const tomorrow = index === null ? days[1] : undefined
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
  const dayWord = partOfDay ?? (isToday ? 'today' : `on ${dayName(day)}`)
  const label = sought?.named ? tefillosLabel(asked) : 'Minyanim'
  const lead = partOfDay && !sought?.named ? partOfDay[0].toUpperCase() + partOfDay.slice(1) : `${label} ${dayWord}`
  // A minyan that only runs when enough sign up says so where it's named.
  const far = (s: MinyanSlot) => [howFar(byId.get(s.shulId ?? '')), s.signUp ? SIGN_UP_MARK.toLowerCase() : null].filter(Boolean).join(', ') || null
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
          : isToday && past.length
            ? `No more ${label === 'Minyanim' ? 'minyanim' : label} today.`
            : `No ${label === 'Minyanim' ? 'minyanim' : label} listed ${dayWord}.`
  // The one shul the search named, for adding a minyan to it.
  const oneShul = named?.length === 1 ? named[0].id : undefined
  const addLabel = `Add ${sought?.named ? `a ${label}` : 'a minyan'} on ${day.weekday === 'sat' ? 'Shabbos' : dayLabel(day.weekday).slice(0, 3)}${day.name ? ` · ${day.name}` : ''}`
  const answer = searchedAnswer ?? (next
    ? `${isToday ? 'Next' : `First on ${dayName(day)}`}: ${TEFILLAH_LABELS[next.tefillah]} ${clockTime(next.minutes)} at ${next.shulName}${howFar(byId.get(next.shulId ?? '')) ? `, ${howFar(byId.get(next.shulId ?? ''))}` : ''}${nextWhose}.`
    : notPostedShuls.length
      ? `No shul has posted ${day.name ?? festival} times yet. The regular times of ${notPostedShuls.length} ${notPostedShuls.length === 1 ? 'shul are' : 'shuls are'} below, and may not apply.`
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
      slot={r.slot}
      far={howFar(byId.get(r.slot.shulId ?? ''))}
      posting={postingOf(r.slot.shulId, r.date)}
      kind={kindOfShul(r.slot)}
      checkedAt={checkedOf(r.slot)}
      href={hrefOf(r)}
      onHover={onHoverShul}
      minutesAway={r.date === days[0] ? r.slot.minutes - schedule.nowMinutes : null}
    />
  )
  const heading2 = 'mt-4 mb-1 text-[0.9375rem] font-bold text-slate-900'

  return (
    <div data-testid="minyanim-view">
      {/* The switch heads the view, and nothing beside it: no count of
          what's left (the user, Nov 11: "we don't need to say how many
          minyanim left today"). The rows say it. */}
      {heading && <ListHeading count={rows.length} total={rows.length} lead={heading} filters={filters} mapHref={mapHref} />}
      {/* How many the list shows, with Filters beside it (Oct 15): today,
          what's still ahead; Earlier today is folded away and not counted. */}
      {!heading && <div className="mt-2">
        <ListHeading
          count={rows.length}
          total={rows.length}
          units={['minyan', 'minyanim']}
          suffix={index === null ? 'from now' : undefined}
          filters={filters}
          mapHref={mapHref}
        />
      </div>}
      {onShowing && <Showing count={rows.length + tomorrowRows.length} onShowing={onShowing} />}

      {/* No box and no day pills (board M4, Dec 14): the rows sit on the
          page as every category's list does, and a day is picked in
          Filters. */}
      <div className="mt-1" data-testid="minyanim-box">
        {past.length > 0 && (
          <div>
            <button type="button" onClick={() => setEarlier((v) => !v)} aria-expanded={earlier} className="flex min-h-11 w-full cursor-pointer items-center gap-1 text-[0.875rem] font-bold text-ink">
              Earlier today · {past.length}
              <ChevronRightIcon className={`h-4 w-4 transition-transform ${earlier ? '-rotate-90' : 'rotate-90'}`} />
            </button>
            {earlier && (
              <ul className="divide-y divide-slate-100 opacity-60" data-testid="minyanim-earlier">
                {past.map((slot, i) => row({ slot, date: day }, `p:${slot.shulId}:${slot.tefillah}:${slot.minutes}:${i}`))}
              </ul>
            )}
          </div>
        )}
        {dayHeading && <h3 className={heading2} data-testid="minyanim-day">{dayHeading}</h3>}
        {(rows.length === 0 || named?.length === 0) && (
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
        {/* Adding a minyan where the minyanim are, as the list's last row
            (the user's note 2): on the day being looked at. */}
        {canAdd && (
          <button type="button" onClick={() => setAdding(true)} className="flex min-h-12 w-full cursor-pointer items-center gap-3 border-t border-slate-100 py-2.5 text-left hover:bg-slate-50" data-testid="add-minyan">
            <span className="flex w-[4.75rem] shrink-0 text-ink" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" className="h-[18px] w-[18px]">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </span>
            <span className="text-[0.9375rem] font-bold text-ink">{addLabel}</span>
          </button>
        )}
      </div>
      {canAdd && adding && (
        <AddMinyanSheet
          isOpen
          onClose={() => setAdding(false)}
          shuls={items}
          day={day}
          shulId={oneShul}
          tefillah={sought?.named && (asked?.length === 1 || (asked?.length === 2 && asked.includes('mincha_maariv'))) ? asked?.find((t) => t !== 'mincha_maariv') : undefined}
          shulText={shulText}
        />
      )}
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
function Showing({ count, onShowing }: { count: number; onShowing: (count: number) => void }) {
  useEffect(() => onShowing(count), [count, onShowing])
  return null
}

/** One minyan, time first (board M, A rows, Dec 14): the time and, within
 *  the hour, how soon; the shul and how far; the tefillah. A third line
 *  only when something is wrong with the time: nobody has confirmed it,
 *  or a Yom Tov's times aren't posted. A usual time someone checked says
 *  nothing (its date is in the listing), and this week's times say so in
 *  green. The shul's denomination beside the tefillah; no notes, which
 *  are on the minyan's own page (the user, Dec 14: "too noisy for a
 *  row"). Also a hotel's
 *  minyanim within a walk (WalkList) and the search screen's. */
export function MinyanRow({
  slot,
  far,
  kind = '',
  posting,
  checkedAt,
  href,
  onHover,
  minutesAway = null,
}: {
  slot: MinyanSlot
  far: string | null
  kind?: string
  posting: DayPosting
  /** When its usual time was last checked (usualCheckedAt): a usual time
   *  never checked says "Times not confirmed by anyone yet". */
  checkedAt?: string
  href: string | null
  onHover?: (shulId: string | null) => void
  /** Minutes from now, for today's: "in 12 min" within the hour. */
  minutesAway?: number | null
}) {
  const posted = posting.kind === 'schedule' ? (posting.thisWeek ? 'this week’s times' : `${posting.name.replace(/\s+\d{4}$/, '')} times`) : null
  const note = posting.kind === 'not-posted' ? `Regular times · ${posting.festival} not posted` : posting.kind === 'regular' && !checkedAt ? 'Times not confirmed by anyone yet' : null
  const soon = minutesAway != null && minutesAway >= 0 && minutesAway <= 60 ? (minutesAway === 0 ? 'now' : `in ${minutesAway} min`) : null
  const body = (
    <>
      <span className="w-[4.75rem] shrink-0">
        <span className="block text-[1.0625rem] font-extrabold leading-snug text-slate-900">{clockTime(slot.minutes)}</span>
        {soon && <span className="block text-[0.8125rem] font-bold text-green-700" data-testid="minyan-soon">{soon}</span>}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate text-[1.0625rem] font-semibold text-slate-900">{slot.shulName}</span>
          {far && <span className="shrink-0 whitespace-nowrap text-[0.875rem] text-slate-500">{far}</span>}
        </span>
        <span className="block text-[0.9375rem] text-slate-600">
          {TEFILLAH_LABELS[slot.tefillah]}
          {kind ? ` · ${kind}` : ''}
          {posted && (
            <>
              {' · '}
              <span className="font-semibold text-green-700" data-testid="minyan-whose">{posted}</span>
            </>
          )}
          {/* Only runs when enough sign up (Oct 16): said before anyone
              walks over. Where to sign up is in the listing it opens. */}
          {slot.signUp && <SignUpMark className="ml-1.5 align-[1px]" />}
        </span>
        {note && (
          <span className={`block text-[0.9375rem] ${posting.kind === 'not-posted' ? 'font-semibold text-caution' : 'text-slate-500'}`} data-testid="minyan-whose">
            {note}
          </span>
        )}
      </span>
    </>
  )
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
