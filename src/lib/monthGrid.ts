// A page that is a month of dated boxes, cut to the days being read.
//
// Pure: no network. listingPageRun.ts cuts a page with it before its text
// is read.
//
// Dec 19: New Rochelle's calendar (ShulCloud's cal.php) gives the whole
// month, from the Sunday before the 1st. Read whole, the AI stopped at
// Wednesday in 4 reads of 4 and never gave Thursday to Shabbos; given the
// month from this week's Sunday, it gave every day to next Shabbos in 2 of
// 2. Each box links to its own date ("cal.php?view=day&cal_date=
// 2026-12-13"), as calendar pages commonly do, or carries it as
// data-date, so the boxes are found by those and not by any one site's
// look.

import { htmlToText } from '@/lib/menuReader'

/** Fewer dated boxes than this, it isn't a month. */
const MONTH_DAYS = 21

/** The dated boxes must hold at least this share of the page's words, or
 *  of its clock times, so a small calendar beside a page's own times never
 *  cuts the page away. Times too: West Hartford's month of minyanim was
 *  48% of its words beside a long menu, but nearly all its times (Dec 19). */
const GRID_SHARE = 0.5

const CLOCK = /\b\d{1,2}:\d\d(?!\d)/g

/** A drop-down's choices are a form, never the page's words: ShulCloud's
 *  calendar carries its filters' date choices twice ("_ months from now"),
 *  enough to make Great Neck's month under half its words (Dec 19). */
const FORM_CHOICES = /<select\b[\s\S]*?<\/select\s*>/gi

const DATED = /<[a-z][a-z0-9]*\b[^>]*?\b(?:href="[^"]*?|data-date=")(\d{4}-\d\d-\d\d)\b[^>]*>/gi

/**
 * The page with only its boxes from `from` to `to`, and what comes before
 * the first box (the month's heading), each box opening with its own date
 * written out. Unchanged when it isn't a month of boxes one day after
 * another.
 *
 * The date is written out because a box's own heading doesn't say it to
 * a reader: ShulCloud's reads "20 Tevet 10", the day of the month beside
 * the Hebrew date, and the AI took the month's first row for the first
 * week asked (Dec 19: Great Neck's and West Hartford's Dec 20-24 were
 * their Dec 6-10).
 */
export function withinItsDays(html: string, from: string, to: string): string {
  const found: { date: string; at: number }[] = []
  for (const m of html.matchAll(DATED)) if (!found.some((x) => x.date === m[1])) found.push({ date: m[1], at: m.index })
  // The longest run of days one after another: the month's own boxes,
  // without its links to the months before and after.
  let marks: typeof found = []
  for (let i = 0, run: typeof found = []; i < found.length; i++) {
    run = run.length && found[i].date === nextDay(run.at(-1)!.date) ? [...run, found[i]] : [found[i]]
    if (run.length > marks.length) marks = run
  }
  if (marks.length < MONTH_DAYS) return html
  const [gridStart, gridEnd] = [marks[0].at, marks.at(-1)!.at]
  const text = (part: string) => htmlToText(part.replace(FORM_CHOICES, ' '))
  const [grid, page] = [text(html.slice(gridStart, gridEnd)), text(html)]
  const times = (t: string) => t.match(CLOCK)?.length ?? 0
  if (grid.length < GRID_SHARE * page.length && !(times(page) && times(grid) >= GRID_SHARE * times(page))) return html
  const start = marks.find((x) => x.date >= from)
  if (!start) return html
  const end = marks.find((x) => x.date > to)
  const kept = marks.filter((x) => x.at >= start.at && (!end || x.at < end.at))
  const boxes = kept.map((x, i) => `<p>${dayName(x.date)}:</p>` + html.slice(x.at, kept[i + 1]?.at ?? end?.at ?? html.length))
  return html.slice(0, gridStart) + boxes.join('')
}

/** "Sunday, December 20, 2026", as a person would write the day. */
export function dayName(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
}

function nextDay(date: string): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
}
