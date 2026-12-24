// Builds the exam's cases from judged trials (Dec 22).
//
//   npx tsx scripts/exam/build.mts <kind> <judged-trial> [<judged-trial>…]
//
// A case is one page, saved as the reader got it, with what a person judged
// of the reader's lines. It is built from trials that saved the page itself
// (items/<id>/ours.json, with the listing, category and clock in meta.json)
// and were judged (marks.json). Several trials of the same capture add
// their marks together: a line is right or wrong as it was last judged.
//
// The repository is public, so a saved page loses its emails and phone
// numbers, and a listing keeps only what the reader reads against.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { minyanOf, withoutContacts, withoutContactsIn } from './score'
import { calendarLines, calendarWeeks, type CalendarEntry } from '../../src/lib/calendarFeed'
import { dayInTimezone } from '../../src/lib/isoDay'

const [kind, ...trials] = process.argv.slice(2)
if (!kind || !trials.length) {
  console.error('Usage: npx tsx scripts/exam/build.mts <kind> <judged-trial> [<judged-trial>…]')
  process.exit(1)
}
type Marks = Record<string, { lines?: Record<string, string>; missed?: string; missedTimes?: string; noTimes?: boolean; saved?: boolean; byClaude?: string[] }>
const out = path.resolve('exam', kind, 'cases')
mkdirSync(out, { recursive: true })

const first = path.resolve('trials', trials[0], 'items')
let built = 0
let lines = 0
for (const id of readdirSync(first).sort()) {
  const dir = path.join(first, id)
  if (!existsSync(path.join(dir, 'ours.json')) || !existsSync(path.join(dir, 'meta.json'))) continue
  const meta = JSON.parse(readFileSync(path.join(dir, 'meta.json'), 'utf8'))
  const saved = JSON.parse(readFileSync(path.join(dir, 'ours.json'), 'utf8')) as { url?: string; text?: string | null; pdf?: string | null; error?: string; contacts?: unknown } & Record<string, unknown>
  if (saved.error || (!saved.text && !saved.pdf) || !meta.listing || !meta.reads) continue
  // Each trial's marks in turn, the later one's word standing.
  const judged = new Map<string, string>()
  const notes: string[] = []
  const claudeOnly = new Set<string>()
  let seen = false
  for (const t of trials) {
    const file = path.resolve('trials', t, 'marks.json')
    if (!existsSync(file)) continue
    const mine = (JSON.parse(readFileSync(file, 'utf8')) as Marks)[id]
    if (!mine?.saved) continue
    seen = true
    for (const [line, mark] of Object.entries(mine.lines ?? {})) {
      judged.set(line, mark)
      // Whose mark it is, as it was last judged: Claude's first pass that
      // nobody looked at (judge.mts lists those in `byClaude`), or a
      // person's. The exam says the two apart (Dec 22).
      if (mine.byClaude?.includes(line)) claudeOnly.add(line)
      else claudeOnly.delete(line)
    }
    for (const n of [mine.missedTimes, mine.missed]) if (n?.trim() && !notes.includes(n.trim())) notes.push(n.trim())
  }
  if (!seen) continue
  // What the reader itself gave in those trials. The judging page also
  // showed what two other services' copies of the page read as, and a
  // person marked those lines too: a right line the reader never gave is
  // a gap to close, not something it has lost.
  const ours = new Set<string>()
  for (const t of trials) {
    const file = path.resolve('trials', t, 'items', id, 'read-ours.json')
    if (existsSync(file)) for (const l of (JSON.parse(readFileSync(file, 'utf8')) as { read?: string[] }).read ?? []) ours.add(minyanOf(withoutContacts(l)))
  }
  const key = meta.reads.key as string | undefined
  const keep = ['id', 'category', 'name', 'address', 'website', 'anchorId', 'distance', 'geo', 'denomination', 'nusach', ...(key ? [key, `${key}_schedules`] : meta.reads.keys ?? []), ...(meta.reads.notes ?? [])]
  const listing = Object.fromEntries(keep.filter((k) => meta.listing[k] !== undefined).map((k) => [k, meta.listing[k]]))
  // A judged line can quote the page ("Email … for link"): the same is
  // taken out of it, so it still matches what the saved page reads as.
  const allRight = [...judged].filter(([, m]) => m === 'right').map(([l]) => withoutContacts(l))
  const right = allRight.filter((l) => ours.has(minyanOf(l)))
  const rightElsewhere = allRight.filter((l) => !ours.has(minyanOf(l)))
  const wrong = [...judged].filter(([, m]) => m === 'wrong').map(([l]) => withoutContacts(l))
  // A calendar's weeks as a page is saved today. These pages were saved at
  // 2:02 PM on Dec 20, an hour before calendars began to be read for this
  // week and next every day (until then next week came only from
  // Thursday), so they hold one week, and the reader was marked down for
  // the Shabbos of Jan 2 it was never shown. Each saved its calendar's
  // services two months on, and the missing week is laid out from those,
  // by the same code that lays out a week when a page is saved.
  const services = (saved.calendar as { services?: CalendarEntry[] } | undefined)?.services
  const weeksAdded: string[] = []
  if (services?.length) {
    const today = dayInTimezone(meta.where.timezone, Number(meta.capturedAt))
    const had = (saved.weeks as { sunday: string }[] | undefined) ?? []
    const now = calendarWeeks(today).map((w) => had.find((h) => h.sunday === w.sunday) ?? (weeksAdded.push(w.sunday), { ...w, lines: calendarLines(services, w.from, w.to) }))
    if (weeksAdded.length && now.some((w) => (w as { lines: string[] }).lines.length)) saved.weeks = now
    else weeksAdded.length = 0
  }
  const one = {
    id,
    place: meta.shul,
    url: meta.url,
    /** The moment the page was saved: the reader is run as of then. */
    capturedAt: Number(meta.capturedAt),
    communityName: meta.communityName,
    where: meta.where,
    reads: meta.reads,
    category: { id: meta.category.id, label: meta.category.label, detailFields: meta.category.detailFields },
    // The listing and the page in one pass, so a link the listing already
    // has stands under the same made-up name on the page.
    // All of what the reader was handed, not only its words: a calendar's
    // weeks and services and a page's pictures come with it, and without
    // them the reader was marked down for Jan 2's Shabbos on four pages it
    // had never been shown (the first build, Dec 22). Not its phones and
    // emails, which the reader of times doesn't use.
    ...withoutContactsIn({ listing, source: { ...Object.fromEntries(Object.entries(saved).filter(([k]) => k !== 'contacts' && k !== 'pdf')), url: saved.url ?? meta.url, text: saved.text ?? null } }),
    pdf: saved.pdf ?? null,
    judged: { right, wrong, ...(rightElsewhere.length ? { rightElsewhere } : {}), ...(notes.length ? { missed: notes } : {}), ...(claudeOnly.size ? { byClaude: [...claudeOnly].map((l) => withoutContacts(l)) } : {}) },
    judgedIn: trials,
    ...(weeksAdded.length ? { weeksAdded: `The week${weeksAdded.length > 1 ? 's' : ''} of ${weeksAdded.join(' and ')} laid out from the calendar’s services saved with the page, as a page saved since Dec 20 has them.` } : {}),
  }
  writeFileSync(path.join(out, `${id}.json`), `${JSON.stringify(one, null, 1)}\n`)
  built++
  lines += allRight.length + wrong.length
}
console.log(`${built} cases, ${lines} judged lines, in exam/${kind}/cases`)
