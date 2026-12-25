// The events exam (Dec 25; the user: "Start the exam"): today's events
// reader run over saved events pages, and marked against what was judged.
// The reader is the live one (readEventsSource, then the AI for a page of
// words, then eventsToKeep), as the nightly watch reads a source.
//
//   npx tsx scripts/exam/events.mts save <set> <timezone> <url> [<url> …]   save pages as cases
//   npx tsx scripts/exam/events.mts [readings] [--only <part of an id>] [--set <set>]
//   npx tsx scripts/exam/events.mts lines <part of an id>                    a page's words, for judging
//
// A case (exam/events/pages/<id>.json) is everything the reader was given
// when the page was saved: each address it fetched and what came back, the
// page as a browser drew it, and the day. A run answers the reader from
// those, so the result doesn't depend on what the site says today. It
// asks the AI afresh (only for a page of words), so two runs can differ
// by a line: each page is read `readings` times (default 2) and a line is
// said with how many gave it.
//
// What was judged (exam/events/judged/<id>.json): `right` and `wrong` are lines the reader gave,
// `missed` are events on the page it didn't give. Each is
// "<date> <time or all day> | <title>"; a line is its day and its title,
// with its time: a right title at a wrong time is a wrong line. `by` says
// who judged ("person" or "claude").
//
// The pages are other people's, and a calendar can name people (a bar
// mitzvah, a shiva): exam/events/ is git-ignored, as exam/kosher-match is.
// It reads no database. A run still looks each saved address up (DNS).

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if (target.includes('supabase')) throw new Error(`Exam: refused ${target}`)
  return realFetch(input, init)
}) as typeof fetch

type Saved = { status: number; type: string; location: string | null; body: string }
type Judged = { by: 'person' | 'claude' | null; right: string[]; wrong: string[]; missed: string[]; note?: string }
type Case = { id: string; set: string; url: string; timezone: string; capturedAt: number; today: string; fetched: Record<string, Saved>; drawn: { url: string; body: string } | null; judged: Judged }

const dir = path.resolve('exam', 'events', 'pages')
const args = process.argv.slice(2)
const flag = (name: string) => {
  const at = args.indexOf(name)
  return at >= 0 ? args[at + 1] : null
}
const apiKey = process.env.OPENAI_API_KEY
if (!apiKey) {
  console.error('Needs OPENAI_API_KEY.')
  process.exit(1)
}

const { readEventsSource } = await import('../../src/lib/eventsRun')
const { entryWhen, eventsToKeep, titleKey } = await import('../../src/lib/eventsWatch')
const { readEventsPage, pageTextEntries } = await import('../../src/lib/eventsPageReader')
const { htmlToText } = await import('../../src/lib/menuReader')
const { dayInTimezone } = await import('../../src/lib/isoDay')

/** A page without what the reader never reads and a repository shouldn't
 *  hold: styles, drawings, pictures written into the page. Scripts stay:
 *  a page's own event data is in them. */
const slim = (body: string) =>
  body
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/data:[a-z]+\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi, '')

// A line is the event as the watch would file it: its day, and its times
// as the When field holds them (entryWhen), not as the page wrote them.
const lineOf = (e: { date: string; time: string | null; end?: string | null; title: string }) => {
  const when = entryWhen(e as never) as { date: string; start?: string; end?: string }
  return `${when.date} ${when.start ? `${when.start}${when.end ? `–${when.end}` : ''}` : 'all day'} | ${e.title.replace(/\s+/g, ' ').trim()}`
}
/** A line's day, title and time, however its title is spaced or cased. */
export const keyOf = (line: string) => {
  const [when, ...rest] = line.split(' | ')
  return `${when.trim().toLowerCase()}|${titleKey(rest.join(' | '))}`
}

async function readCase(c: Case, readings: number): Promise<{ lines: Map<string, { line: string; seen: number }>; dropped: Set<string>; kind: string; failed?: string }> {
  const fetchImpl = (async (input: RequestInfo | URL) => {
    const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    const got = c.fetched[target]
    if (!got) return new Response('', { status: 404 })
    return new Response(got.status >= 300 && got.status < 400 ? null : got.body, { status: got.status, headers: { 'content-type': got.type, ...(got.location ? { location: got.location } : {}) } })
  }) as typeof fetch
  const render = async () => (c.drawn ? { url: c.drawn.url, body: c.drawn.body, title: '', frames: [] } : null)
  const read = await readEventsSource(c.url, { timezone: c.timezone, today: c.today, fetchImpl, render: render as never })
  const lines = new Map<string, { line: string; seen: number }>()
  const dropped = new Set<string>()
  if (!read.ok) return { lines, dropped, kind: 'not read', failed: read.error }
  const add = (entries: Parameters<typeof eventsToKeep>[0]) => {
    const kept = eventsToKeep(entries, c.today)
    for (const e of entries) if (!kept.includes(e) && e.date >= c.today) dropped.add(lineOf(e))
    for (const e of kept) {
      const line = lineOf(e)
      const had = lines.get(keyOf(line))
      lines.set(keyOf(line), { line: had?.line ?? line, seen: (had?.seen ?? 0) + 1 })
    }
  }
  if (!read.text) {
    add(read.entries)
    for (const l of lines.values()) l.seen = readings
    return { lines, dropped, kind: read.kind ?? 'nothing by code' }
  }
  for (let i = 0; i < readings; i++) add(pageTextEntries(await readEventsPage(read.text, { title: read.title, apiKey: apiKey! }).catch(() => []), c.today))
  return { lines, dropped, kind: 'words, read by the AI' }
}

if (args[0] === 'save') {
  const [, set, timezone, ...urls] = args
  if (!set || !timezone || !urls.length) {
    console.error('Usage: npx tsx scripts/exam/events.mts save <set> <timezone> <url> [<url> …]')
    process.exit(1)
  }
  const { pageRenderer } = await import('../../src/lib/renderPage')
  const renderer = pageRenderer()
  mkdirSync(dir, { recursive: true })
  for (const url of urls) {
    const fetched: Case['fetched'] = {}
    let drawn: Case['drawn'] = null
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      const res = await realFetch(input, init)
      const body = res.status >= 300 && res.status < 400 ? '' : await res.clone().text().catch(() => '')
      fetched[target] = { status: res.status, type: res.headers.get('content-type') ?? '', location: res.headers.get('location'), body: slim(body) }
      return new Response(res.status >= 300 && res.status < 400 ? null : fetched[target].body, { status: res.status, headers: res.headers })
    }) as typeof fetch
    const render = async (u: string) => {
      const got = renderer.render ? await renderer.render(u) : null
      if (got) drawn = { url: got.url, body: slim(got.body) }
      return got && drawn ? { ...got, body: (drawn as { body: string }).body } : got
    }
    const capturedAt = Date.now()
    const today = dayInTimezone(timezone, capturedAt)
    const read = await readEventsSource(url, { timezone, today, fetchImpl, render: render as never }).catch((e) => ({ ok: false as const, error: String(e) }))
    const host = new URL(url).hostname.replace(/^www\./, '')
    const id = `${set}-${host.replace(/[^a-z0-9]+/gi, '-')}${new URL(url).pathname.replace(/[^a-z0-9]+/gi, '-').replace(/-+$/, '')}`.toLowerCase()
    const c: Case = { id, set, url, timezone, capturedAt, today, fetched, drawn, judged: { by: null, right: [], wrong: [], missed: [] } }
    const file = path.join(dir, `${id}.json`)
    // A page saved again keeps what was judged on it only when asked: its events have moved on.
    writeFileSync(file, `${JSON.stringify(c)}\n`)
    const size = Math.round(JSON.stringify(c).length / 1024)
    console.log(`${read.ok ? (read.text ? 'words' : (read.kind ?? 'nothing by code')) : `NOT READ (${read.error})`}  ${id}  ${Object.keys(fetched).length} fetched${drawn ? ', drawn' : ''}, ${size} KB`)
  }
  await Promise.race([renderer.close(), new Promise((r) => setTimeout(r, 5000))])
  process.exit(0)
}

const cases = existsSync(dir)
  ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(path.join(dir, f), 'utf8')) as Case)
  : []
if (!cases.length) {
  console.error('No cases in exam/events/pages. Save some: npx tsx scripts/exam/events.mts save <set> <timezone> <url> …')
  process.exit(1)
}

// What was judged is kept beside the pages, one small file a page
// (exam/events/judged/<id>.json), so it can be read and written without
// the page itself.
const judgedDir = path.resolve('exam', 'events', 'judged')
for (const c of cases) {
  const file = path.join(judgedDir, `${c.id}.json`)
  if (existsSync(file)) c.judged = { by: null, right: [], wrong: [], missed: [], ...(JSON.parse(readFileSync(file, 'utf8')) as Partial<Judged>) }
}

if (args[0] === 'lines') {
  for (const c of cases.filter((x) => x.id.includes(args[1] ?? ''))) {
    const body = c.drawn?.body ?? c.fetched[c.url]?.body ?? Object.values(c.fetched).find((f) => f.status === 200)?.body ?? ''
    console.log(`## ${c.id} (${c.url}), saved ${c.today}\n${/^BEGIN:VCALENDAR/m.test(body) ? body.slice(0, 6000) : htmlToText(body)}\n`)
  }
  process.exit(0)
}

const readings = Number(args.find((a) => /^\d+$/.test(a)) ?? 2) || 2
const only = flag('--only')
const set = flag('--set')
const total = { pages: 0, right: 0, rightKept: 0, wrong: 0, wrongStill: 0, missed: 0, missedNow: 0, unjudged: 0, read: 0, unsteady: 0 }
const run: Record<string, { kind: string; read: string[]; failed?: string }> = {}
for (const c of cases) {
  if ((only && !c.id.includes(only)) || (set && c.set !== set)) continue
  const got = await readCase(c, readings)
  const read = [...got.lines.values()].sort((a, b) => a.line.localeCompare(b.line))
  const keys = new Set(got.lines.keys())
  const right = new Set(c.judged.right.map(keyOf))
  const wrong = new Set(c.judged.wrong.map(keyOf))
  const lost = c.judged.right.filter((l) => !keys.has(keyOf(l)))
  const found = c.judged.missed.filter((l) => keys.has(keyOf(l)))
  const unjudged = read.filter((l) => !right.has(keyOf(l.line)) && !wrong.has(keyOf(l.line)) && !c.judged.missed.some((m) => keyOf(m) === keyOf(l.line)))
  const still = read.filter((l) => wrong.has(keyOf(l.line)))
  const unsteady = read.filter((l) => l.seen < readings)
  total.pages++
  total.read += read.length
  total.right += right.size
  total.rightKept += right.size - lost.length
  total.wrong += wrong.size
  total.wrongStill += still.length
  total.missed += c.judged.missed.length
  total.missedNow += found.length
  total.unjudged += unjudged.length
  total.unsteady += unsteady.length
  run[c.id] = { kind: got.kind, read: read.map((l) => l.line), ...(got.failed ? { failed: got.failed } : {}) }
  console.log(`\n${c.id}  [${c.set}; ${got.kind}${got.failed ? `: ${got.failed}` : ''}; judged by ${c.judged.by ?? 'nobody'}]  ${read.length} read`)
  for (const l of read) {
    const k = keyOf(l.line)
    console.log(`  ${right.has(k) ? 'right ' : wrong.has(k) ? 'WRONG ' : found.some((m) => keyOf(m) === k) ? 'found ' : '?     '}${l.line}${l.seen < readings ? `   (${l.seen} of ${readings} readings)` : ''}`)
  }
  for (const l of lost) console.log(`  LOST  ${l}`)
  // What the reader gave and the keeping rules left out, for a page of words: where a missed event went.
  if (got.kind === 'words, read by the AI') for (const l of [...got.dropped].sort()) console.log(`  left out by rule: ${l}`)
  for (const l of c.judged.missed.filter((m) => !keys.has(keyOf(m)))) console.log(`  miss  ${l}`)
}
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : 'none judged')
console.log(`\nevents: ${total.pages} pages, ${total.read} lines read (${readings} readings each; ${total.unsteady} not in every reading)`)
console.log(`  right lines still read: ${total.rightKept} of ${total.right} (${pct(total.rightKept, total.right)})`)
console.log(`  wrong lines still read: ${total.wrongStill} of ${total.wrong}`)
console.log(`  missed events now read: ${total.missedNow} of ${total.missed}`)
console.log(`  not judged: ${total.unjudged}`)
const runs = path.resolve('exam', 'runs')
mkdirSync(runs, { recursive: true })
const ranAt = new Date().toISOString()
writeFileSync(path.join(runs, `events-${ranAt.replace(/[:.]/g, '-')}.json`), `${JSON.stringify({ ranAt, readings, total, cases: run }, null, 1)}\n`)
process.exit(0)
