'use client'

import { useContext, useState, type ReactNode } from 'react'
import type { DirectoryResource } from '@/types'
import { formatDays, isMinyanim, joinAction, signUpAction, TEFILLAH_LABELS, TEFILLAH_ORDER, type Minyan } from '@/lib/davening'
import { dayKeysFor, useMinyanSchedule } from '@/lib/useMinyanSchedule'
import { nextSevenDays, type NextRow } from '@/lib/nextSevenDays'
import { useIsMobile } from '@/lib/useIsMobile'
import { useSheetForInAddress } from './useSheetInAddress'
import { anchorKey, resolveAnchorTime, type AnchorTimes } from '@/lib/useZmanAnchors'
import { dateText, readSchedules, regularMinyanim, scheduleDayText, shabbosComesFirst, thisWeeksDays, type DayPosting, type SpecialSchedule } from '@/lib/schedules'
import { isShabbosRow } from '@/lib/minyanText'
import { clockMinutes, noteText, ruleLinesToday, shabbosList, timeText, weekdayTable, type ShabbosLine } from '@/lib/weekTable'
import { DAY_KEYS, type DayKey } from '@/lib/hours'
import { boxDate } from '@/lib/listingView'
import { THIS_WEEK_SECTION } from '@/lib/boxDates'
import { resolveCapabilities, type CategoryConfig } from '@/lib/categories'
import { useContributions } from '@/lib/communityContext'
import { ChevronRightIcon, PlusIcon } from '@/components/icons'
import dynamic from 'next/dynamic'
import { TellAboutContext } from './tellAbout'
import DaveningTimes from './DaveningTimes'
import { Card } from './listingParts'
import FreshnessFooter from './FreshnessFooter'
import { SignUpBox, SignUpButton, SignUpMark } from './SignUp'
import MobileSheet from './MobileSheet'
import ActionDialog from './ActionDialog'
import { JoinLink } from './JoinLink'
import { useTappedMinyan } from './TappedMinyan'
import type { MinyanBox } from '@/lib/minyanimBox'

// Loaded when a schedule is being added, not with the page (Nov 22).
const AddScheduleBox = dynamic(() => import('./AddScheduleBox'), { loading: () => null })

// Loaded when "Update their times" is opened, not with the page (Nov 22).
const UpdateTimesBox = dynamic(() => import('./UpdateTimesBox'), { loading: () => null })

/** A shul's main thing (agreed Oct 6): its usual times as two boxes, “Usual
 *  weekday times” (one small table, today marked) and “Usual Shabbos times”
 *  (in the order Shabbos happens), each written as the shul gives them, with
 *  this week's clock time in grey where the guide knows it. Once the week's
 *  last weekday minyan has started, through Shabbos, Shabbos comes first
 *  (shabbosComesFirst). See weekTable.ts.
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
  onEditBox?: (box: MinyanBox, title: string, weeks?: readonly string[]) => void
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
  const tellAbout = useContext(TellAboutContext)
  // Opened from a minyan that only runs when enough sign up: the box at the
  // top already says where (TappedMinyan), so it isn't said again here.
  const tapped = useTappedMinyan(item.id)?.minyanId
  const tappedRow = tapped && isMinyanim(minyanim) ? minyanim.find((m) => m.id === tapped) : undefined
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
  // A week's minyanim as the week gives them: never with the usual
  // minyan's sign-up group or join link (the user, Nov 5: "no borrowing").
  const weekRows = thisWeek.days.map((d) => ({
    ...d,
    rows: d.minyanim.map(({ minyan: { on: _on, ...m } }): Minyan => {
      void _on
      return { ...m, days: [weekdayOf(d.date)] }
    }),
  }))
  // The weekdays a week replaces the usual times on, gone by or not (not
  // an addition's).
  const postDays = new Set(thisWeek.posts.flatMap((p) => p.minyanim.flatMap((m) => m.on.map((d) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? weekdayOf(d) : d)))))

  // This week's own times in two boxes, split as the usual ones are
  // (isShabbosRow; drawn Oct 26): its weekdays, through Friday's Shacharis,
  // and This Shabbos, from Friday night.
  const daysOf = (shabbos: boolean) =>
    weekRows
      .map((d) => {
        const keep = d.rows.map((m) => isShabbosRow(m) === shabbos)
        return { ...d, rows: d.rows.filter((_, i) => keep[i]), minyanim: d.minyanim.filter((_, i) => keep[i]) }
      })
      .filter((d) => d.rows.length > 0)
  const weekdayDays = daysOf(false)

  // Shabbos first once the week's last weekday minyan has started (the
  // user, Oct 26): on a Friday morning the Shacharis still ahead stays on
  // top. Each weekday's times are this week's where it gives that day's,
  // else the usual ones.
  const startsOn = (date: string) => {
    const weekday = weekdayOf(date)
    const given = weekdayDays.find((d) => d.date === date)?.rows
    const whole = [...thisWeek.posts, ...(thisWeek.none ? [thisWeek.none] : [])].some((p) => p.whole && p.from <= date && date <= p.to)
    const day = given ?? (whole ? [] : rows.filter((m) => (!m.season || m.season === season) && m.days.includes(weekday) && !isShabbosRow({ ...m, days: [weekday] })))
    return day.map((m) => clockMinutes(m.time) ?? clockMinutes(resolveAnchorTime(m, anchors) ?? '') ?? 18 * 60)
  }
  const shabbosFirst = !!schedule && !!todayDate && shabbosComesFirst(todayDate, schedule.nowMinutes, schedule.shabbosOver, startsOn)

  // The next seven days, one list from today (the user, Dec 16: "Merge"),
  // once a week the shul posted reaches them; until then the usual boxes,
  // as they are.
  const shul = schedule?.shuls.find((s) => s.id === item.id)
  const next = schedule && shul ? nextSevenDays({ minyanim: shul.minyanim, posting: schedule.posting[item.id], schedules, dates: schedule.week, keysFor: dayKeysFor, season, anchors }) : null

  // The usual times a schedule replaces fold to one line under it.
  const foldReason = (key: 'week' | 'shabbos') =>
    specialSchedule?.mode === 'replace'
      ? `Not now: the ${specialSchedule.name} times above replace them`
      : // Merged (Dec 16): the next seven days say what's on; the usual
        // boxes fold, both under one line, plain once opened.
        next?.hasWeek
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
          <WeekTable table={week} today={today} marks={!week.everySignUp} />
          <Notes
            lines={[
              ...ruleLinesToday(week.rules, today, anchors),
              ...week.notes,
              week.otherSeason,
            ]}
          />
          {/* A cell holds times: the way to join one from home goes under
              the table, naming it. */}
          {week.joins.map((m) => (
            <JoinLink key={m.id} link={m.joinLink} what={`${formatDays(m.days.filter((d) => d !== 'sat'))} ${TEFILLAH_LABELS[m.tefillah]}`.trim()} className="mt-2 block text-[0.875rem]" />
          ))}
          {!allSignUp && signUpBoxes(week.signUps, { section: week.everySignUp ? 'All weekday times' : undefined, tapped: tappedRow })}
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
          <ShabbosRows items={usualShabbosItems(shab.lines, anchors, today)} marks={!shab.lines.every((l) => l.row.signUp)} />
          <Notes lines={[shab.otherSeason]} />
          {!allSignUp &&
            signUpBoxes([...new Set(shab.lines.filter((l) => l.row.signUp).map((l) => l.row))], {
              section: shab.lines.every((l) => l.row.signUp) ? 'All Shabbos times' : undefined,
              tapped: tappedRow,
            })}
          {updateIn('shabbos-usual')}
        </Card>,
      )
    : {}

  // Each part once, the open boxes in the order of the clock, then the
  // usual ones this week's replace, folded, weekdays first (board 5e).
  // Every minyan in the list, a week's and the usual ones on the days it
  // doesn't reach: each its own sign-up group, never borrowed (Nov 5).
  const nextRows = next?.days.flatMap((d) => d.rows.map((r) => r.minyan)) ?? []
  const nextSignUps = [...new Map(nextRows.filter((m) => m.signUp).map((m) => [m.id, m])).values()]
  // One line under the whole list (board "Checked only", Dec 16): Checked
  // and a date, the OLDER of its parts' dates, so the list never says it's
  // fresher than it is. A week's part is dated when it was posted, or the
  // date the shul's website last gave the week (THIS_WEEK_SECTION) or a
  // person the whole place, if later; the usual times by their own boxes.
  // Who gave each date is the admin's (boxDate's source), not said here.
  const weekDate = boxDate(item, THIS_WEEK_SECTION).confirmedAt
  const weekPosts = next?.bands.filter((b) => b.source === 'week').flatMap((b) => b.posts) ?? []
  const usualDays = next?.bands.filter((b) => b.source === 'usual').flatMap((b) => b.days.flatMap((d) => d.rows.map((r) => r.minyan))) ?? []
  const checkedDates = [
    ...weekPosts.map((p) => (p.postedAt && (!weekDate || p.postedAt > weekDate) ? p.postedAt : weekDate)),
    ...(usualDays.some((m) => !isShabbosRow(m)) ? [boxDate(item, 'weekday').confirmedAt] : []),
    ...(usualDays.some((m) => isShabbosRow(m)) ? [boxDate(item, 'shabbos').confirmedAt] : []),
  ].filter((d): d is string => !!d)
  const listDate = checkedDates.length ? checkedDates.reduce((a, b) => (Date.parse(a) <= Date.parse(b) ? a : b)) : undefined
  // Edit opens the week's own times, every post the list shows a time from
  // (Mekor's Shabbos 9:15 PM, from a second post, couldn't be found to
  // change; the user, Nov 10). A Yes confirms the whole place, so every
  // part's date moves with it.
  const nextFoot = onEditBox ? (
    <FreshnessFooter resourceId={item.id} confirmedAt={listDate} onEdit={() => onEditBox('this_week', 'This week’s schedule', weekPosts.map((p) => p.id))} />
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
  const merged = next?.hasWeek && todayDate && (
    <Card key="next" title="Minyanim · next 7 days" testId="davening-next-days" footer={nextFoot}>
      <div className="mt-1" data-testid="davening-next-days-list">
        {next.bands.flatMap((band) =>
          band.days.map((d) => <NextDayLine key={d.from} from={d.from} to={d.to} rows={d.rows} todayDate={todayDate} marks={!nextRows.every((m) => m.signUp)} onOpen={() => setDayOpenDate(d.from)} />),
        )}
      </div>
      {updateIn('next')}
      {!allSignUp && signUpBoxes(nextSignUps, { tapped: tappedRow })}
      <DaySheet day={dayOpenRows} place={item.name} onClose={() => setDayOpenDate(null)} />
    </Card>
  )
  const usualBoxes = [weekBox.open, shabbosBox.open].filter(Boolean)
  const usualFold = merged && usualBoxes.length > 0 && (
    <div key="usual" className="space-y-3.5">
      <button
        type="button"
        onClick={() => setUnfolded((u) => ({ ...u, usual: !u.usual }))}
        aria-expanded={!!unfolded.usual}
        className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-left"
        data-testid="davening-usual-fold"
      >
        <span className="text-base font-extrabold text-slate-900">Usual weekly schedule</span>
        <ChevronRightIcon className={`h-5 w-5 shrink-0 text-slate-400 ${unfolded.usual ? '-rotate-90' : ''}`} />
      </button>
      {unfolded.usual && usualBoxes}
    </div>
  )
  return (
    <div className="space-y-3.5" data-testid="listing-davening">
      {/* Every minyan here only runs when enough sign up: one box, on top,
          for the place, rather than one under each box of times. */}
      {allSignUp && !tappedRow && signUpBoxes(rows, { place: true })}
      {notPosted && !specialSchedule && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3" data-testid="davening-not-posted">
          <p className="text-[0.90625rem] font-bold text-caution">{notPosted.festival} times not posted</p>
          <p className="mt-0.5 text-[0.84375rem] leading-snug text-amber-900">These are their usual times. They may not apply during {notPosted.festival}.</p>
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
      {specialSchedule && (
        <Card title={specialSchedule.name} testId="davening-special-box">
          <p className="text-[0.84375rem] font-semibold text-green-700" data-testid="davening-special">
            {specialSchedule.mode === 'replace' ? 'In place of their usual times' : 'As well as their usual times'} until {dateText(specialSchedule.to, { weekday: true })}
          </p>
          <SpecialTimes schedule={specialSchedule} />
        </Card>
      )}
      {merged ? [merged, usualFold] : shabbosFirst ? [shabbosBox.open, weekBox.open] : [weekBox.open, shabbosBox.open]}
      {weekBox.fold}
      {shabbosBox.fold}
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
const hasMore = (r: NextRow) => !!noteText(r.minyan.notes) || !!joinAction(r.minyan.joinLink) || !!r.minyan.signUp

function GreyMark({ children }: { children: ReactNode }) {
  return (
    <span className="ml-1.5 inline-block rounded-md bg-slate-100 px-1.5 align-[1px] text-[0.75rem] font-semibold text-slate-600" data-testid="next-day-mark">
      {children}
    </span>
  )
}

function NextDayLine({ from, to, rows, todayDate, marks, onOpen }: { from: string; to: string; rows: NextRow[]; todayDate: string; marks: boolean; onOpen: () => void }) {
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
      <span className="text-[0.9375rem] font-bold text-slate-900">{day}</span>
      <span className="flex flex-col gap-0.5">
        {rows.length === 0 && <span className="text-[0.9375rem] text-muted">No minyan</span>}
        {rows.map((r) => (
          <span key={`${r.minyan.id}-${from}`} className="text-[0.9375rem] text-slate-900">
            {TEFILLAH_LABELS[r.minyan.tefillah]} <span className="font-semibold tabular-nums">{r.time}</span>
            {marks && r.minyan.signUp && <GreyMark>Sign-up</GreyMark>}
            {joinAction(r.minyan.joinLink) && <GreyMark>Online</GreyMark>}
          </span>
        ))}
      </span>
      {more ? <ChevronRightIcon className="h-4.5 w-4.5 self-center text-slate-400" /> : <span />}
    </>
  )
  const grid = 'grid w-full grid-cols-[5.2em_1fr_auto] items-baseline gap-x-2 border-b border-slate-100 py-2 text-left last:border-b-0'
  return more ? (
    <button type="button" onClick={onOpen} className={`${grid} cursor-pointer`} data-testid="davening-next-day" data-date={from}>
      {body}
    </button>
  ) : (
    <div className={grid} data-testid="davening-next-day" data-date={from}>
      {body}
    </div>
  )
}

/** A day's sheet (board "Checked only"): the date, the place, each time
 *  with its whole note, how to join online, and where to sign up. No
 *  source here either. */
function DaySheet({ day, place, onClose }: { day: { date: string; rows: NextRow[] } | null; place: string; onClose: () => void }) {
  const isMobile = useIsMobile()
  const title = day ? new Date(`${day.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' }) : ''
  const signUps = [...new Map((day?.rows ?? []).flatMap((r) => (r.minyan.signUp && signUpAction(r.minyan.signUp) ? [[signUpAction(r.minyan.signUp)!.href, r.minyan.signUp] as const] : []))).values()]
  const inside = day && (
    <div data-testid="davening-day-sheet">
      <p className="-mt-1 mb-2 text-[0.875rem] text-muted">{place}</p>
      {day.rows.map((r) => {
        const sub = [r.minyan.signUp ? 'Runs only if enough people sign up.' : null, noteText(r.minyan.notes)].filter(Boolean).join(' ')
        return (
          <div key={r.minyan.id} className="border-t border-slate-100 py-2.5 text-[0.9375rem] text-slate-900">
            {TEFILLAH_LABELS[r.minyan.tefillah]} <span className="font-semibold tabular-nums">{r.time}</span>
            {sub && <span className="block text-[0.8125rem] leading-snug text-slate-600">{sub}</span>}
            <JoinLink link={r.minyan.joinLink} what={TEFILLAH_LABELS[r.minyan.tefillah]} className="mt-0.5 block text-[0.875rem]" />
          </div>
        )
      })}
      {signUps.map((s, i) => (
        <div key={i} className="mt-2">
          <SignUpButton signUp={s} />
        </div>
      ))}
    </div>
  )
  return isMobile ? (
    <MobileSheet isOpen={!!day} onClose={onClose} title={title} fit draggable>
      {inside}
    </MobileSheet>
  ) : (
    <ActionDialog isOpen={!!day} onClose={onClose} title={title}>
      {inside}
    </ActionDialog>
  )
}

const weekdayOf = (date: string): DayKey => DAY_KEYS[new Date(`${date}T12:00:00Z`).getUTCDay()]


function Notes({ lines }: { lines: (string | null | undefined)[] }) {
  const shown = lines.filter((l): l is string => !!l)
  if (shown.length === 0) return null
  return (
    <div className="mt-2 space-y-1 text-[0.8125rem] leading-snug text-muted">
      {shown.map((l) => (
        <p key={l}>{l}</p>
      ))}
    </div>
  )
}

/** Under a box of times with minyanim that only run when enough sign up:
 *  which, and where to sign up. One box per place people sign up (almost
 *  always one), named as the box's times say them: "Maariv 9:45 PM"; or,
 *  when every minyan in the box is one and they sign up in one place, the
 *  box's `section` ("All weekday times"). `place`: every minyan at the
 *  place is one, and one box on top speaks for it.
 *
 *  Opened from a minyan (`tapped`), where to sign up is already at the
 *  top: that minyan isn't named again, and a box for the whole section
 *  that signs up in the same place says so without the button. */
function signUpBoxes(minyanim: Minyan[], { section, place = false, tapped }: { section?: string; place?: boolean; tapped?: Minyan }) {
  const hrefOf = (m: Minyan) => (m.signUp && signUpAction(m.signUp)?.href) ?? ''
  const groups = new Map<string, Minyan[]>()
  for (const m of minyanim) groups.set(hrefOf(m), [...(groups.get(hrefOf(m)) ?? []), m])
  const whole = !!section && groups.size === 1
  const tappedHref = tapped?.signUp ? hrefOf(tapped) : null
  return [...groups].flatMap(([key, g]) => {
    const named = whole ? g : g.filter((m) => m.id !== tapped?.id)
    if (named.length === 0) return []
    return [
      <SignUpBox
        key={key}
        names={[...new Set(named.map((m) => `${TEFILLAH_LABELS[m.tefillah]} ${timeText(m)}`))]}
        section={whole ? section : undefined}
        signUp={g[0].signUp!}
        allSignUp={place}
        button={!(whole && key === tappedHref)}
      />,
    ]
  })
}

/** The week as one small table, a column a tefillah, today's row marked. */
/** `marks` false when every time in it only runs when enough sign up:
 *  the box under it says so once, for all of them. */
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
  const note = noteText(row.notes)
  const sub = [at ? `${capital(when)}, this week` : null, note].filter(Boolean).join(' · ') || null
  return { key, group, name: TEFILLAH_LABELS[row.tefillah], time: at ?? when, sub, row }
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
function ShabbosRows({ items, marks = true }: { items: readonly ShabbosItem[]; marks?: boolean }) {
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
                {i.sub && <span className="mt-px block text-[0.78125rem] font-medium text-slate-500">{i.sub}</span>}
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
function SpecialTimes({ schedule }: { schedule: SpecialSchedule }) {
  const groups = new Map<string, SpecialSchedule['minyanim']>()
  for (const m of schedule.minyanim) {
    const label = m.on.map(scheduleDayText).join(', ')
    groups.set(label, [...(groups.get(label) ?? []), m])
  }
  return (
    <div className="mt-1" data-testid="davening-special-all">
      {[...groups].map(([label, rows]) => (
        <SpecialDay key={label} label={label} rows={rows} />
      ))}
    </div>
  )
}

/** One day's times in a schedule, under its name. */
function SpecialDay({ label, rows }: { label: string; rows: SpecialSchedule['minyanim'] }) {
  return (
    <div className="border-t border-slate-100 py-1.5 first:border-t-0">
      <p className="text-[0.8125rem] font-semibold text-muted">{label}</p>
      {[...rows]
        .sort((a, b) => TEFILLAH_ORDER.indexOf(a.tefillah) - TEFILLAH_ORDER.indexOf(b.tefillah) || (clockMinutes(a.time) ?? 1440) - (clockMinutes(b.time) ?? 1440))
        .map((m) => {
          const note = noteText(m.notes)
          return (
            <div key={m.id} className="grid grid-cols-[9.5rem_1fr] gap-2.5 py-0.5 text-[0.9375rem]">
              <span className="font-semibold text-slate-900">{TEFILLAH_LABELS[m.tefillah]}</span>
              <span className="text-slate-900">
                <b>{timeText(m)}</b>
                {note ? <span className="text-muted"> · {note}</span> : null}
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
