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

/** The dated boxes must hold at least this share of the page's words, so a
 *  small calendar beside a page's own times never cuts the page away. */
const GRID_SHARE = 0.5

const DATED = /<[a-z][a-z0-9]*\b[^>]*?\b(?:href="[^"]*?|data-date=")(\d{4}-\d\d-\d\d)\b[^>]*>/gi

/**
 * The page with only its boxes from `from` to `to`, and what comes before
 * the first box (the month's heading). Unchanged when it isn't a month of
 * boxes one day after another, or the days asked for are all of it.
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
  if (htmlToText(html.slice(gridStart, gridEnd)).length < GRID_SHARE * htmlToText(html).length) return html
  const start = marks.find((x) => x.date >= from)
  if (!start) return html
  const end = marks.find((x) => x.date > to)
  if (start.at === gridStart && !end) return html
  return html.slice(0, gridStart) + html.slice(start.at, end?.at ?? html.length)
}

function nextDay(date: string): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
}
