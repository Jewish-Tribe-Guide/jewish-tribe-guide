'use client'

import type { ReactNode } from 'react'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Tefillah } from '@/lib/davening'
import Link from 'next/link'
import type { DirectoryResource } from '@/types'
import { routes } from '@/lib/routes'
import { listingSlug } from '@/lib/listingSlug'
import { useActiveCommunity, useCommunityTimezone } from '@/lib/communityContext'
import { minyanChecked } from '@/lib/rowChecked'
import { SOME_WEEKS_MARK, TEFILLAH_LABELS } from '@/lib/davening'
import { milesText } from '@/lib/geo'
import { dayAndMinutesInTimezone, dayLabel } from '@/lib/hours'
import { clockTime, minyanimOn, type MinyanSlot } from '@/lib/upcomingDavening'
import { dayKeysFor, useMinyanSchedule } from '@/lib/useMinyanSchedule'
import { COMMUNITY_SPOT } from '@/lib/useZmanAnchors'
import { dateText, type DateFacts, type DayPosting } from '@/lib/schedules'
import { asksToday, dayIndexFor, fromMinutes, readMinyanimSearch, shulMatches, tefillosLabel } from '@/lib/minyanimSearch'
import { hhmm, STARTED_GRACE_MIN } from '@/lib/goToTime'
import dynamic from 'next/dynamic'
import ListHeading from './ListHeading'
import GoToTime from './GoToTime'
import { pointerHover } from '@/lib/pointerHover'
import { GreyMark } from './DaveningCard'
import { OPENS_POPOVER } from './RowPopover'

// Loaded when a schedule is being added, not with the page (Nov 22).
const AddScheduleBox = dynamic(() => import('./AddScheduleBox'), { loading: () => null })

// ── The Synagogues page's Minyanim view (step 4, agreed Oct 1) ───────────────
// The same page's shuls, as every minyan by time, in one list across the
// week ahead (board F7, Dec 16): today from now, then tomorrow, then each
// day after under its own heading. The day tabs over the list are a quick
// way down it, as a showtimes app's date strip is, not a filter: a tab
// jumps to its day, and the underline follows the scroll. "From now ˅"
// beside them opens Go to (board F12), which moves the list to a time on
// the day being looked at. Nothing is hidden by either. What has passed
// today is gone, but for a minyan that began within ten minutes, marked
// "started 4 min ago": someone walking in late still can.
//
// Each minyan with its shul, how far, and whose times they are: the shul's
// own festival times, or its regular ones marked "Sukkos not posted". On a
// Yom Tov, shuls with nothing posted are folded into one note: their
// regular times are too likely wrong to list as if they applied.
//
// No sentence over the list (Oct 13, "search takes you to the page"): the
// first row, in time order, is the next minyan, and the home search says it
// on its line before anyone lands here. The sentence stays only to say why
// a list is empty: no shul by that name, nothing more today.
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
/** The person moving the page themselves: the list stops holding its place. */
const LET_GO = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const

/** One day of the list: its tab, its heading, its minyanim, and a Yom
 *  Tov's shuls that haven't posted. */
type Section = { date: DateFacts; tab: string; heading: string; rows: Listed[]; folded: MinyanSlot[] }

export default function MinyanimView({
  items,
  categoryId,
  chosenDay = null,
  chosenTime = null,
  onChooseDay,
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
  openMinyan = null,
  onOpenMinyan,
}: {
  items: readonly DirectoryResource[]
  categoryId: string
  /** The day tab tapped (its weekday, "fri"; "fri,sat" from an older
   *  link), in the address as `?day=`, so Back from a shul comes back to
   *  it; null for today. */
  chosenDay?: string | null
  /** The time gone to ("18:15"), in the address as `?at=`: the list opens
   *  there on the chosen day; null for now. */
  chosenTime?: string | null
  /** A day tab tapped: its weekday, or null for today. */
  onChooseDay?: (weekday: string | null) => void
  /** Go to: a time ("18:15") on the day being looked at, or null for now.
   *  Without it, no From control. */
  onChooseTime?: (time: string | null, weekday: string | null) => void
  /** The shul's denomination for a row ("Orthodox"), as its own row says it. */
  kindOf?: (item: DirectoryResource) => string
  /** A row hovered (its shul's id) or left (null): lights the shul's pin on
   *  the map beside the list, as a shul's own row does. */
  onHoverShul?: (shulId: string | null) => void
  /** What's typed in the tab's search ("mincha", "shabbos", "mekor"): it
   *  narrows the minyanim, and a day typed goes to that day (the user's
   *  note 4, agreed Oct 2; see minyanimSearch.ts). */
  search?: string
  /** Whether minyanim can be added here: "Add their times" for a shul that
   *  hasn't posted. */
  canAdd?: boolean
  /** A shul's pick-list values ("Orthodox (Ashkenazi)"): searched. */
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
  /** The minyan whose day sheet is open (minyanSheetKey), from the
   *  address: its row is shaded. */
  openMinyan?: string | null
  /** A minyan tapped (board "Tapping a minyan on the board", Dec 16): its
   *  day at its shul opens in a sheet over the board, or in the map's
   *  place beside it on a computer (BoardMinyanSheet). Without it, a row
   *  opens its shul's page. */
  onOpenMinyan?: (key: string) => void
}) {
  const schedule = useMinyanSchedule(null, items)
  const { community } = useActiveCommunity()
  const sought = readMinyanimSearch(search)
  const bar = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  // A tab tapped holds the underline until its scroll ends, so it doesn't
  // run through the days between.
  const held = useRef<number | null>(null)
  // The bar sticks under the site's header, which stays put on a phone
  // too (Dec 11), so at its height; where the bar ends is the sections'
  // and rows' scroll margin.
  const [barTop, setBarTop] = useState(0)
  const [barEnd, setBarEnd] = useState(52)
  // The row last tapped stays lightly shaded once its sheet closes, so
  // the eye finds its place on the board again.
  // One opened from the address (a reload, Forward) counts as tapped too:
  // without it, Back after a reload left no row shaded. Set during
  // render, React's way to follow a prop, not in an effect.
  const [lastTapped, setLastTapped] = useState<string | null>(openMinyan)
  if (openMinyan && openMinyan !== lastTapped) setLastTapped(openMinyan)
  const shaded = openMinyan ?? lastTapped

  const ready = !!schedule
  // The underline follows the scroll: the last day whose top has reached
  // the bar's bottom.
  useEffect(() => {
    if (!ready) return
    const follow = () => {
      // Nothing laid out yet (or no layout at all): nothing to follow.
      if (!bar.current?.offsetHeight || !list.current) return
      const end = bar.current.getBoundingClientRect().bottom + 2
      const days = [...list.current.querySelectorAll<HTMLElement>('[data-section]')]
      let at = 0
      days.forEach((d, i) => {
        if (d.getBoundingClientRect().top <= end) at = i
      })
      if (held.current !== null) return
      setActive(at)
    }
    const ended = () => {
      held.current = null
      follow()
    }
    document.addEventListener('scroll', follow, { capture: true, passive: true })
    document.addEventListener('scrollend', ended, { capture: true })
    follow()
    return () => {
      document.removeEventListener('scroll', follow, { capture: true })
      document.removeEventListener('scrollend', ended, { capture: true })
    }
  }, [ready])
  useLayoutEffect(() => {
    const measure = () => {
      if (!bar.current) return
      const header = document.querySelector<HTMLElement>('[data-site-header]')
      const top = header && getComputedStyle(header).position === 'sticky' ? header.offsetHeight : 0
      setBarTop(top)
      setBarEnd(top + bar.current.offsetHeight)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(measure)
    const header = document.querySelector('[data-site-header]')
    if (header) watch.observe(header)
    if (bar.current) watch.observe(bar.current)
    return () => watch.disconnect()
  }, [ready])
  // The tab underlined stays in sight in the strip.
  useEffect(() => {
    const tab = strip.current?.querySelectorAll<HTMLElement>('[data-day-tab]')[active]
    const s = strip.current
    if (!tab || !s) return
    if (tab.offsetLeft < s.scrollLeft || tab.offsetLeft + tab.offsetWidth > s.scrollLeft + s.clientWidth - 32) {
      s.scrollTo?.({ left: Math.max(0, tab.offsetLeft - 16), behavior: 'smooth' })
    }
  }, [active])

  const days = schedule ? schedule.week.slice(0, DAYS_SHOWN) : []
  // The day the list is sent to: a tab tapped, else a day typed ("mincha
  // friday"), else today.
  const chosen = chosenDay ? days.findIndex((d) => chosenDay.split(',').includes(d.weekday)) : -1
  const typedDay = dayIndexFor(sought?.when ?? null, days)
  const viewed = chosen >= 0 ? chosen : typedDay >= 0 ? typedDay : 0
  const from = schedule ? fromMinutes(chosenTime, sought, schedule.nowMinutes) : null
  // Opening, or a day or time newly asked for: go there.
  const goKey = `${viewed}:${from}`
  useEffect(() => {
    if (!ready || !list.current) return
    if (viewed === 0 && from === null) return
    const day = list.current.querySelector<HTMLElement>(`[data-section="${days[viewed]?.date}"]`)
    const row = from === null ? null : [...(day?.querySelectorAll<HTMLElement>('[data-minutes]') ?? [])].find((r) => Number(r.dataset.minutes) >= from)
    const target = row ?? day
    if (!target) return
    const index = [...list.current.querySelectorAll('[data-section]')].indexOf(day!)
    const land = () => {
      held.current = index
      setActive(Math.max(0, index))
      target.scrollIntoView?.({ block: 'start' })
      held.current = null
    }
    land()
    // Rows still arriving above it push it down, and the browser keeps
    // the place only roughly (Dec 16: about 140px short on a computer,
    // under Monday). Keep it there while the list settles, until the
    // person scrolls or taps themselves.
    if (typeof ResizeObserver === 'undefined') return
    const settle = new ResizeObserver(land)
    settle.observe(list.current)
    const stop = () => {
      settle.disconnect()
      clearTimeout(timer)
      for (const e of LET_GO) window.removeEventListener(e, stop, true)
    }
    const timer = setTimeout(stop, 3000)
    for (const e of LET_GO) window.addEventListener(e, stop, { capture: true, passive: true })
    return stop
    // eslint-disable-next-line react-hooks/exhaustive-deps -- goKey says when
  }, [ready, goKey])

  if (!schedule) return <div aria-hidden="true" className="h-40 animate-pulse rounded-xl bg-slate-100" />

  const now = schedule.nowMinutes
  const byId = new Map(items.map((i) => [i.id, i]))
  // The shuls the search names ("mekor", "orthodox"), or all of them.
  const named = namedShuls !== undefined ? namedShuls : sought?.terms.length ? items.filter((i) => shulMatches(i, sought.terms, shulText(i))) : null
  const namedIds = named ? new Set(named.map((i) => i.id)) : null
  // A minyan opens its day at its shul in a sheet (onOpenMinyan); with
  // nowhere to open one, its shul's own page. Back returns here
  // (?davening=1).
  const hrefOf = ({ slot: s }: Listed) => {
    const item = s.shulId ? byId.get(s.shulId) : undefined
    return item ? routes.listing(community.slug, categoryId, listingSlug(item)) : null
  }
  const keyOf = ({ slot: s, date }: Listed) => (s.shulId && s.minyanId ? minyanSheetKey(s.shulId, s.minyanId, date.date) : null)
  const postingOf = (id: string | undefined, on: DateFacts): DayPosting => (id && schedule.posting[id]?.[on.date]) || { kind: 'regular' }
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

  // Today from ten minutes ago; Go to on today, from as early as it asks.
  const todayFrom = viewed === 0 && from !== null ? Math.min(from, now - STARTED_GRACE_MIN) : now - STARTED_GRACE_MIN
  // "Tonight", "today": today alone.
  const shown = asksToday(search) ? days.slice(0, 1) : days
  const sections: Section[] = []
  shown.forEach((d, i) => {
    const all = minyanimFor(d)
    const rows = all.filter((s) => !unposted(d)(s) && (i > 0 || s.minutes >= todayFrom)).map((slot) => ({ slot, date: d }))
    const folded = all.filter(unposted(d))
    // Friday night is Friday's, as a calendar has it; the Shabbos tab is
    // Shabbos day (the user, Dec 16). A shul's own page keeps its whole
    // Shabbos box, Friday night to Havdalah.
    if (rows.length === 0 && folded.length === 0) return
    const tab = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.weekday === 'sat' ? 'Shabbos' : dayLabel(d.weekday).slice(0, 3)
    const dayHeading = `${tab} · ${dateText(d.date)}${d.name ? ` · ${d.name}` : ''}`
    sections.push({ date: d, tab, heading: dayHeading, rows, folded })
  })
  const count = sections.reduce((n, s) => n + s.rows.length, 0)

  // Only an empty list says why: no shul by that name, nothing left.
  const label = sought?.named ? tefillosLabel(asked) : 'Minyanim'
  const lower = label === 'Minyanim' ? 'minyanim' : label
  const answer =
    named && named.length === 0
      ? `No shul in the guide matches “${search.trim()}”.`
      : sections.length > 0
        ? null
        : shown.length === 1
          ? `No more ${lower} today.`
          : `No ${lower} listed this week.`
  const sunset = schedule.anchors[COMMUNITY_SPOT]
  // Go to's Evening is set from today's sunset (goToTime.ts).
  const sunsetMinutes = sunset?.sunsetIso && sunset.timezone ? dayAndMinutesInTimezone(Date.parse(sunset.sunsetIso), sunset.timezone).minutes : null

  const row = (r: Listed, key: string) => {
    const today = r.date === days[0]
    const sheet = onOpenMinyan ? keyOf(r) : null
    return (
      <MinyanRow
        key={key}
        tile
        slot={r.slot}
        far={howFar(byId.get(r.slot.shulId ?? ''))}
        posting={postingOf(r.slot.shulId, r.date)}
        shul={byId.get(r.slot.shulId ?? '')}
        now={schedule.now}
        kind={kindOfShul(r.slot)}
        href={sheet ? null : hrefOf(r)}
        onOpen={
          sheet
            ? () => {
                setLastTapped(sheet)
                onOpenMinyan!(sheet)
              }
            : undefined
        }
        on={!!sheet && sheet === shaded}
        marks
        onHover={onHoverShul}
        minutesAway={today ? r.slot.minutes - now : null}
        minutes={r.slot.minutes}
        gone={today && r.slot.minutes < now - STARTED_GRACE_MIN}
      />
    )
  }
  const goToDay = (i: number) => {
    const el = list.current?.querySelectorAll<HTMLElement>('[data-section]')[i]
    held.current = i
    setActive(i)
    el?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
    // No scrollend (an older Safari): let go once it has had time.
    setTimeout(() => {
      if (held.current === i) held.current = null
    }, 1200)
    const weekday = sections[i]?.date === days[0] ? null : (sections[i]?.date.weekday ?? null)
    onChooseDay?.(weekday)
  }
  const activeDate = sections[active]?.date
  const go = (minutes: number | null) => {
    const weekday = !activeDate || activeDate === days[0] ? null : activeDate.weekday
    onChooseTime?.(minutes === null ? null : hhmm(minutes), minutes === null ? null : weekday)
    // Now again, on the day already shown: back to the top of the list.
    if (minutes === null) {
      held.current = 0
      setActive(0)
      list.current?.querySelector<HTMLElement>('[data-section]')?.scrollIntoView?.({ block: 'start' })
      held.current = null
    }
  }

  return (
    <div data-testid="minyanim-view">
      {/* The switch heads the view, and nothing beside it: no count of
          what's left (the user, Nov 11: "we don't need to say how many
          minyanim left today"). The rows say it. */}
      {heading && <ListHeading count={count} total={count} lead={heading} filters={filters} mapHref={mapHref} />}
      {!heading && (
        <div className="mt-2">
          <ListHeading count={count} total={count} units={['minyan', 'minyanim']} filters={filters} mapHref={mapHref} />
        </div>
      )}
      {onShowing && <Showing count={count} onShowing={onShowing} />}

      {/* The days and From now (board F7): plain words, today's bold and
          underlined, a fade where the strip runs on. It stays at the top
          while the list scrolls under it. */}
      {(sections.length > 0 || onChooseTime) && (
        <div ref={bar} style={{ top: barTop }} className="sticky z-10 flex items-center border-b border-slate-200 bg-surface" data-testid="minyanim-days">
          <div className="relative min-w-0 flex-1">
            <div ref={strip} role="group" aria-label="Days" className="flex gap-5 overflow-x-auto overflow-y-hidden pr-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {sections.map((s, i) => (
                <button
                  key={s.date.date}
                  type="button"
                  data-day-tab
                  aria-current={i === active ? 'true' : undefined}
                  onClick={() => goToDay(i)}
                  className={`min-h-11 shrink-0 cursor-pointer whitespace-nowrap border-b-[3px] text-[0.9375rem] ${i === active ? 'border-ink font-bold text-ink' : 'border-transparent font-medium text-muted'}`}
                >
                  {s.tab}
                </button>
              ))}
            </div>
            <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-surface to-transparent" />
          </div>
          {onChooseTime && (
            <>
              <span aria-hidden="true" className="h-5 w-px shrink-0 bg-slate-300" />
              <GoToTime from={from} nowMinutes={now} sunsetMinutes={sunsetMinutes} onGo={go} />
            </>
          )}
        </div>
      )}

      <div ref={list} className="mt-1" data-testid="minyanim-box" style={{ ['--bar-end' as string]: `${barEnd}px` }}>
        {answer && <p className="py-2 text-[0.90625rem] font-semibold leading-snug text-slate-900" data-testid="minyanim-answer">{answer}</p>}
        {named?.length !== 0 &&
          sections.map((s, i) => (
            <section key={s.date.date} data-section={s.date.date} className="scroll-mt-(--bar-end)" data-testid={i === 0 && s.date === days[0] ? 'minyanim-today' : 'minyanim-day'}>
              <h3 className="mt-4 mb-1 text-[0.9375rem] font-bold text-slate-900" data-testid="minyanim-day-heading">{s.heading}</h3>
              {s.date.festival && (
                <FestivalLine date={s.date} posted={new Set(minyanimFor(s.date).filter((m) => postingOf(m.shulId, s.date).kind === 'schedule').map((m) => m.shulId)).size} shuls={schedule.shuls.length} />
              )}
              {s.rows.length > 0 && (
                <ul className="divide-y divide-slate-100" data-testid="minyanim-rows">
                  {s.rows.map((r, j) => row(r, `${r.date.date}:${r.slot.shulId}:${r.slot.tefillah}:${r.slot.minutes}:${j}`))}
                </ul>
              )}
              {s.folded.length > 0 && <NotPosted date={s.date} folded={s.folded} byId={byId} canAdd={canAdd} postingOf={postingOf} row={row} />}
            </section>
          ))}
      </div>
    </div>
  )
}

/** "Sukkos. 3 of 12 shuls have posted Sukkos times." over a festival's day. */
function FestivalLine({ date, posted, shuls }: { date: DateFacts; posted: number; shuls: number }) {
  return (
    <p className="py-1 text-[0.84375rem] leading-snug text-slate-600">
      {date.name ?? date.festival}. <b>{posted} of {shuls} shuls</b> have posted {date.festival} times
      {date.yomTov ? '.' : '; the rest show their regular times, marked.'}
    </p>
  )
}

/** A Yom Tov's shuls that haven't posted: one amber note under its day,
 *  their regular times folded in it, and (for those who can) a way to add
 *  theirs. */
function NotPosted({
  date,
  folded,
  byId,
  canAdd,
  postingOf,
  row,
}: {
  date: DateFacts
  folded: MinyanSlot[]
  byId: Map<string, DirectoryResource>
  canAdd: boolean
  postingOf: (id: string | undefined, on: DateFacts) => DayPosting
  row: (r: Listed, key: string) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [adding, setAdding] = useState<string | null>(null)
  const [sent, setSent] = useState<string[]>([])
  const names = [...new Set(folded.map((s) => s.shulName))]
  const ids = [...new Set(folded.map((s) => s.shulId).filter((id): id is string => !!id))]
  const festival = date.name ?? date.festival
  return (
    <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-3" data-testid="minyanim-not-posted">
      <p className="text-[0.875rem] font-bold text-caution">
        Not posted for {festival} · {names.length} {names.length === 1 ? 'shul' : 'shuls'}
      </p>
      {canAdd ? (
        <>
          <p className="mt-0.5 text-[0.8125rem] leading-snug text-amber-900">Their regular times may not apply. Have a shul’s message or flyer? Add it here.</p>
          <ul className="mt-1.5" data-testid="not-posted-shuls">
            {(open ? ids : ids.slice(0, 4)).map((id) => {
              const shul = byId.get(id)
              if (!shul) return null
              const festivalOf = postingOf(id, date)
              return (
                <li key={id} className="border-t border-amber-200 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-[0.875rem] text-amber-900">
                      <b className="text-slate-900">{shul.name}</b>
                      {howFar(shul) ? ` · ${howFar(shul)}` : ''}
                    </span>
                    {sent.includes(id) ? (
                      <span className="shrink-0 text-[0.8125rem] font-semibold text-emerald-700">✓ Sent</span>
                    ) : (
                      adding !== id && (
                        <button type="button" onClick={() => setAdding(id)} className="shrink-0 cursor-pointer text-[0.84375rem] font-bold text-ink hover:underline">
                          Add their times
                        </button>
                      )
                    )}
                  </div>
                  {adding === id && festivalOf.kind === 'not-posted' && (
                    <AddScheduleBox
                      item={shul}
                      festival={festivalOf.festival}
                      onSent={() => {
                        setSent((s) => [...s, id])
                        setAdding(null)
                      }}
                      onClose={() => setAdding(null)}
                    />
                  )}
                </li>
              )
            })}
          </ul>
        </>
      ) : (
        <p className="mt-0.5 text-[0.8125rem] leading-snug text-amber-900">
          Their regular times may not apply. {names.slice(0, 3).join(', ')}
          {names.length > 3 && !open ? `, +${names.length - 3}` : ''}
        </p>
      )}
      <button type="button" onClick={() => setOpen((v) => !v)} className="mt-1 cursor-pointer text-[0.84375rem] font-bold text-ink">
        {open ? 'Hide their regular times' : canAdd && ids.length > 4 ? `+${ids.length - 4} more shuls · their regular times` : 'Their regular times'}
      </button>
      {open && (
        <ul className="mt-1 divide-y divide-amber-200">
          {folded.map((slot, i) => row({ slot, date }, `n:${slot.shulId}:${slot.tefillah}:${slot.minutes}:${i}`))}
        </ul>
      )}
    </div>
  )
}

/** A minyan as a list shows it. */
type Listed = { slot: MinyanSlot; date: DateFacts }

/** A board minyan's day sheet in the address:
 *  ?sheet=minyan/<shul>_<minyan>_<date>. Not `~`, which the address keeps
 *  for its own use (stepAddress's owner mark) and encodeURIComponent
 *  leaves as it is: a reload or Forward lost the sheet. */
const keyPart = (p: string) => encodeURIComponent(p).replace(/[_~]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
const fromKeyPart = (p: string) => {
  try {
    return decodeURIComponent(p)
  } catch {
    return ''
  }
}
export const minyanSheetKey = (shulId: string, minyanId: string, date: string) => [shulId, minyanId, date].map(keyPart).join('_')
export function readMinyanSheetKey(key: string | null): { shulId: string; minyanId: string; date: string } | null {
  const [shulId, minyanId, date] = key?.split('_').map(fromKeyPart) ?? []
  return shulId && minyanId && /^\d{4}-\d{2}-\d{2}$/.test(date ?? '') ? { shulId, minyanId, date } : null
}


function Showing({ count, onShowing }: { count: number; onShowing: (count: number) => void }) {
  useEffect(() => onShowing(count), [count, onShowing])
  return null
}

/** One minyan, time first (board M, A rows, Dec 14): the time, the
 *  tefillah under it as a train board puts the line beside the time
 *  (Dec 15), and within the hour how soon; the shul and how far. A third line
 *  only when a Yom Tov's times aren't posted. Given its shul, a row ends
 *  "Checked <date>", quietly, as a place's row does (the user, Dec 24);
 *  until then a posted week's times said "this week's times" in green and
 *  a usual time said nothing. A festival's own schedule still says its
 *  name. The shul's denomination under the shul; no notes, which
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
  minutes,
  gone = false,
  tile = false,
  onOpen,
  on = false,
  marks = false,
  shul,
  now = null,
}: {
  slot: MinyanSlot
  far: string | null
  kind?: string
  /** The minyan's shul, for when its times were checked. */
  shul?: DirectoryResource
  /** For the year on a date long past (rowChecked). */
  now?: number | null
  posting: DayPosting
  href: string | null
  onHover?: (shulId: string | null) => void
  /** Minutes from now, for today's: "in 12 min" within the hour,
   *  "started 4 min ago" within ten minutes after. */
  minutesAway?: number | null
  /** The minyan's time, on the row for Go to to find (MinyanimView). */
  minutes?: number
  /** Today's, already over: shown greyed (Go to earlier today). */
  gone?: boolean
  /** The time in a logo-sized tile and the tefillah on the second line,
   *  so the row is a place row's shape (search, board T1/T2, Dec 15; the
   *  Minyanim by time page too, the user Dec 15). The walk list keeps the
   *  time column. */
  tile?: boolean
  /** Tapped: opens the minyan's day sheet (the board), in place of `href`. */
  onOpen?: () => void
  /** The minyan whose sheet is open, or was last: shaded. */
  on?: boolean
  /** The grey Sign-up and Online marks, as a shul's next seven days have
   *  them (the board, Dec 16). */
  marks?: boolean
}) {
  const timezone = useCommunityTimezone()
  const checked = shul ? (minyanChecked(shul, now, timezone)?.text ?? null) : null
  const posted = posting.kind === 'schedule' && !posting.thisWeek ? `${posting.name.replace(/\s+\d{4}$/, '')} times` : null
  const note = posting.kind === 'not-posted' ? `Regular times · ${posting.festival} not posted` : null
  const soon = minutesAway != null && minutesAway >= 0 && minutesAway <= 60 ? (minutesAway === 0 ? 'now' : `in ${minutesAway} min`) : null
  const started = minutesAway != null && minutesAway < 0 && minutesAway >= -STARTED_GRACE_MIN ? `started ${-minutesAway} min ago` : null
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
        {checked && (
          <span className="flex items-center gap-1 text-[0.8125rem] text-checked desktop:text-[0.78125rem]" data-testid="row-checked">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5 shrink-0">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            {checked}
          </span>
        )}
      </span>
    </>
  )
  if (tile) return <TileRow slot={slot} far={far} kind={kind} posted={posted} checked={checked} note={note} posting={posting} href={href} onHover={onHover} soon={soon} started={started} minutes={minutes} gone={gone} onOpen={onOpen} on={on} marks={marks} />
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
function TileRow({
  slot,
  far,
  kind,
  posted,
  checked,
  note,
  posting,
  href,
  onHover,
  soon,
  started,
  minutes,
  gone,
  onOpen,
  on,
  marks,
}: {
  slot: MinyanSlot
  far: string | null
  kind: string
  posted: string | null
  checked: string | null
  note: string | null
  posting: DayPosting
  href: string | null
  onHover?: (shulId: string | null) => void
  soon: string | null
  started: string | null
  minutes?: number
  gone: boolean
  onOpen?: () => void
  on: boolean
  marks: boolean
}) {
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
          ) : started ? (
            <span className="font-medium text-caution" data-testid="minyan-tefillah">
              {prayer} <span data-testid="minyan-started">{started}</span>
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
        {marks && (slot.signUp || slot.online || slot.someWeeks) && (
          <span className="-ml-1.5 block leading-tight">
            {slot.signUp && <GreyMark>Sign-up</GreyMark>}
            {slot.online && <GreyMark>Online</GreyMark>}
            {slot.someWeeks && <GreyMark>{SOME_WEEKS_MARK}</GreyMark>}
          </span>
        )}
        {note && (
          <span className={`block text-[0.9375rem] ${posting.kind === 'not-posted' ? 'font-semibold text-caution' : 'text-slate-500'}`} data-testid="minyan-whose">
            {note}
          </span>
        )}
        {checked && (
          <span className="flex items-center gap-1 text-[0.8125rem] text-checked desktop:text-[0.78125rem]" data-testid="row-checked">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5 shrink-0">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            {checked}
          </span>
        )}
      </span>
    </>
  )
  // Shaded as the board has it: the tag grey, rounded, out past the row's
  // own edges so the time keeps its place.
  const row = `flex w-full items-center gap-3 py-[9px] text-left ${on ? '-mx-2 w-[calc(100%+1rem)] rounded-[10px] bg-slate-100 px-2' : 'hover:bg-slate-50'}`
  return (
    <li
      data-minutes={minutes}
      className={`scroll-mt-(--bar-end) ${gone ? 'opacity-55' : ''}`}
      data-on={on || undefined}
      {...(onHover ? pointerHover(() => slot.shulId && onHover(slot.shulId), () => onHover(null)) : {})}
    >
      {onOpen ? (
        <button type="button" onClick={onOpen} className={`${row} cursor-pointer`} data-testid="minyan-open" {...{ [OPENS_POPOVER]: '' }}>
          {body}
        </button>
      ) : href ? (
        <Link href={href} className={row}>
          {body}
        </Link>
      ) : (
        <div className={row}>{body}</div>
      )}
    </li>
  )
}
