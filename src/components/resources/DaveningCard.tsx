'use client'

import { useContext, useRef, useState, type ReactNode } from 'react'
import type { DirectoryResource } from '@/types'
import { formatDays, isSephardi, isSomeWeeks, joinAction, minyanName, signUpAction, SOME_WEEKS_MARK, TEFILLAH_LABELS, TEFILLAH_ORDER, type Minyan } from '@/lib/davening'
import { dayKeysFor, useMinyanSchedule } from '@/lib/useMinyanSchedule'
import { dayLines, nextSevenDays, type DayNote, type NextRow } from '@/lib/nextSevenDays'
import { useSheetForInAddress } from './useSheetInAddress'
import { anchorKey, resolveAnchorTime, type AnchorTimes } from '@/lib/useZmanAnchors'
import { dateText, readSchedules, regularMinyanim, scheduleDayText, thisWeeksDays, type DayPosting, type SpecialSchedule } from '@/lib/schedules'
import { isShabbosRow } from '@/lib/minyanText'
import { clockMinutes, noteText, ruleLinesToday, shabbosList, timeText, weekdayTable, type ShabbosLine } from '@/lib/weekTable'
import { DAY_KEYS, type DayKey } from '@/lib/hours'
import { boxDate } from '@/lib/listingView'
import { resolveCapabilities, type CategoryConfig } from '@/lib/categories'
import { useContributions } from '@/lib/communityContext'
import { ChevronRightIcon, PlusIcon } from '@/components/icons'
import dynamic from 'next/dynamic'
import { TellAboutContext } from './tellAbout'
import NoteWithPhone from './NoteWithPhone'
import DaveningTimes from './DaveningTimes'
import { Card } from './listingParts'
import FreshnessFooter from './FreshnessFooter'
import { SignUpBox, SignUpMark } from './SignUp'
import { JoinLink } from './JoinLink'
import MinyanDaySheet from './MinyanDaySheet'
import { OPENS_POPOVER } from './RowPopover'
import { dayChecked, nextDaysChecked } from '@/lib/nextDaysChecked'
import type { MinyanBox } from '@/lib/minyanimBox'

// Loaded when a schedule is being added, not with the page (Nov 22).
const AddScheduleBox = dynamic(() => import('./AddScheduleBox'), { loading: () => null })

// Loaded when "Update their times" is opened, not with the page (Nov 22).
const UpdateTimesBox = dynamic(() => import('./UpdateTimesBox'), { loading: () => null })

/** A shul's main thing (agreed Oct 6): its usual times as two boxes, “Usual
 *  weekday times” (one small table, today marked) and “Usual Shabbos times”
 *  (in the order Shabbos happens), each written as the shul gives them, with
 *  this week's clock time in grey where the guide knows it. Under the next
 *  seven days' list they show only as the days it fills (Dec 20). See
 *  weekTable.ts.
 *
 *  Over a Yom Tov (step 4, agreed Oct 1): the shul's special schedule in its
 *  own box on top while it applies, the usual times folded under it; or,
 *  where it hasn't posted one, a box saying so, with “Know their Sukkos
 *  times? Add them”.
 *
 *  “Update their times” (agreed Oct 1): paste the shul's new schedule or this
 *  Shabbos's times, or add one time, and see the result to send
 *  (UpdateTimesBox). */
export default function DaveningCard({
  item,
  minyanim,
  schedules: rawSchedules,
  category,
  onEditBox,
}: {
  item: DirectoryResource
  minyanim: unknown
  /** The shul's special schedules, stored beside its times. */
  schedules?: unknown
  category?: CategoryConfig
  /** Edit under a usual box (Oct 10): that box's times alone, in a plain
   *  editor (BoxEditSheet). Without it, "Update their times" as before. */
  onEditBox?: (box: MinyanBox | null, title: string, weeks?: readonly string[]) => void
}) {
  const [adding, setAdding] = useState(false)
  const [sent, setSent] = useState(false)
  // Which box "Update their times" was opened from, and where it said
  // thanks: it opens in place, in the box that asked.
  const [updatingIn, setUpdatingIn] = useState<string | null>(null)
  const [updated, setUpdated] = useState<{ in: string; what: 'sent' | 'confirmed' } | null>(null)
  const [unfolded, setUnfolded] = useState<Record<string, boolean>>({})
  // The day a row's › opened, in its sheet (board "Checked only"), in the
  // address (?sheet=day/2026-11-15), so Back closes it and a reload keeps it.
  const { which: dayOpenDate, setWhich: setDayOpenDate } = useSheetForInAddress('day')
  const nextList = useRef<HTMLDivElement>(null)
  const tellAbout = useContext(TellAboutContext)
  const schedule = useMinyanSchedule(null, [item])
  const canAdd = useContributions().edit && (!category || resolveCapabilities(category.capabilities).edit)

  // Whose times today's and tomorrow's are: a special schedule's, or the
  // regular ones on a festival day with none posted.
  const schedules = readSchedules(rawSchedules)
  const posting: DayPosting[] = schedule ? [schedule.today, schedule.tomorrow].map((d) => schedule.posting[item.id]?.[d.date] ?? { kind: 'regular' }) : []
  // "This week's schedule" (the user, Oct 20: one schedule for a week):
  // the weeks the shul sent out or its website gives, and this week's
  // one-day additions, day by day (thisWeeksDays).
  // From the week's Sunday: its grid keeps the days gone by, greyed (board
  // 5e, Nov 19).
  const thisWeek = schedule ? thisWeeksDays(schedules, schedule.today.date, { shabbosOver: schedule.shabbosOver, regular: regularMinyanim(minyanim), withPast: true }) : { days: [], posts: [], none: null, range: null }
  const inThisWeek = new Set(thisWeek.days.flatMap((d) => d.minyanim.map((m) => m.from)))
  // Anything else today or tomorrow (a Yom Tov schedule) has its own box.
  const specialSchedule = posting
    .filter((p): p is Extract<DayPosting, { kind: 'schedule' }> => p.kind === 'schedule')
    .map((p) => schedules.find((s) => s.name === p.name))
    .find((s) => s && s.kind !== 'week' && !inThisWeek.has(s))
  const notPosted = posting.find((p): p is Extract<DayPosting, { kind: 'not-posted' }> => p.kind === 'not-posted')

  // Older rows keep their times as one line of text.
  if (typeof minyanim === 'string') {
    return (
      <Card title="Davening times" testId="listing-davening" footer={<FreshnessFooter resourceId={item.id} confirmedAt={item.confirmedAt} subject="Times" />}>
        <DaveningTimes legacyText={minyanim} />
      </Card>
    )
  }

  const rows = regularMinyanim(minyanim)
  // Every minyan here only runs when enough sign up: the box speaks for the
  // place, with no "other times" to call regular.
  const allSignUp = rows.length > 0 && rows.every((m) => m.signUp)
  const season = schedule?.season ?? null
  const anchors = schedule?.anchors[anchorKey(item.geo)]
  // A summer/winter pair goes by its zman (seasonPairs.ts).
  const week = weekdayTable(rows, season, anchors, { perDay: true })
  const shab = shabbosList(rows, season, anchors)
  const today = schedule?.todayKey ?? null

  // This week's schedule, when the shul sends one out (Oct 6): what it sent
  // for this week, or a box waiting for it.
  const todayDate = schedule?.today.date ?? null
  // The week it shows that Edit opens: the newsletter's, if there's one;
  // or their calendar's week with no minyan in it (SpecialSchedule.whole).
  const post = thisWeek.posts[0] ?? thisWeek.none ?? undefined
  // The weekdays a week replaces the usual times on, gone by or not (not
  // an addition's).
  const postDays = new Set(thisWeek.posts.flatMap((p) => p.minyanim.flatMap((m) => m.on.map((d) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? weekdayOf(d) : d)))))



  // The next seven days, one list from today (the user, Dec 16: "Merge"),
  // on every shul with times, a week posted or not ("Yes, always show it",
  // Dec 16: most shuls never post one, so a list shown only beside a week
  // left most pages on the old boxes). A place with no times at all keeps
  // its "No davening times" box, not seven "No minyan" days.
  const shul = schedule?.shuls.find((s) => s.id === item.id)
  const next = schedule && shul ? nextSevenDays({ minyanim: shul.minyanim, posting: schedule.posting[item.id], schedules, dates: schedule.listDates, keysFor: dayKeysFor, season, anchors }) : null
  const showList = !!next && (next.hasWeek || next.days.some((d) => d.rows.length > 0))

  // The usual times a schedule replaces fold to one line under it.
  const foldReason = (key: 'week' | 'shabbos') =>
    specialSchedule?.mode === 'replace'
      ? `Not now: the ${specialSchedule.name} times above replace them`
      : // Merged (Dec 16): the next seven days say what's on; the usual
        // boxes fold, both under one line, plain once opened.
        showList
        ? null
        : // Shabbos's usual times fold only for a week with Shabbos's own: a
        // newsletter ending Friday night (Mekor, Oct 18) left Shabbos
        // morning's usual time folded away, greyed as not this week's.
        // Their whole week (their calendar) replaces both, a day it has
        // nothing for included.
        thisWeek.none
        ? 'Not this week: no minyan this week'
        : post && (post.whole || (key === 'shabbos' ? postDays.has('sat') : ['sun', 'mon', 'tue', 'wed', 'thu'].some((d) => postDays.has(d as DayKey))))
          ? 'Not this week: this week’s schedule replaces them'
          : null

  // On a category page, the regular "+ Add" box about the shul (Oct 6): one
  // way to send a schedule everywhere, a photo or PDF or pasted email, its
  // week shown to check before sending. Without one (the Map), in place.
  const open = (key: string) => (tellAbout ? tellAbout(item, undefined, { times: true }) : setUpdatingIn(key))
  /** "Update their times", opened in the box `key`, or its thanks. */
  const updateIn = (key: string) => {
    if (!canAdd) return null
    if (updated?.in === key)
      return (
        <p role="status" className="mt-2 text-[0.84375rem] font-semibold text-emerald-700">
          {updated.what === 'sent' ? 'Thanks! An admin checks them before everyone sees them.' : 'Thanks! Marked confirmed.'}
        </p>
      )
    if (updatingIn !== key) return null
    return (
      <div className="mt-2">
        <UpdateTimesBox
          item={item}
          minyanim={rows}
          onSent={(what) => {
            setUpdated({ in: key, what })
            setUpdatingIn(null)
          }}
          onClose={() => setUpdatingIn(null)}
        />
      </div>
    )
  }
  /** A box's own date (agreed Oct 6, migration 072) and, beside it, the way
   *  to send new times: "Confirmed Sep 29 · Update their times". */
  const foot = (key: string, section: 'weekday' | 'shabbos') =>
    onEditBox ? (
      <FreshnessFooter
        resourceId={item.id}
        {...boxDate(item, section)}
        section={section}
        onEdit={() => onEditBox(section, section === 'weekday' ? 'Usual weekday times' : 'Usual Shabbos times')}
      />
    ) : (
      <div className="flex flex-wrap items-baseline gap-x-1.5">
        <FreshnessFooter resourceId={item.id} {...boxDate(item, section)} section={section} />
        {canAdd && updatingIn !== key && updated?.in !== key && (
          <button type="button" onClick={() => open(key)} className="cursor-pointer text-[0.84375rem] font-bold text-ink hover:underline">
            Update their times
          </button>
        )}
      </div>
    )

  /** A usual box this week's own times replace: one line, its name and
   *  season and a chevron (board 5e, Nov 19), under the open boxes; tapped,
   *  it opens there. `open` when nothing replaces it. */
  const place = (key: 'week' | 'shabbos', title: string, seasonal: boolean, body: ReactNode): { open?: ReactNode; fold?: ReactNode } => {
    if (!foldReason(key)) return { open: body }
    if (unfolded[key]) return { fold: body }
    return {
      fold: (
        <button
          key={key}
          type="button"
          onClick={() => setUnfolded((u) => ({ ...u, [key]: true }))}
          aria-expanded={false}
          className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-left"
          data-testid="davening-folded"
        >
          <span className="text-base font-extrabold text-slate-900">{title}</span>
          <span className="flex items-center gap-2.5 text-[0.90625rem] font-semibold text-slate-600">
            {seasonal && season ? season.charAt(0).toUpperCase() + season.slice(1) : null}
            <ChevronRightIcon className="h-5 w-5 shrink-0 text-slate-400" />
          </span>
        </button>
      ),
    }
  }

  /** A box opened though its times are replaced: its top, the title and the
   *  line saying why, folds it again, as the same top folded opened it (the
   *  user, Oct 19: once opened, it stayed open; then only its arrow closed
   *  it, though anywhere on it had opened it). Null when nothing replaces it. */
  const foldBack = (key: 'week' | 'shabbos', title: string) => {
    const reason = foldReason(key)
    if (!reason) return null
    return (
      <button
        type="button"
        onClick={() => setUnfolded((u) => ({ ...u, [key]: false }))}
        aria-expanded={true}
        aria-label={`Fold ${title}`}
        className="mb-1.5 flex w-full cursor-pointer items-center justify-between gap-3 pt-2.5 text-left"
        data-testid="davening-fold"
      >
        <span>
          <span className="block text-base font-extrabold text-slate-900">{title}</span>
          <span className="mt-0.5 block text-[0.84375rem] text-muted" data-testid="davening-fold-reason">
            {reason}
          </span>
        </span>
        <ChevronRightIcon className="h-5 w-5 shrink-0 -rotate-90 text-slate-400" />
      </button>
    )
  }
  const weekFold = foldBack('week', 'Usual weekday times')
  const shabbosFold = foldBack('shabbos', 'Usual Shabbos times')

  const weekBox = week
    ? place(
        'week',
        'Usual weekday times',
        rows.some((m) => m.season && !isShabbosRow(m)),
        <Card key="week" title={weekFold ? undefined : 'Usual weekday times'} testId="davening-weekday" footer={foot('week', 'weekday')} muted={!!weekFold}>
          {weekFold}
          <WeekTable table={week} today={today} marks={!allSignUp} />
          <Notes
            lines={[
              ...ruleLinesToday(week.rules, today, anchors),
              ...week.notes,
              week.otherSeason,
            ]}
            phone={item.phone}
          />
          {/* A cell holds times: the way to join one from home goes under
              the table, naming it. */}
          {week.joins.map((m) => (
            <JoinLink key={m.id} link={m.joinLink} what={`${formatDays(m.days.filter((d) => d !== 'sat'))} ${TEFILLAH_LABELS[m.tefillah]}`.trim()} className="mt-2 block text-[0.875rem]" />
          ))}
          {updateIn('week')}
        </Card>,
      )
    : // No weekday times: nothing asks for them (Nov 19, the user: "can't
      // we just not nag"). A place may have none, a minyan that meets
      // only on Shabbos, and a shul's are added the way anything is: Edit
      // or "+ Add". Shabbos below, the same.
      {}

  const shabbosBox = shab
    ? place(
        'shabbos',
        'Usual Shabbos times',
        rows.some((m) => m.season && isShabbosRow(m)),
        <Card key="shabbos" title={shabbosFold ? undefined : 'Usual Shabbos times'} testId="davening-shabbos" footer={foot('shabbos-usual', 'shabbos')} muted={!!shabbosFold}>
          {shabbosFold}
          <ShabbosRows phone={item.phone} items={usualShabbosItems(shab.lines, anchors, today)} marks={!allSignUp} />
          <Notes lines={[shab.otherSeason]} />
          {updateIn('shabbos-usual')}
        </Card>,
      )
    : {}

  // Each part once, the open boxes in the order of the clock, then the
  // usual ones this week's replace, folded, weekdays first (board 5e).
  // One line under the whole list (board "Checked only", Dec 16): Checked
  // and a date, the OLDER of its parts' dates, so the list never says it's
  // fresher than it is. A week's part is dated when it was posted, or the
  // date the shul's website last gave the week (THIS_WEEK_SECTION) or a
  // person the whole place, if later; the usual times by their own boxes.
  // Who gave each date is the admin's (boxDate's source), not said here.
  // A time in the list is marked unless every one is sign-up (the box on
  // top then says it once). The place's usual times can all be while a
  // posted week's aren't.
  const nextRows = next?.days.flatMap((d) => d.rows.map((r) => r.minyan)) ?? []
  const weekPosts = next?.bands.filter((b) => b.source === 'week').flatMap((b) => b.posts) ?? []
  const usualDays = next?.bands.filter((b) => b.source === 'usual').flatMap((b) => b.days.flatMap((d) => d.rows.map((r) => r.minyan))) ?? []
  const listDate = nextDaysChecked(item, { weekPosts, usual: usualDays })
  // Edit opens the week's own times, every post the list shows a time from
  // (Mekor's Shabbos 9:15 PM, from a second post, couldn't be found to
  // change; the user, Nov 10). A Yes confirms the whole place, so every
  // part's date moves with it.
  const nextFoot = onEditBox ? (
    <FreshnessFooter
      resourceId={item.id}
      confirmedAt={listDate}
      // This week's times when the list shows a week; else the usual times
      // the list is made of, all of them, since they no longer show as
      // two boxes of their own (Dec 20).
      onEdit={() => (weekPosts.length > 0 ? onEditBox('this_week', 'This week’s schedule', weekPosts.map((p) => p.id)) : onEditBox(null, 'Usual times'))}
    />
  ) : (
    <div className="flex flex-wrap items-baseline gap-x-1.5">
      <FreshnessFooter resourceId={item.id} confirmedAt={listDate} ask={false} />
      {canAdd && updatingIn !== 'next' && updated?.in !== 'next' && (
        <button type="button" onClick={() => open('next')} className="cursor-pointer text-[0.84375rem] font-bold text-ink hover:underline">
          Update their times
        </button>
      )}
    </div>
  )
  const dayOpenDay = dayOpenDate ? next?.days.find((d) => d.date === dayOpenDate && d.rows.some(hasMore)) : undefined
  const dayOpenRows = dayOpenDay ? { date: dayOpenDay.date, rows: dayOpenDay.rows } : null
  // A festival on by the seventh day runs the list on to its last
  // (listDatesFrom), and the title names where it ends.
  const lastDate = schedule && schedule.listDates.length > 7 ? schedule.listDates.at(-1) : undefined
  const listTitle = lastDate?.name ? `Minyanim · through ${lastDate.name}` : 'Minyanim · next 7 days'
  const merged = showList && next && todayDate && (
    <Card key="next" title={listTitle} testId="davening-next-days" footer={nextFoot}>
      <div ref={nextList} className="mt-1" data-testid="davening-next-days-list">
        {next.bands.flatMap((band) =>
          band.days.map((d) => <NextDayLine key={d.from} from={d.from} to={d.to} rows={d.rows} note={d.note} todayDate={todayDate} marks={!nextRows.every((m) => m.signUp)} onOpen={() => setDayOpenDate(dayOpenDate === d.from ? null : d.from)} />),
        )}
      </div>
      {updateIn('next')}
      {/* The day's own Checked (board "Tapping a minyan", Dec 16); no
          name or Directions, which the page already has. */}
      <MinyanDaySheet
        day={dayOpenRows}
        resourceId={item.id}
        place={item.name}
        phone={item.phone}
        checked={dayOpenRows ? dayChecked(item, dayOpenRows.rows) : undefined}
        onClose={() => setDayOpenDate(null)}
        anchor={() => (dayOpenRows ? nextList.current?.querySelector<HTMLElement>(`[data-date="${dayOpenRows.date}"]`) ?? null : null)}
      />
    </Card>
  )
  return (
    <div className="space-y-3.5" data-testid="listing-davening">
      {/* Every minyan here only runs when enough sign up: one box, on top,
          for the place, rather than one under each box of times. */}
      {allSignUp && signUpBoxes(rows)}
      {notPosted && !specialSchedule && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3" data-testid="davening-not-posted">
          <p className="text-[0.90625rem] font-bold text-caution">{notPosted.festival} times not posted</p>
          {/* The list says it day by day (DayNote): Yom Tov "No times
              posted", the other days "Usual times". */}
          {!merged && <p className="mt-0.5 text-[0.84375rem] leading-snug text-amber-900">These are their usual times. They may not apply during {notPosted.festival}.</p>}
          {canAdd &&
            (sent ? (
              <p role="status" className="mt-2 text-[0.84375rem] font-semibold text-emerald-700">
                Thanks! An admin checks them before everyone sees them.
              </p>
            ) : adding ? (
              <AddScheduleBox item={item} festival={notPosted.festival} onSent={() => setSent(true)} onClose={() => setAdding(false)} />
            ) : (
              <button
                type="button"
                onClick={() => setAdding(true)}
                className="mt-2 h-10 w-full cursor-pointer rounded-[10px] border-[1.5px] border-primary bg-white text-[0.90625rem] font-bold text-primary hover:bg-primary/5"
              >
                Know their {notPosted.festival} times? Add them
              </button>
            ))}
        </div>
      )}
      {/* A holiday's times are in the list, as each day's (Dec 21: one
          list, never both). */}
      {specialSchedule && !merged && (
        <Card title={specialSchedule.name} testId="davening-special-box">
          <p className="text-[0.84375rem] font-semibold text-green-700" data-testid="davening-special">
            {specialSchedule.mode === 'replace' ? 'In place of their usual times' : 'As well as their usual times'} until {dateText(specialSchedule.to, { weekday: true })}
          </p>
          <SpecialTimes phone={item.phone} schedule={specialSchedule} />
        </Card>
      )}
      {/* One list, as Google Maps shows one list of hours (the user, Dec
          20: "yes" to dropping the "Usual weekly schedule" fold): the
          usual times fill the days no week covers, and aren't shown again
          as a second schedule. */}
      {merged || (
        <>
          {weekBox.open}
          {shabbosBox.open}
          {weekBox.fold}
          {shabbosBox.fold}
        </>
      )}
      {!week && !shab && (
        <Card title="Davening times" testId="davening-none">
          <p className="pt-0.5 text-[0.90625rem] text-slate-700">No davening times listed yet.</p>
          {canAdd && updatingIn !== 'none' && updated?.in !== 'none' && (
            <button type="button" onClick={() => open('none')} className="mt-1.5 inline-flex cursor-pointer items-center gap-1.5 py-1 text-[0.90625rem] font-bold text-ink">
              <PlusIcon className="h-4 w-4" />
              Add their times
            </button>
          )}
          {updateIn('none')}
        </Card>
      )}
    </div>
  )
}

/** A date's line in the next seven days (board "Checked only", Dec 16):
 *  "Today", "Thu 17" or a run of empty days ("Sun–Wed"), then its times,
 *  one a line; "No minyan" when there are none. Only what changes whether
 *  you can go stays on the row, as a small grey mark: Sign-up, Online.
 *  Notes leave the rows (the user, Dec 16: they're the uncommon case);
 *  a day with something more to say ends in › and opens its sheet. */
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** Whether a row has more than its time to say: a note, a way to join
 *  online, or a group to sign up in. */
const hasMore = (r: NextRow) => !!noteText(minyanName(r.minyan).note) || !!joinAction(r.minyan.joinLink) || !!r.minyan.signUp

export function GreyMark({ children }: { children: ReactNode }) {
  return (
    <span className="ml-1.5 inline-block rounded-md bg-slate-100 px-1.5 align-[1px] text-[0.75rem] font-semibold text-slate-600" data-testid="next-day-mark">
      {children}
    </span>
  )
}

function NextDayLine({ from, to, rows, note, todayDate, marks, onOpen }: { from: string; to: string; rows: NextRow[]; note?: DayNote; todayDate: string; marks: boolean; onOpen: () => void }) {
  // "Thu 17", as the drawing has it; a range by weekdays alone.
  const label = (date: string, full: boolean) => {
    if (date === todayDate) return 'Today'
    const at = new Date(`${date}T12:00:00Z`)
    return full ? `${DAY_NAMES[at.getUTCDay()]} ${at.getUTCDate()}` : DAY_NAMES[at.getUTCDay()]
  }
  const day = from === to ? label(from, true) : `${label(from, false)}–${label(to, false)}`
  const more = rows.some(hasMore)
  const body = (
    <>
      <span className="text-[0.9375rem] font-bold text-slate-900">
        {day}
        {/* The day's name under the date, in plain colour, as Google Maps
            names a holiday under the weekday (Dec 21). */}
        {note && (
          <span className="block text-[0.8125rem] leading-snug font-normal text-slate-600" data-testid="next-day-name">
            {note.name}
          </span>
        )}
      </span>
      <span className="flex flex-col gap-0.5">
        {rows.length === 0 && <span className="text-[0.9375rem] text-muted">{note?.noTimes ? 'No times posted' : 'No minyan'}</span>}
        {dayLines(rows).map(({ row: r, tell, count }) => (
          <span key={`${r.minyan.id}-${from}`} className="text-[0.9375rem] text-slate-900" data-testid="next-day-line">
            {minyanName(r.minyan).name} <span className="font-semibold tabular-nums">{r.time}</span>
            {/* Only beside another line that would read the same (Dec 21). */}
            {tell && <span className="text-muted" data-testid="next-day-tell"> {tell}</span>}
            {count && <span className="text-muted"> · {count} minyanim</span>}
            {marks && r.minyan.signUp && <GreyMark>Sign-up</GreyMark>}
            {joinAction(r.minyan.joinLink) && <GreyMark>Online</GreyMark>}
            {isSephardi(r.minyan) && <GreyMark>Sephardi</GreyMark>}
            {/* Not held every week (the user, Dec 22): said on the row, as
                Sign-up is, since the guide can't know which weeks. */}
            {isSomeWeeks(r.minyan) && <GreyMark>{SOME_WEEKS_MARK}</GreyMark>}
          </span>
        ))}
        {/* Whose times these are on a named day: green the shul's own,
            grey only the usual ones ("Holiday hours" under the hours). */}
        {note?.mark && (
          <span className={`text-[0.8125rem] font-semibold ${note.mark.own ? 'text-emerald-700' : 'text-muted'}`} data-testid="next-day-times-mark" data-own={note.mark.own || undefined}>
            {note.mark.text}
          </span>
        )}
      </span>
      {more ? <ChevronRightIcon className="h-4.5 w-4.5 self-center text-slate-400" /> : <span />}
    </>
  )
  const grid = 'grid w-full grid-cols-[5.2em_1fr_auto] items-baseline gap-x-2 border-b border-slate-100 py-2 text-left last:border-b-0'
  return more ? (
    <button type="button" onClick={onOpen} className={`${grid} cursor-pointer`} data-testid="davening-next-day" data-date={from} {...{ [OPENS_POPOVER]: '' }}>
      {body}
    </button>
  ) : (
    <div className={grid} data-testid="davening-next-day" data-date={from}>
      {body}
    </div>
  )
}

const weekdayOf = (date: string): DayKey => DAY_KEYS[new Date(`${date}T12:00:00Z`).getUTCDay()]


function Notes({ lines, phone }: { lines: (string | null | undefined)[]; phone?: string }) {
  const shown = lines.filter((l): l is string => !!l)
  if (shown.length === 0) return null
  return (
    <div className="mt-2 space-y-1 text-[0.8125rem] leading-snug text-muted">
      {shown.map((l) => (
        <p key={l}>
          <NoteWithPhone text={l} phone={phone} />
        </p>
      ))}
    </div>
  )
}

/** On top of a place where every minyan only runs when enough sign up:
 *  one box for the place, a box a group people sign up in (almost always
 *  one). Where only some do, each row is marked and the tapped minyan's
 *  sheet says so and has the button (the user, Dec 20: "Yes, take it
 *  off"), so nothing under the list repeats it. */
function signUpBoxes(minyanim: Minyan[]) {
  const hrefOf = (m: Minyan) => (m.signUp && signUpAction(m.signUp)?.href) ?? ''
  const groups = new Map<string, Minyan[]>()
  for (const m of minyanim) groups.set(hrefOf(m), [...(groups.get(hrefOf(m)) ?? []), m])
  return [...groups].map(([key, g]) => (
    <SignUpBox key={key} names={[...new Set(g.map((m) => `${TEFILLAH_LABELS[m.tefillah]} ${timeText(m)}`))]} signUp={g[0].signUp!} allSignUp />
  ))
}

/** The week as one small table, a column a tefillah, today's row marked. */
/** `marks` false when every minyan at the place only runs when enough
 *  sign up: the box on top says so once, for all of them. */
function WeekTable({ table, today, marks = true }: { table: NonNullable<ReturnType<typeof weekdayTable>>; today: DayKey | null; marks?: boolean }) {
  return (
    <table className="mt-1 w-full text-[0.90625rem]" style={{ borderCollapse: 'separate', borderSpacing: 0 }} data-testid="davening-week-table">
      <thead>
        <tr>
          <th className="w-[5.5rem]" />
          {table.columns.map((t) => (
            <th key={t} scope="col" className="px-1.5 pb-1 text-left text-[0.8125rem] font-semibold text-muted">
              {TEFILLAH_LABELS[t]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {table.rows.map((r) => {
          const isToday = !!today && r.days.includes(today)
          return (
            <tr key={r.label} className={isToday ? 'bg-emerald-50' : undefined} data-today={isToday || undefined}>
              <th scope="row" className="rounded-l-lg py-2 pr-1.5 pl-2 text-left align-top font-bold text-slate-900">
                {r.label}
                {isToday && <span className="block text-[0.8125rem] font-semibold text-emerald-700">Today</span>}
              </th>
              {r.cells.map((c, i) => (
                <td key={table.columns[i]} className={`px-1.5 py-2 align-top last:rounded-r-lg ${c === '—' ? 'text-slate-400' : isToday ? 'font-bold text-slate-900' : 'text-slate-900'}`}>
                  {c === '—' ? '–' : r.parts[i].map((p, j) => (
                    <span key={j}>
                      {j > 0 && ', '}
                      {/* A sign-up minyan's time, marked in the colour of
                          its mark: the box under the table says which. */}
                      {p.signUp && marks ? (
                        <span className="rounded bg-amber-50 px-1 text-amber-900 ring-1 ring-amber-200/70" data-testid="sign-up-time">
                          {p.text}
                          <span className="sr-only"> (check group first)</span>
                        </span>
                      ) : (
                        p.text
                      )}
                    </span>
                  ))}
                </td>
              ))}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/** One line of a Shabbos box (board 5e, Nov 19): a name, a time lined up
 *  on the right, and under the name in grey the rule a zman sets it by or
 *  its note. */
type ShabbosItem = { key: string; group: 'friday' | 'shabbos'; name: string; time: string; sub?: string | null; row?: Minyan }

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** A time set by a zman, as this week's clock time where it's known: candle
 *  lighting and havdalah are the coming Shabbos's; sunset is today's, so
 *  only on the day itself (never another day's, a minute or two off). */
function shabbosClock(row: Minyan, onDay: 'fri' | 'sat', today: DayKey | null, anchors: AnchorTimes | undefined): string | null {
  if (!row.anchor) return null
  if (row.anchor === 'sunset' && today !== onDay) return null
  return resolveAnchorTime(row, anchors)
}

/** A line for a minyan: its clock time this week with the rule under the
 *  name, or the rule itself as the time where the clock isn't known. */
function itemOf(key: string, group: ShabbosItem['group'], row: Minyan, when: string, at: string | null): ShabbosItem {
  const { name, note: notes } = minyanName(row)
  const note = noteText(notes)
  const sub = [at ? `${capital(when)}, this week` : null, note].filter(Boolean).join(' · ') || null
  return { key, group, name, time: at ?? when, sub, row }
}

/** The usual Shabbos's lines, Friday night and then Shabbos. */
function usualShabbosItems(lines: readonly ShabbosLine[], anchors: AnchorTimes | undefined, today: DayKey | null): ShabbosItem[] {
  return lines.map((l) => {
    const onDay = l.part === 'friday' ? 'fri' : 'sat'
    return itemOf(`${l.row.id}:${l.part}`, l.part === 'friday' ? 'friday' : 'shabbos', l.row, l.when, shabbosClock(l.row, onDay, today, anchors))
  })
}

/** A Shabbos box's lines under two small labels, Friday night and Shabbos
 *  (board 5e). No candle lighting or havdalah, though the board drew them
 *  in grey: the city's times, not the shul's, and on the home page (the
 *  user, Oct 27, and again Nov 20). */
function ShabbosRows({ items, marks = true, phone }: { items: readonly ShabbosItem[]; marks?: boolean; phone?: string }) {
  const groups = (
    [
      ['friday', 'Friday night'],
      ['shabbos', 'Shabbos'],
    ] as const
  ).flatMap(([group, label]) => {
    const own = items.filter((i) => i.group === group)
    return own.length ? [{ group, label, items: own }] : []
  })
  return (
    <div data-testid="davening-shabbos-lines">
      {groups.map((g) => (
        <div key={g.group}>
          <p className="mx-2 mt-3 text-[0.8125rem] font-semibold text-slate-500">{g.label}</p>
          {g.items.map((i, n) => (
            <div key={i.key} className={`flex items-baseline justify-between gap-3.5 px-2 py-2 text-[0.90625rem] ${n ? 'border-t border-slate-100' : ''}`}>
              <span className="min-w-0">
                <span className="font-semibold text-slate-900">{i.name}</span>
                {i.row?.signUp && marks && <SignUpMark className="ml-1.5 align-[1px]" />}
                {i.sub && (
                  <span className="mt-px block text-[0.78125rem] font-medium text-slate-500">
                    <NoteWithPhone text={i.sub} phone={phone} />
                  </span>
                )}
                {i.row && <JoinLink link={i.row.joinLink} className="mt-0.5 block text-[0.875rem]" />}
              </span>
              <span className="text-right font-bold whitespace-nowrap text-slate-900 tabular-nums">{i.time}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}


/** Every time in a special schedule, by the days it's held on. */
function SpecialTimes({ schedule, phone }: { schedule: SpecialSchedule; phone?: string }) {
  const groups = new Map<string, SpecialSchedule['minyanim']>()
  for (const m of schedule.minyanim) {
    const label = m.on.map(scheduleDayText).join(', ')
    groups.set(label, [...(groups.get(label) ?? []), m])
  }
  return (
    <div className="mt-1" data-testid="davening-special-all">
      {[...groups].map(([label, rows]) => (
        <SpecialDay key={label} label={label} rows={rows} phone={phone} />
      ))}
    </div>
  )
}

/** One day's times in a schedule, under its name. */
function SpecialDay({ label, rows, phone }: { label: string; rows: SpecialSchedule['minyanim']; phone?: string }) {
  return (
    <div className="border-t border-slate-100 py-1.5 first:border-t-0">
      <p className="text-[0.8125rem] font-semibold text-muted">{label}</p>
      {[...rows]
        .sort((a, b) => TEFILLAH_ORDER.indexOf(a.tefillah) - TEFILLAH_ORDER.indexOf(b.tefillah) || (clockMinutes(a.time) ?? 1440) - (clockMinutes(b.time) ?? 1440))
        .map((m) => {
          const { name, note: notes } = minyanName(m)
          const note = noteText(notes)
          return (
            <div key={m.id} className="grid grid-cols-[9.5rem_1fr] gap-2.5 py-0.5 text-[0.9375rem]">
              <span className="font-semibold text-slate-900">{name}</span>
              <span className="text-slate-900">
                <b>{timeText(m)}</b>
                {note ? (
                  <span className="text-muted">
                    {' · '}
                    <NoteWithPhone text={note} phone={phone} />
                  </span>
                ) : null}
                <JoinLink link={m.joinLink} className="block text-[0.875rem]" />
              </span>
            </div>
          )
        })}
    </div>
  )
}

/** A shul's usual times as its listing draws them (the weekday table and
 *  the Shabbos lines), with nothing to tap: the admin's How it looks (the
 *  user, Nov 10: "davening times isn't in the format we actually have"). */
export function UsualTimes({ minyanim }: { minyanim: unknown }) {
  const rows = regularMinyanim(minyanim)
  const week = weekdayTable(rows, null, undefined, { perDay: true })
  const shab = shabbosList(rows, null, undefined)
  return (
    <div data-testid="usual-times">
      {week && (
        <>
          <p className="mt-1 text-[0.8125rem] font-semibold text-muted">Usual weekday times</p>
          <WeekTable table={week} today={null} marks={false} />
        </>
      )}
      {shab && (
        <>
          <p className="mt-2 text-[0.8125rem] font-semibold text-muted">Usual Shabbos times</p>
          <ShabbosRows items={usualShabbosItems(shab.lines, undefined, null)} marks={false} />
        </>
      )}
    </div>
  )
}
