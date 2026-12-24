
// ── Eruvim and their status (Oct 7) ─────────────────────────────────────────
// Each eruv's own site is the authority. The guide reads the page the eruv
// posts its status on, keeps the words it found, and says when it checked:
// "Up for this Shabbos · Checked 2:55 PM · every 15 minutes until candle
// lighting". It never decides a status itself.
//
// Rules, agreed with the user on the canvas (page "eruv"):
//   - The eruv's own "up", dated or not, is up, with the time the guide
//     checked. An eruv that dates each week's post (statusDated: Lower
//     Merion) is taken at its date: on Friday and Shabbos, last week's
//     "up" is "Not posted yet this week". Sunday to Thursday it is "Up last
//     Shabbos", in grey (the user, Oct 18: amber all week read as the guide
//     failing to read it). Anything older is "Not posted yet this week".
//   - A page that says both up and down, neither, or can't be read is never
//     shown as up.
//   - Down always shows as down.
//   - An eruv that announces its status by email (Northeast, Elkins Park:
//     the user, Oct 19) has no page to read again, so its last email stands
//     only through the Shabbos it was sent for: an email from that week's
//     Sunday to Shabbos. After it, Sunday to Thursday say "Up last Shabbos"
//     (or "Down last Shabbos") in grey, and Friday and Shabbos "Not posted
//     yet this week", the way Lower Merion's dated post does. Never a stale
//     "up", and, since nothing reads it again, never a stale "down" either.

export type EruvStatus = 'up' | 'down' | 'unknown'

/** A listing's Status, as /api/eruv gives it to visitors' screens: the
 *  live reading of its Status field, and only enough of the listing to draw
 *  a line for it (its name, its page, its phone for when there's no
 *  status). Not a copy of the listing (tracker 110, Nov 30): its other
 *  fields are the listing's, read as any page's are. */
export type Eruv = {
  /** Its listing's id. */
  id: string
  /** The page it's listed on (any page with a Status or Map field). */
  category: string
  name: string
  /** Its page's phone field (contactKeysOf), whatever the field is called. */
  hotline: string | null
  /** The page it posts its status on; null when it has none (a hotline). */
  statusUrl: string | null
  /** Its status comes by email instead (an admin gave its sending address,
   *  which isn't public): eruvEmail.ts. */
  statusEmailed?: boolean
  /** Posts a dated status each week, so an old date means not posted yet. */
  statusDated: boolean
  status: EruvStatus | null
  /** The words the status was read from: "The Eruv is Up!". */
  statusWords: string | null
  /** The date the eruv put on its post (YYYY-MM-DD), when it gives one. */
  statusPostedOn: string | null
  /** The last time the guide read the page properly. */
  statusCheckedAt: string | null
  /** The last time a read failed, and why; newer than statusCheckedAt means
   *  the status shown is no longer current. */
  statusErrorAt: string | null
  statusError: string | null
  /** Up or down as a visitor said it, approved by an admin, while it stands:
   *  until the eruv posts something new (board G2, Nov 30). */
  statusSaid?: { status: 'up' | 'down'; at: string }
  /** The id it had in the old eruv table (`center-city`), so a link or a
   *  saved eruv from before still finds it (eruvStore.ts). */
  legacyId?: string
}

// ── Reading a page ──────────────────────────────────────────────────────────

/** A page's words, without its scripts, styles and tags. */
export function pageText(html: string): string {
  return html
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#39;|&rsquo;|&apos;/gi, '’')
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** The first date written out in English in `text`: "Oct 2nd 2026",
 *  "August 28, 2026". YYYY-MM-DD, or null. */
export function firstDate(text: string): string | null {
  return datesIn(text)[0]?.date ?? null
}

/** Every date written out in `text`, in order, with where it starts. A
 *  Shabbos written as two days ("December 18-19, 2026") is its first. */
function datesIn(text: string): { date: string; index: number }[] {
  const out: { date: string; index: number }[] = []
  for (const m of text.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s*[-–]\s*\d{1,2})?,?\s+(\d{4})\b/gi)) {
    const date = dateOf(m)
    if (date) out.push({ date, index: m.index ?? 0 })
  }
  return out
}

function dateOf(m: RegExpMatchArray): string | null {
  const month = MONTHS.indexOf(m[1].toLowerCase()) + 1
  const day = Number(m[2])
  if (day < 1 || day > 31) return null
  return `${m[3]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export type StatusReading = { status: EruvStatus; words: string | null; postedOn: string | null }

/** What an eruv's page says: "The Center City Eruv is currently up",
 *  "The Eruv is UP!". Every such sentence on the page must agree; if one
 *  says up and another down, or none is found, it's unknown. The date is
 *  the first one written after the first sentence (Lower Merion's "Oct 2nd
 *  2026"; Center City's "Last updated: Friday, August 28, 2026").
 *
 *  A sentence that only supposes a status isn't one: Northeast's weekly
 *  email says "Don't assume the Eruv is down if you don't get an email
 *  message", which made its every "up" unclear (Oct 23). */
export function readStatus(text: string): StatusReading {
  const found = [...text.matchAll(/(?:\bthe\s+(?:[\w’'-]+\s+){0,3})?\beruv\s+is\s+(?:currently\s+|now\s+)?(up|down)\b[!.]?/gi)].filter((m) => !supposes(text.slice(0, m.index)))
  const statuses = new Set(found.map((m) => m[1].toLowerCase() as 'up' | 'down'))
  const first = found[0]
  if (!first) return { status: 'unknown', words: null, postedOn: null }
  const said = first[1].toLowerCase() as 'up' | 'down'
  // A page that keeps its past weeks (a list of weekly posts, newest
  // first: Los Angeles, Berkeley and Highland Park post this way, Dec
  // 23) says its status once a week, each with its own date. The newest
  // is the status; an older week that was down doesn't make it unclear.
  if (found.length > 1) {
    const dates = found.map((m, i) => ownDate(text, m, found[i - 1], found[i + 1]))
    const newest = dates[0] && dates.slice(1).every((d) => d && d < dates[0]!)
    if (newest) return { status: said, words: first[0].trim(), postedOn: dates[0] }
    if (statuses.size !== 1) return { status: 'unknown', words: first[0].trim(), postedOn: null }
    // Agreeing sentences that aren't dated weeks: one page saying it twice.
    return { status: said, words: first[0].trim(), postedOn: firstDate(after(text, first, 240)) ?? dates[0] }
  }
  return { status: said, words: first[0].trim(), postedOn: firstDate(after(text, first, 240)) }
}

const after = (text: string, m: RegExpMatchArray, most: number) => text.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + most)

/** One weekly post's own date: written right after its sentence ("The
 *  eruv is UP for December 18-19, 2026"), or else the last one above it
 *  and below the post before ("December 18, 2026 : 10:04 am … The Eruv is
 *  UP"). Never a date from the far side of another post's sentence. */
function ownDate(text: string, m: RegExpMatchArray, prev: RegExpMatchArray | undefined, next: RegExpMatchArray | undefined): string | null {
  const end = (m.index ?? 0) + m[0].length
  // Right after means joined to it ("… is UP for December 18"): the next
  // post's heading starts a few words on.
  const right = datesIn(text.slice(end, Math.min(end + 60, next?.index ?? text.length)))[0]
  if (right && right.index <= 10) return right.date
  const from = Math.max(prev ? (prev.index ?? 0) + prev[0].length : 0, (m.index ?? 0) - 300)
  return datesIn(text.slice(from, m.index ?? 0)).at(-1)?.date ?? null
}

/** Whether the sentence a status is in, up to it, only supposes it:
 *  "Don't assume", "if", "whether", "unless". */
function supposes(before: string): boolean {
  const sentence = before.slice(Math.max(before.lastIndexOf('.'), before.lastIndexOf('!'), before.lastIndexOf('?'), before.lastIndexOf('\n')) + 1)
  return /\b(assume|assuming|if|whether|unless)\b/i.test(sentence)
}

// ── When to read again ──────────────────────────────────────────────────────

const MINUTE = 60_000

/** Minutes from midnight and the date (YYYY-MM-DD) and weekday (0 = Sunday)
 *  at `now` in `tz`. */
export function localParts(now: Date, tz: string): { minutes: number; date: string; weekday: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  )
  return {
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
    date: `${parts.year}-${parts.month}-${parts.day}`,
    weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday),
  }
}

/** Friday or an Erev Yom Tov, from noon until candle lighting: the hours
 *  people check. `candlesToday` is today's candle lighting in minutes from
 *  midnight, or null when there's none today. */
export function inCheckingHours(now: Date, tz: string, candlesToday: number | null): boolean {
  if (candlesToday === null) return false
  const { minutes } = localParts(now, tz)
  return minutes >= 12 * 60 && minutes < candlesToday
}

/** How old a reading may be before the page is read again: 15 minutes in
 *  the checking hours, 3 hours otherwise. */
export function staleAfterMs(now: Date, tz: string, candlesToday: number | null): number {
  return inCheckingHours(now, tz, candlesToday) ? 15 * MINUTE : 180 * MINUTE
}

/** A read that failed is tried again after this long at most, not a whole
 *  window: one timeout (Lower Merion's from the live site, Oct 17, a page
 *  that answers in half a second) left "Couldn’t read their status" up for
 *  three hours. */
const RETRY_FAILED_MS = 15 * MINUTE

export function isStale(eruv: Pick<Eruv, 'statusUrl' | 'statusCheckedAt' | 'statusErrorAt'>, now: Date, tz: string, candlesToday: number | null): boolean {
  if (!eruv.statusUrl) return false
  const good = eruv.statusCheckedAt ? Date.parse(eruv.statusCheckedAt) : 0
  const failed = eruv.statusErrorAt ? Date.parse(eruv.statusErrorAt) : 0
  const wait = staleAfterMs(now, tz, candlesToday)
  return now.getTime() - Math.max(good, failed) >= (failed > good ? Math.min(wait, RETRY_FAILED_MS) : wait)
}

// ── What a visitor sees ─────────────────────────────────────────────────────

export type EruvTone = 'green' | 'amber' | 'red' | 'grey'
/** `from` is who says so, for the line under the status everywhere but
 *  the eruv's own page ("From the eruv’s website"); `checked` adds where
 *  and when, for that page (the user, Dec 16: the answer and its source,
 *  the time a tap away). */
export type EruvView = { tone: EruvTone; label: string; from: string | null; checked: string | null }

const FROM_SITE = 'From the eruv’s website'
const FROM_EMAIL = 'From the eruv’s email'
const FROM_VISITOR = 'From a visitor, approved by an admin'

/** The Sunday (YYYY-MM-DD) that starts the week `date` is in. */
export function weekStart(date: string, weekday: number): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - weekday)
  return d.toISOString().slice(0, 10)
}

/** Whether a post dated `now` is from a later week than one dated `was`
 *  (YYYY-MM-DD, weeks starting Sunday): the sign a page posts each week.
 *  A page that dates its post but keeps one date ("Last updated: Friday,
 *  August 28… Next update: As needed") never shows it. */
export function postedInLaterWeek(was: string | null | undefined, now: string | null | undefined): boolean {
  if (!was || !now) return false
  const sunday = (date: string) => weekStart(date, new Date(`${date}T12:00:00Z`).getUTCDay())
  return sunday(now) > sunday(was)
}

function timeOf(iso: string, now: Date, tz: string): string {
  const at = new Date(iso)
  const time = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(at)
  if (localParts(at, tz).date === localParts(now, tz).date) return time
  const day = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' }).format(at)
  return `${day} ${time}`
}

/** An eruv's status page as people say it: "centercityeruv.com". */
function siteOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, '') || null
  } catch {
    return null
  }
}

/** "Up for this Shabbos" and "From centercityeruv.com, 2:55 PM · every 15
 *  minutes until candle lighting": where the status was read, and when
 *  (the user, Oct 17: every "last checked" line says where the fact came
 *  from). A read that failed says only when it was tried. */
export function eruvView(eruv: Eruv, now: Date, tz: string, candlesToday: number | null): EruvView {
  const { date, weekday } = localParts(now, tz)
  const shabbosSide = weekday === 5 || weekday === 6
  const every = inCheckingHours(now, tz, candlesToday) ? 'every 15 minutes until candle lighting' : 'every 15 minutes on Fridays until candle lighting'
  const checkedLine = (iso: string | null) => (iso ? `Checked ${timeOf(iso, now, tz)} · ${every}` : null)
  const site = eruv.statusUrl ? siteOf(eruv.statusUrl) : null
  const readLine = (iso: string) => (site ? `From ${site}, ${timeOf(iso, now, tz)} · ${every}` : checkedLine(iso))

  // A visitor's word, approved, for the week it was said in: it says
  // whose it is and how long it holds.
  const said = eruv.statusSaid
  if (said && localParts(new Date(said.at), tz).date >= weekStart(date, weekday)) {
    const until = site ? `until ${site} posts again` : 'until the eruv posts again'
    const checked = `From a visitor, ${timeOf(said.at, now, tz)}, approved by an admin · ${until}`
    const from = FROM_VISITOR
    return said.status === 'down' ? { tone: 'red', label: shabbosSide ? 'Down this Shabbos' : 'Down', from, checked } : { tone: 'green', label: shabbosSide ? 'Up for this Shabbos' : 'Up', from, checked }
  }
  if (!eruv.statusUrl && eruv.statusEmailed) return emailedView(eruv, now, tz)
  if (!eruv.statusUrl) return { tone: 'grey', label: 'No status online', from: null, checked: null }
  const failedSince = eruv.statusErrorAt && (!eruv.statusCheckedAt || Date.parse(eruv.statusErrorAt) > Date.parse(eruv.statusCheckedAt))
  if (!eruv.statusCheckedAt || failedSince) return { tone: 'amber', label: 'Couldn’t read their status', from: null, checked: eruv.statusErrorAt ? checkedLine(eruv.statusErrorAt) : null }
  const checked = readLine(eruv.statusCheckedAt)
  const from = FROM_SITE
  if (eruv.status === 'down') return { tone: 'red', label: shabbosSide ? 'Down this Shabbos' : 'Down', from, checked }
  if (eruv.status !== 'up') return { tone: 'amber', label: 'Couldn’t read their status', from: null, checked }
  if (eruv.statusDated && (!eruv.statusPostedOn || eruv.statusPostedOn < weekStart(date, weekday))) {
    const lastWeek = !!eruv.statusPostedOn && eruv.statusPostedOn >= weekStart(date, weekday + 7)
    if (lastWeek && !shabbosSide) return { tone: 'grey', label: 'Up last Shabbos', from, checked }
    return { tone: 'amber', label: 'Not posted yet this week', from, checked }
  }
  return { tone: 'green', label: shabbosSide ? 'Up for this Shabbos' : 'Up', from, checked }
}

/** A row's line beside its status: nothing but the answer (the user, Dec
 *  16: the answer and its source, the time a tap away; a row's dates sit on
 *  the place), except a visitor's word, which says so since that changes
 *  how far you'd rely on it. */
export function eruvRowLine(eruv: Eruv, now: Date, tz: string): string | null {
  const { date, weekday } = localParts(now, tz)
  const said = eruv.statusSaid
  return said && localParts(new Date(said.at), tz).date >= weekStart(date, weekday) ? 'From a visitor' : null
}

/** An eruv whose status comes by email: its last email, for the week it
 *  was sent in only (the rules at the top). */
function emailedView(eruv: Eruv, now: Date, tz: string): EruvView {
  const { date, weekday } = localParts(now, tz)
  const shabbosSide = weekday === 5 || weekday === 6
  const fromLine = (iso: string) => `From the eruv’s email, ${timeOf(iso, now, tz)}`
  const failedSince = eruv.statusErrorAt && (!eruv.statusCheckedAt || Date.parse(eruv.statusErrorAt) > Date.parse(eruv.statusCheckedAt))
  if (failedSince) return { tone: 'amber', label: 'Couldn’t read their status', from: null, checked: fromLine(eruv.statusErrorAt!) }
  const notPosted: EruvView = { tone: 'amber', label: 'Not posted yet this week', from: eruv.statusCheckedAt ? FROM_EMAIL : null, checked: eruv.statusCheckedAt ? fromLine(eruv.statusCheckedAt) : null }
  if (!eruv.statusCheckedAt || (eruv.status !== 'up' && eruv.status !== 'down')) return notPosted
  const checked = fromLine(eruv.statusCheckedAt)
  const from = FROM_EMAIL
  const sentOn = eruv.statusPostedOn ?? localParts(new Date(eruv.statusCheckedAt), tz).date
  if (sentOn >= weekStart(date, weekday)) {
    return eruv.status === 'down' ? { tone: 'red', label: shabbosSide ? 'Down this Shabbos' : 'Down', from, checked } : { tone: 'green', label: shabbosSide ? 'Up for this Shabbos' : 'Up', from, checked }
  }
  const lastWeek = sentOn >= weekStart(date, weekday + 7)
  if (lastWeek && !shabbosSide) return { tone: 'grey', label: eruv.status === 'down' ? 'Down last Shabbos' : 'Up last Shabbos', from, checked }
  return notPosted
}

/** A phone number as dialled: "(215) 333-ERUV" → "2153333788". */
export function dialable(phone: string): string {
  const letters: Record<string, string> = { a: '2', b: '2', c: '2', d: '3', e: '3', f: '3', g: '4', h: '4', i: '4', j: '5', k: '5', l: '5', m: '6', n: '6', o: '6', p: '7', q: '7', r: '7', s: '7', t: '8', u: '8', v: '8', w: '9', x: '9', y: '9', z: '9' }
  const main = phone.split(/,|\s+option\b/i)[0]
  return main.replace(/[a-z]/gi, (c) => letters[c.toLowerCase()]).replace(/[^\d+]/g, '')
}

/** "Aug 28": a post's date as written (a calendar day, not a moment), or a
 *  moment as it fell where the community is. */
export function shortDay(iso: string, tz: string): string {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(iso)
  return new Date(dateOnly ? `${iso}T12:00:00Z` : iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: dateOnly ? 'UTC' : tz })
}

/** Whether `id` names this eruv: its listing's id, or the id it had in the
 *  old eruv table (`center-city`), which a link, a saved eruv, a pending
 *  suggestion or a watch's finding from before Nov 29 still carries. */
export function isEruv(e: Pick<Eruv, 'id' | 'legacyId'>, id: string | null | undefined): boolean {
  return !!id && (e.id === id || e.legacyId === id)
}
