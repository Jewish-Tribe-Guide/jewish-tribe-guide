'use client'

import type { ReactNode } from 'react'

import { useEffect, useRef, useState } from 'react'
import type { Tefillah } from '@/lib/davening'
import Link from 'next/link'
import type { DirectoryResource } from '@/types'
import { routes } from '@/lib/routes'
import { listingSlug } from '@/lib/listingSlug'
import { useActiveCommunity, useCommunityTimezone } from '@/lib/communityContext'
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
import { shortDate } from './listingParts'
import { usualCheckedAt } from '@/lib/usualChecked'
import { CHOSEN } from '@/lib/chosen'
import { useSheetInAddress } from './useSheetInAddress'

// Loaded when a schedule is being added, not with the page (Nov 22).
const AddScheduleBox = dynamic(() => import('./AddScheduleBox'), { loading: () => null })

// Loaded when Add a minyan is opened, not with the page (Nov 22).
const AddMinyanSheet = dynamic(() => import('./AddMinyanSheet'), { loading: () => null })

// ── The Synagogues page's Minyanim view (step 4, agreed Oct 1) ───────────────
// The same page's shuls, as every minyan by time, for a day picked from the
// week ahead: "Today · Chol HaMoed", "Fri · Hoshana Rabbah", "Shabbos ·
// Shemini Atzeres". Each minyan with its shul, how far, and whose times they are: the shul's own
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

/** A day's pill: its name ("Today", "Fri", "Shabbos"), and a Yom Tov's or
 *  Chol HaMoed's name when it has one. A plain date is only the pill's
 *  hover title: within one week the day says which (board D1, Nov 11). */
function tabLabel(d: DateFacts, i: number): { day: string; name: string | null; date: string } {
  const day = i === 0 ? 'Today' : d.weekday === 'sat' ? 'Shabbos' : dayLabel(d.weekday).slice(0, 3)
  return { day, name: d.name ?? null, date: dateText(d.date) }
}

export default function MinyanimView({
  items,
  categoryId,
  initialDay,
  onHoverShul,
  search = '',
  canAdd = false,
  shulText = () => '',
  namedShuls,
  onDayChange,
  tefillos = null,
  withinMiles = null,
  filters,
  onShowing,
  kindOf = () => '',
  heading,
  mapHref,
}: {
  items: readonly DirectoryResource[]
  categoryId: string
  initialDay?: string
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
  /** A day tapped (its weekday; null for today), for the address: a shul
   *  opened from the list is a page of its own, and Back to the list came
   *  back on today, wherever the visitor had been (the user's note 10,
   *  Oct 10: Back "seems to get stuck"). */
  onDayChange?: (weekday: string | null) => void
  /** Tefillah, from the Filters sheet (minyanimFilters.ts): only these. */
  tefillos?: readonly Tefillah[] | null
  /** How far, from the Filters sheet: only shuls this close. */
  withinMiles?: number | null
  /** The heading's Filters: the page's sheet, with Tefillah and How far
   *  added while this view is open (Oct 15). */
  filters?: { active: number; onOpen: () => void }
  /** How many minyanim the list shows, for the sheet's "Show 7 minyanim". */
  onShowing?: (count: number) => void
  /** A shul's denomination, said on each of its minyanim (Oct 15: the
   *  list no longer groups shuls by it). */
  kindOf?: (item: DirectoryResource) => string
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
  // A day tapped wins over a day typed until the search changes again.
  const [picked, setPicked] = useState<{ index: number; search: string } | null>(null)
  const [earlier, setEarlier] = useState(false)
  const [notPostedOpen, setNotPostedOpen] = useState(false)
  // In the address (?sheet=add-minyan): Back closes it (the user, Dec 14).
  const { open: adding, setOpen: setAdding } = useSheetInAddress('add-minyan')
  const [addingTimes, setAddingTimes] = useState<string | null>(null)
  const [sentTimes, setSentTimes] = useState<string[]>([])
  const sought = readMinyanimSearch(search)
  if (!schedule) return <div aria-hidden="true" className="h-40 animate-pulse rounded-xl bg-slate-100" />

  const days = schedule.week.slice(0, DAYS_SHOWN)
  // Arriving from a link for a weekday ("?day=fri"): that day.
  const fromLink = initialDay ? days.findIndex((d) => initialDay.split(',').includes(d.weekday)) : -1
  const typedDay = dayIndexFor(sought?.when ?? null, days)
  const index = picked && (picked.search === search || typedDay < 0) ? picked.index : typedDay >= 0 ? typedDay : fromLink >= 0 ? fromLink : 0
  const day = days[index]
  const byId = new Map(items.map((i) => [i.id, i]))
  // The shuls the search names ("mekor", "orthodox"), or all of them.
  const named = namedShuls !== undefined ? namedShuls : sought?.terms.length ? items.filter((i) => shulMatches(i, sought.terms, shulText(i))) : null
  const namedIds = named ? new Set(named.map((i) => i.id)) : null
  // Each minyan opens its shul's own page, on that minyan (TappedMinyan);
  // back returns here (?davening=1).
  const hrefOf = (s: MinyanSlot) => {
    const item = s.shulId ? byId.get(s.shulId) : undefined
    if (!item) return null
    const page = routes.listing(community.slug, categoryId, listingSlug(item))
    return s.minyanId ? `${page}?minyan=${encodeURIComponent(tappedMinyanParam(s.minyanId, day.date, s.minutes))}` : page
  }
  const postingOf = (id: string | undefined): DayPosting => (id && schedule.posting[id]?.[day.date]) || { kind: 'regular' }
  const shulRows = new Map(schedule.shuls.map((s) => [s.id, s.minyanim]))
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
  const slots = minyanimOn(schedule.shuls, dayKeysFor(day), schedule.season, schedule.anchors)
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
  // On a Yom Tov, regular times nobody has posted for are folded away.
  const folded = day.yomTov ? slots.filter((s) => postingOf(s.shulId).kind === 'not-posted') : []
  const listed = slots.filter((s) => !folded.includes(s))
  const isToday = index === 0
  const upcoming = isToday ? listed.filter((s) => s.minutes >= schedule.nowMinutes) : listed
  const past = isToday ? listed.filter((s) => s.minutes < schedule.nowMinutes) : []
  const notPostedShuls = [...new Set(folded.map((s) => s.shulName))]
  const notPostedIds = [...new Set(folded.map((s) => s.shulId).filter((id): id is string => !!id))]

  const festival = day.festival
  const postedCount = festival ? new Set(slots.filter((s) => postingOf(s.shulId).kind === 'schedule').map((s) => s.shulId)).size : 0
  const shulCount = schedule.shuls.length
  const next = upcoming[0]
  // "Mincha on Friday"; "Minyanim Shabbos morning" when a part of the day
  // was typed, which says it better than "Shacharis & Shabbos Mussaf".
  const partOfDay = sought && !sought.named && sought.when?.tefillos ? sought.when.label : null
  const dayWord = partOfDay ?? (isToday ? 'today' : `on ${tabLabel(day, index).day === 'Shabbos' ? 'Shabbos' : dayLabel(day.weekday)}`)
  const label = sought?.named ? tefillosLabel(asked) : 'Minyanim'
  const lead = partOfDay && !sought?.named ? partOfDay[0].toUpperCase() + partOfDay.slice(1) : `${label} ${dayWord}`
  // A minyan that only runs when enough sign up says so where it's named.
  const far = (s: MinyanSlot) => [howFar(byId.get(s.shulId ?? '')), s.signUp ? SIGN_UP_MARK.toLowerCase() : null].filter(Boolean).join(', ') || null
  const kindOfShul = (s: MinyanSlot) => {
    const shul = byId.get(s.shulId ?? '')
    return shul ? kindOf(shul) : ''
  }
  // A search answers what it asked: "Mincha on Friday: first 6:23 PM at…".
  const searchedAnswer = !sought
    ? null
    : named && named.length === 0
      ? `No shul in the guide matches “${search.trim()}”.`
      : next
        ? sought.nearMe
          ? `${lead}, nearest first: ${next.shulName}${far(next) ? `, ${far(next)}` : ''}, at ${clockTime(next.minutes)}${whose(postingOf(next.shulId), true)}.${upcoming.length > 1 ? ` ${upcoming.length - 1} more.` : ''}`
          : `${lead}: first ${clockTime(next.minutes)} at ${next.shulName}${far(next) ? `, ${far(next)}` : ''}${whose(postingOf(next.shulId), true)}.${upcoming.length > 1 ? ` ${upcoming.length - 1} more.` : ''}`
        : notPostedShuls.length
          ? `No shul has posted ${day.name ?? festival} times yet. The regular times of ${notPostedShuls.length} ${notPostedShuls.length === 1 ? 'shul are' : 'shuls are'} below, and may not apply.`
          : isToday && past.length
            ? `No more ${label === 'Minyanim' ? 'minyanim' : label} today.`
            : `No ${label === 'Minyanim' ? 'minyanim' : label} listed ${dayWord}.`
  // The one shul the search named, for adding a minyan to it.
  const oneShul = named?.length === 1 ? named[0].id : undefined
  const addLabel = `Add ${sought?.named ? `a ${label}` : 'a minyan'} on ${tabLabel(day, index).day === 'Today' ? dayLabel(day.weekday).slice(0, 3) : tabLabel(day, index).day}${day.name ? ` · ${day.name}` : ''}`
  const answer = searchedAnswer ?? (next
    ? `${isToday ? 'Next' : `First on ${tabLabel(day, index).day === 'Shabbos' ? 'Shabbos' : dayLabel(day.weekday)}`}: ${TEFILLAH_LABELS[next.tefillah]} ${clockTime(next.minutes)} at ${next.shulName}${howFar(byId.get(next.shulId ?? '')) ? `, ${howFar(byId.get(next.shulId ?? ''))}` : ''}${whose(postingOf(next.shulId), true)}.`
    : notPostedShuls.length
      ? `No shul has posted ${day.name ?? festival} times yet. The regular times of ${notPostedShuls.length} ${notPostedShuls.length === 1 ? 'shul are' : 'shuls are'} below, and may not apply.`
      : isToday && past.length
        ? 'Nothing more today.'
        : 'Nothing listed for this day.')

  return (
    <div data-testid="minyanim-view">
      {/* The switch heads the view, and nothing beside it: no count of
          what's left (the user, Nov 11: "we don't need to say how many
          minyanim left today"). The rows say it. */}
      {heading && <ListHeading count={upcoming.length} total={upcoming.length} lead={heading} filters={filters} mapHref={mapHref} />}
      {/* How many the list shows, with Filters beside it (Oct 15): today,
          what's still ahead; Earlier today is folded away and not counted. */}
      {!heading && <div className="mt-2">
        <ListHeading
          count={upcoming.length}
          total={upcoming.length}
          units={['minyan', 'minyanim']}
          // Another day needn't say which: its tab is picked just above
          // (the user, Oct 15).
          suffix={isToday ? 'left today' : undefined}
          filters={filters}
          mapHref={mapHref}
        />
      </div>}
      {onShowing && <Showing count={upcoming.length} onShowing={onShowing} />}

      {/* One white box, a timetable, as a place's times are (the user, Oct
          16), with the days as small pills across its top (board D1, the
          user, Nov 11: "the small pills and how it's part of the box"). */}
      <div className={`mt-2 ${BOX}`} data-testid="minyanim-box">
        <DayTabs
          days={days}
          index={index}
          onPick={(i) => {
            setPicked({ index: i, search })
            onDayChange?.(i === 0 ? null : days[i].weekday)
          }}
        />
        {(upcoming.length === 0 || named?.length === 0) && (
          <div className="border-t border-slate-100 bg-primary/[0.07] px-4 py-3" data-testid="minyanim-answer">
            <p className="text-[0.90625rem] font-semibold leading-snug text-slate-900">{answer}</p>
          </div>
        )}
        {festival && (
          <p className="border-t border-slate-100 px-4 py-2.5 text-[0.84375rem] leading-snug text-slate-600">
            {day.name ?? festival}. <b>{postedCount} of {shulCount} shuls</b> have posted {festival} times
            {day.yomTov ? '.' : '; the rest show their regular times, marked.'}
          </p>
        )}

        {(upcoming.length > 0 || canAdd) && (
        <ul className="divide-y divide-slate-100 border-t border-slate-100" data-testid="minyanim-rows">
          {upcoming.map((s, i) => (
            <MinyanRow key={`${s.shulId}:${s.tefillah}:${s.minutes}:${i}`} slot={s} far={howFar(byId.get(s.shulId ?? ''))} kind={kindOfShul(s)} posting={postingOf(s.shulId)} checkedAt={checkedOf(s)} href={hrefOf(s)} onHover={onHoverShul} inset />
          ))}
          {/* Adding a minyan where the minyanim are, as the list's last row
              (the user's note 2): on the day being looked at. */}
          {canAdd && (
            <li>
              <button type="button" onClick={() => setAdding(true)} className="flex min-h-12 w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50" data-testid="add-minyan">
                <span className="flex w-[4.5rem] shrink-0 text-ink" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" className="h-[18px] w-[18px]">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </span>
                <span className="text-[0.9375rem] font-bold text-ink">{addLabel}</span>
              </button>
            </li>
          )}
        </ul>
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
      {past.length > 0 && (
        <div className="mt-1">
          <button type="button" onClick={() => setEarlier((v) => !v)} aria-expanded={earlier} className="flex min-h-11 w-full cursor-pointer items-center gap-1 text-[0.875rem] font-bold text-ink">
            Earlier today · {past.length}
            <ChevronRightIcon className={`h-4 w-4 transition-transform ${earlier ? '-rotate-90' : 'rotate-90'}`} />
          </button>
          {earlier && (
            <ul className={`divide-y divide-slate-100 ${BOX} opacity-60`}>
              {past.map((s, i) => (
                <MinyanRow key={`p:${s.shulId}:${s.tefillah}:${s.minutes}:${i}`} slot={s} far={howFar(byId.get(s.shulId ?? ''))} kind={kindOfShul(s)} posting={postingOf(s.shulId)} checkedAt={checkedOf(s)} href={hrefOf(s)} onHover={onHoverShul} inset />
              ))}
            </ul>
          )}
        </div>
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
              {folded.map((s, i) => (
                <MinyanRow key={`n:${s.shulId}:${s.tefillah}:${s.minutes}:${i}`} slot={s} far={howFar(byId.get(s.shulId ?? ''))} kind={kindOfShul(s)} posting={postingOf(s.shulId)} checkedAt={checkedOf(s)} href={hrefOf(s)} onHover={onHoverShul} />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

/** ", its Sukkos times", or ", regular times · Sukkos not posted". A week
 *  the shul sent out is "This week's times"; anything else under a row is
 *  "Usual time · last checked Oct 12", so a time nobody has sent for this
 *  week doesn't look like one (the user, Oct 23: "Trust is our biggest
 *  thing"). */
function whose(p: DayPosting, inSentence = false, checked?: { at: string; timezone: string }): string {
  if (p.kind === 'schedule' && p.thisWeek) return inSentence ? ', its times for this week' : 'This week’s times'
  if (p.kind === 'schedule') return inSentence ? `, its ${p.name.replace(/\s+\d{4}$/, '')} times` : `${p.name.replace(/\s+\d{4}$/, '')} times`
  if (p.kind === 'not-posted') return inSentence ? `, regular times (${p.festival} not posted)` : `Regular times · ${p.festival} not posted`
  if (inSentence) return ''
  return checked ? `Usual time · last checked ${shortDate(checked.at, checked.timezone)}` : 'Usual time'
}

/** Reports how many the list shows, after it changes: its own component,
 *  so the effect sits below the view's early return. */
function Showing({ count, onShowing }: { count: number; onShowing: (count: number) => void }) {
  useEffect(() => onShowing(count), [count, onShowing])
  return null
}

/** Minyanim by time's box: the days, then the rows. */
const BOX = 'overflow-hidden rounded-2xl bg-white ring-1 ring-slate-900/5'

/** One minyan: its time, its shul, the tefillah and how far. Also a
 *  hotel's minyanim within a walk (WalkList). */
export function MinyanRow({
  slot,
  far,
  kind,
  posting,
  checkedAt,
  href,
  onHover,
  inset = false,
}: {
  slot: MinyanSlot
  far: string | null
  /** The shul's denomination: "Orthodox". */
  kind: string
  posting: DayPosting
  /** When its usual time was last checked (usualCheckedAt): said under a
   *  row with no posting of its own. */
  checkedAt?: string
  href: string | null
  onHover?: (shulId: string | null) => void
  /** Padded in from the sides, in Minyanim by time's white box. A hotel's
   *  walk list has its card's own padding. */
  inset?: boolean
}) {
  const timezone = useCommunityTimezone()
  const tag = whose(posting, false, checkedAt ? { at: checkedAt, timezone } : undefined)
  const body = (
    <>
        <span className="w-[4.5rem] shrink-0 text-[1.03125rem] font-extrabold text-slate-900">{clockTime(slot.minutes)}</span>
        <span className="min-w-0">
          <span className="block truncate text-[0.9375rem] font-bold text-slate-900">{slot.shulName}</span>
          <span className="block text-[0.84375rem] text-slate-600">
            {TEFILLAH_LABELS[slot.tefillah]}
            {kind ? ` · ${kind}` : ''}
            {slot.notes ? ` · ${slot.notes}` : ''}
            {far ? ` · ${far}` : ''}
            {/* Only runs when enough sign up (Oct 16): said before anyone
                walks over. Where to sign up is in the listing it opens. */}
            {slot.signUp && <SignUpMark className="ml-1.5 align-[1px]" />}
          </span>
          {tag && (
            <span className={`mt-0.5 block text-[0.8125rem] ${posting.kind === 'schedule' ? 'font-semibold text-green-700' : posting.kind === 'not-posted' ? 'font-semibold text-caution' : 'text-slate-500'}`} data-testid="minyan-whose">
              {posting.kind === 'schedule' ? '✓ ' : posting.kind === 'not-posted' ? '⚠ ' : ''}
              {tag}
            </span>
          )}
        </span>
    </>
  )
  const row = `flex w-full gap-3 py-2.5 text-left hover:bg-slate-50 ${inset ? 'px-4' : ''}`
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

/** The week's days, on one line. A phone swipes it; desktop, where a mouse
 *  can't swipe, gets arrows at the ends while there's more to see. The
 *  day picked (or typed) is kept in view. */
function DayTabs({ days, index, onPick }: { days: readonly DateFacts[]; index: number; onPick: (i: number) => void }) {
  const row = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState({ left: false, right: false })
  const measure = () => {
    const el = row.current
    if (el) setMore({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 })
  }
  useEffect(() => {
    const el = row.current
    const tab = el?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (el && tab && (tab.offsetLeft < el.scrollLeft || tab.offsetLeft + tab.offsetWidth > el.scrollLeft + el.clientWidth)) {
      el.scrollTo?.({ left: tab.offsetLeft - 16, behavior: 'smooth' })
    }
    measure()
  }, [index])
  useEffect(() => {
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])
  const step = (dir: 1 | -1) => row.current?.scrollBy?.({ left: dir * 220, behavior: 'smooth' })
  const arrow = 'absolute inset-y-0 hidden w-10 px-1.5 cursor-pointer items-center text-primary desktop:flex'
  return (
    <div className="relative">
      <div ref={row} onScroll={measure} className="flex gap-1.5 overflow-x-auto px-3 py-2.5" style={{ scrollbarWidth: 'none' }} role="tablist" aria-label="Day">
        {days.map((d, i) => {
          const { day, name, date } = tabLabel(d, i)
          const on = i === index
          return (
            <button
              key={d.date}
              type="button"
              role="tab"
              aria-selected={on}
              title={date}
              onClick={() => onPick(i)}
              className={`shrink-0 cursor-pointer whitespace-nowrap rounded-full border px-2.5 py-1 text-[0.8125rem] font-semibold ${on ? `border-ink ${CHOSEN}` : 'border-slate-300 bg-white text-ink hover:bg-slate-50'}`}
            >
              {day}
              {name && <span className={`font-medium ${on ? 'text-white/80' : 'text-slate-500'}`}> · {name}</span>}
            </button>
          )
        })}
      </div>
      {more.left && (
        <button type="button" onClick={() => step(-1)} aria-label="Earlier days" className={`${arrow} left-0 justify-start bg-gradient-to-r from-white via-white/90 to-transparent`}>
          <ChevronRightIcon className="h-5 w-5 rotate-180" />
        </button>
      )}
      {more.right && (
        <button type="button" onClick={() => step(1)} aria-label="Later days" className={`${arrow} right-0 justify-end bg-gradient-to-l from-white via-white/90 to-transparent`}>
          <ChevronRightIcon className="h-5 w-5" />
        </button>
      )}
    </div>
  )
}
