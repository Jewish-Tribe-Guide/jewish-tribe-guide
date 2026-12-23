// A schedule page for a season that has passed. Shuls leave old ones up:
// Bikur Cholim's site has this winter's page and, beside it, one headed
// "Shabbos Times Nov. 19, 2021 – Jan 6, 2022". Its weekday Shacharis
// times read like any usual times, and were taken as the shul's (Dec 23,
// the fourth set-aside batch: 5 of the batch's 9 wrong lines). The user:
// "we can fix this right?" The page says what it is for in its own
// heading, so code reads that, and the page isn't read.

const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?'
/** "Nov. 19, 2021 – Jan 6, 2022", "December 1 to March 5, 2022". */
const RANGE = new RegExp(`\\b${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?\\s*(?:[-–—]|\\bto\\b|\\bthrough\\b|\\bthru\\b)\\s*(${MONTH})\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, 'i')
/** The heading of a page of times. */
const OF_TIMES = /\btimes\b|\bschedule\b|\bzmanim\b|\bdavening\b|\bminyan(?:im)?\b|\bservices\b|\btefill?[ao][ht]?\b/i
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
/** How long after its last day a season's page is still let stand: a
 *  shul a few weeks late with the next one hasn't left an old page up. */
const GRACE_DAYS = 45
/** A page's heading is near its top, under the site's menu. */
const TOP_LINES = 60

/** The dates a page of times says it is for, when they ended long ago
 *  ("Nov. 19, 2021 – Jan 6, 2022"), else null. Only a heading near the
 *  top that names its times and a range with its year: a news item's
 *  date, a copyright line or "since 1921" says nothing of the kind. */
export function pastSeason(text: string, today: string): string | null {
  const lines = text.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, TOP_LINES)
  for (const line of lines) {
    if (line.length > 140 || !OF_TIMES.test(line)) continue
    const m = RANGE.exec(line)
    if (!m) continue
    const month = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1
    const ended = `${m[3]}-${String(month).padStart(2, '0')}-${m[2].padStart(2, '0')}`
    const stale = new Date(Date.parse(`${ended}T12:00:00Z`) + GRACE_DAYS * 86_400_000).toISOString().slice(0, 10)
    if (stale < today) return m[0]
  }
  return null
}
