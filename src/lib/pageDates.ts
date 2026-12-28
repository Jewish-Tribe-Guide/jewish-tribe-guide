// ─────────────────────────────────────────────────────────────────────────────
// Does a page write a date that is still to come?
//
// A shul's page is read again when a new week comes into view, for that
// week's dated times (pageFingerprint, listingPageRun.ts). A page of
// usual times only has none: read again with nothing changed, it can only
// say the same or say it wrong. Mekor Habracha's davening page, the same
// words as the week before, was read again on Dec 28 and two of its lines
// were filed as no longer there (the owner: "If nothing changed why would
// we read").
//
// So this says, by code alone, whether a page's words name a day still to
// come: a month and a day ("January 3", "Jan. 3rd", "3 January"), a month
// and a year ("January 2027", a calendar's heading), or a day in figures
// ("1/3", "1/3/27"; not "1/2 hour"). A date with no year is taken as the one nearest
// today, so "July 22nd" on a page read in December is last summer's.
// Dates gone by don't count: a page that still shows last summer's fast
// day timetable names nothing a new week could bring into view.
//
// Erring toward yes costs a read; erring toward no could miss a week, so
// anything that might be a date counts.
// ─────────────────────────────────────────────────────────────────────────────

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const MONTH = '(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?'
const DAY = '(\\d{1,2})(?:st|nd|rd|th)?'
const MONTH_DAY = new RegExp(`\\b${MONTH}\\s+${DAY}(?!\\d|:\\d)(?:,?\\s+(\\d{4})\\b)?`, 'gi')
const DAY_MONTH = new RegExp(`\\b${DAY}\\s+(?:of\\s+)?${MONTH}(?![a-z])(?:,?\\s+(\\d{4})\\b)?`, 'gi')
const MONTH_YEAR = new RegExp(`\\b${MONTH}\\s+(\\d{4})\\b`, 'gi')
const FIGURES = /(?<![\d/.:-])(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?(?![\d/:]|\s*(?:an?\s+)?(?:hours?|hrs?)\b)/g

const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const real = (y: number, m: number, d: number) => m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate()

/** The day a month and day with no year stands for: of last year's, this
 *  year's and next year's, the one nearest today. */
function nearest(m: number, d: number, today: string): string | null {
  const now = Date.parse(`${today}T12:00:00Z`)
  const year = Number(today.slice(0, 4))
  let best: string | null = null
  let gap = Infinity
  for (const y of [year - 1, year, year + 1]) {
    if (!real(y, m, d)) continue
    const away = Math.abs(Date.parse(`${iso(y, m, d)}T12:00:00Z`) - now)
    if (away < gap) [best, gap] = [iso(y, m, d), away]
  }
  return best
}

/** Whether these words name a day that is today or later. */
export function writesComingDates(text: string, today: string): boolean {
  const month = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1
  const coming = (m: number, d: number, year: string | undefined) => {
    const y = year ? (year.length === 2 ? 2000 + Number(year) : Number(year)) : null
    const date = y ? (real(y, m, d) ? iso(y, m, d) : null) : nearest(m, d, today)
    return !!date && date >= today
  }
  for (const m of text.matchAll(MONTH_DAY)) if (coming(month(m[1]), Number(m[2]), m[3])) return true
  for (const m of text.matchAll(DAY_MONTH)) if (coming(month(m[2]), Number(m[1]), m[3])) return true
  // A month and a year: any of it still to come.
  for (const m of text.matchAll(MONTH_YEAR)) if (`${m[2]}-${String(month(m[1])).padStart(2, '0')}` >= today.slice(0, 7)) return true
  for (const m of text.matchAll(FIGURES)) if (coming(Number(m[1]), Number(m[2]), m[3])) return true
  return false
}
