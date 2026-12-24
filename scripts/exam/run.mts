// The exam (Dec 22): runs today's reader over every saved, judged page and
// marks it. The user: "if this is the product I want to make sure it's
// done right."
//
//   npm run exam                    every case of every kind
//   npm run exam -- shul-times      one kind
//   npm run exam -- --only <id>     one case (part of its id)
//   npm run exam -- --accept        keep this run as the one later runs are compared with
//   npm run exam -- shul-times --from exam/runs/<file>.json   mark a saved run again, reading nothing
//
// For each page: the lines judged right that are read again, the ones
// lost, the lines judged wrong that are still read, and the lines read
// that nobody has judged. Then the totals, and what changed since the
// accepted run (exam/<kind>/accepted.json). The page is the saved one and
// the clock is the moment it was saved, so nothing depends on the shul's
// site today. The AI is asked afresh each run, as the nightly watch asks
// (two readings that must agree, a third when they don't), so two runs can
// differ by a line: a change worth trusting shows up on more than one run.
//
// Reads only: the AI, and the calendar's zmanim for the saved dates.
// Anything aimed at the database is refused.

import { execSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { byJudge, changed, daysOf, scoreCase, totalOf, type CaseScore } from './score'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const apiKey = process.env.OPENAI_API_KEY
if (!apiKey) {
  console.error('The exam needs OPENAI_API_KEY (the reader’s own key).')
  process.exit(1)
}
const realFetch = globalThis.fetch
const examModel = process.env.EXAM_MODEL || null
const used = { calls: 0, in: 0, out: 0 }
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if (target.includes('supabase')) throw new Error(`Exam: refused ${target}`)
  // EXAM_MODEL=<model>: the same saved pages read by another AI model, to
  // see what a stronger one changes before paying for it (the user, Dec
  // 23). Only the model named in each request to the AI is swapped; the
  // tokens it used are added up for the cost. Never with --accept.
  if (examModel && target.includes('api.openai.com') && typeof init?.body === 'string') {
    const body = JSON.parse(init.body) as { model?: string }
    const res = await realFetch(input, { ...init, body: JSON.stringify({ ...body, model: examModel }) })
    const usage = ((await res.clone().json().catch(() => null)) as { usage?: { prompt_tokens?: number; completion_tokens?: number } } | null)?.usage
    used.calls++
    used.in += usage?.prompt_tokens ?? 0
    used.out += usage?.completion_tokens ?? 0
    return res
  }
  if (target.includes('api.openai.com')) {
    const res = await realFetch(input, init)
    const usage = ((await res.clone().json().catch(() => null)) as { usage?: { prompt_tokens?: number; completion_tokens?: number } } | null)?.usage
    used.calls++
    used.in += usage?.prompt_tokens ?? 0
    used.out += usage?.completion_tokens ?? 0
    return res
  }
  return realFetch(input, init)
}) as typeof fetch
process.on('exit', () => console.log(`AI: ${used.calls} requests, ${used.in} tokens in, ${used.out} out${examModel ? `, read with ${examModel}` : ''}`))

const { readPageFor } = await import('../../src/lib/listingPageRun')
const { readingMemo } = await import('../../src/lib/readingMemo')

type Run = { ranAt: string; commit: string; cases: Record<string, { read: string[]; failed?: string; seenOnce?: string[]; unread?: string[] }> }

const args = process.argv.slice(2)
const accept = args.includes('--accept')
if (accept && examModel) {
  console.error('EXAM_MODEL is for comparing: a run with it is never the accepted one.')
  process.exit(1)
}
const fromAt = args.indexOf('--from')
/** A saved run to mark again, with no reading (after the marking changes). */
const from: Run | null = fromAt >= 0 ? JSON.parse(readFileSync(args[fromAt + 1], 'utf8')) : null
const onlyAt = args.indexOf('--only')
const only = onlyAt >= 0 ? args[onlyAt + 1] : null
const kinds = args.filter((a, i) => !a.startsWith('--') && (onlyAt < 0 || i !== onlyAt + 1) && (fromAt < 0 || i !== fromAt + 1))
const root = path.resolve('exam')
const allKinds = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(path.join(root, d.name, 'cases'))).map((d) => d.name)

type Case = { id: string; place: string; url: string; capturedAt: number; communityName: string; where: unknown; reads: unknown; category: unknown; listing: unknown; source: { url: string; text: string | null }; pdf: string | null; judged: { right: string[]; wrong: string[]; rightElsewhere?: string[]; missed?: string[] } }

/** At most this many pages are read at once. */
const AT_ONCE = 4
async function each<T>(items: T[], work: (item: T) => Promise<void>) {
  const left = [...items]
  await Promise.all(Array.from({ length: AT_ONCE }, async () => { for (let next = left.shift(); next; next = left.shift()) await work(next) }))
}

const commit = (() => { try { return execSync('git rev-parse --short HEAD').toString().trim() } catch { return '' } })()
let failedAny = false
for (const kind of kinds.length ? kinds : allKinds) {
  const dir = path.join(root, kind)
  const cases = readdirSync(path.join(dir, 'cases')).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(path.join(dir, 'cases', f), 'utf8')) as Case).filter((c) => !only || c.id.includes(only))
  const acceptedFile = path.join(dir, 'accepted.json')
  const accepted: Run | null = existsSync(acceptedFile) ? JSON.parse(readFileSync(acceptedFile, 'utf8')) : null
  const run: Run = { ranAt: new Date().toISOString(), commit, cases: {} }
  console.log(`\n${kind}: ${cases.length} pages${accepted ? `, compared with the run accepted ${accepted.ranAt.slice(0, 10)} (${accepted.commit})` : ''}`)
  await each(cases, async (c) => {
    if (from) {
      run.cases[c.id] = from.cases[c.id] ?? { read: [], failed: 'not in the saved run' }
      return
    }
    try {
      // As the watch reads: two readings that agree (readingMemo.ts).
      const reading = await readPageFor(c.listing as never, c.category as never, c.reads as never, { ...c.source, pdf: c.pdf } as never, { apiKey, communityName: c.communityName, where: c.where as never, now: c.capturedAt, watchUrl: c.url, memo: readingMemo({}) })
      // What only one of the watch's readings saw, said to the admin on
      // the page's note and never read (seenByOne, Dec 23): kept with the
      // run, so a lost line that was flagged can be told from one nobody
      // would have heard of.
      const once = /Seen on one reading only: (.*?)\.(?: On the page|$)/.exec(reading.note ?? '')?.[1].split(/; (?=[A-Z][a-z]+(?:,| &| [A-Z]| \w{3}\b))/)
      // And the page's lines nothing was read from (unreadLines).
      const unread = /On the page, not read: (.*)\.$/.exec(reading.note ?? '')?.[1].split('”; “').map((l) => l.replace(/^“|”$/g, ''))
      run.cases[c.id] = { read: reading.read, ...(once?.length ? { seenOnce: once } : {}), ...(unread?.length ? { unread } : {}) }
    } catch (err) {
      run.cases[c.id] = { read: [], failed: err instanceof Error ? err.message : String(err) }
    }
  })
  const scores: CaseScore[] = []
  const who = { person: [0, 0], claude: [0, 0] }
  let gained = 0, lost = 0
  let flagged = 0, flags = 0, unreadLinesSaid = 0
  for (const c of cases) {
    const got = run.cases[c.id]
    const s = scoreCase(got.read, c.judged)
    scores.push(s)
    const by = byJudge(s, c.judged)
    for (const k of ['person', 'claude'] as const) for (const i of [0, 1]) who[k][i] += by[k][i]
    const since = changed(accepted?.cases[c.id]?.read, got.read)
    gained += since.gained.length
    lost += since.lost.length
    const clean = !got.failed && !s.rightLost.length && !s.wrongStill.length && !since.gained.length && !since.lost.length
    console.log(`${clean ? '  ✓' : '  ·'} ${c.place}  right ${s.rightKept.length}/${s.rightKept.length + s.rightLost.length}${s.wrongStill.length + s.wrongGone.length ? `  wrong still read ${s.wrongStill.length}/${s.wrongStill.length + s.wrongGone.length}` : ''}${s.gapClosed.length + s.gapOpen.length ? `  gaps closed ${s.gapClosed.length}/${s.gapClosed.length + s.gapOpen.length}` : ''}${s.unjudged.length ? `  not judged ${s.unjudged.length}` : ''}${got.failed ? `  FAILED: ${got.failed}` : ''}`)
    const onceDays = new Set((got.seenOnce ?? []).flatMap(daysOf))
    const wasFlagged = (l: string) => daysOf(l).every((d) => onceDays.has(d))
    flagged += s.rightLost.filter(wasFlagged).length
    flags += got.seenOnce?.length ?? 0
    for (const l of s.rightLost) console.log(`      lost (was right${wasFlagged(l) ? ', but said to the admin as seen on one reading' : ''}): ${l}`)
    for (const l of got.seenOnce ?? []) console.log(`      seen on one reading only: ${l}`)
    for (const l of got.unread ?? []) console.log(`      on the page, not read: ${l}`)
    unreadLinesSaid += got.unread?.length ?? 0
    for (const l of s.wrongStill) console.log(`      still wrong: ${l}`)
    for (const [was, is] of s.wrongMaybe) console.log(`      maybe still wrong (judged wrong with another note): “${was}” → “${is}”`)
    for (const l of s.gapClosed) console.log(`      gap closed (right, never read before): ${l}`)
    for (const l of s.gapOpen) console.log(`      gap (right on the page, never read): ${l}`)
    for (const l of s.unjudged) console.log(`      not judged: ${l}`)
    for (const [was, is] of s.reworded) console.log(`      same minyan, note worded differently: “${was}” → “${is}”`)
    if (accepted) {
      for (const l of since.gained) console.log(`      new since the accepted run: ${l}`)
      for (const l of since.lost) console.log(`      gone since the accepted run: ${l}`)
    }
    if (got.failed) failedAny = true
  }
  const t = totalOf(scores)
  console.log(`\n${kind}: ${t.rightKept} of ${t.right} right lines read (${t.right ? Math.round((100 * t.rightKept) / t.right) : 0}%); ${t.wrongStill} of ${t.wrong} wrong lines still read; ${t.gapsClosed} of ${t.gaps} lines the reader had never read are read now; ${t.unjudged} lines nobody has judged${accepted ? `; since the accepted run: ${gained} new, ${lost} gone` : ''}`)
  if (flags) console.log(`  seen on one reading only: ${flags} lines said to the admin; ${flagged} of the ${t.right - t.rightKept} right lines lost are among them`)
  if (unreadLinesSaid) console.log(`  on the page, not read: ${unreadLinesSaid} lines said to the admin`)
  // Whose marks the score rests on (Dec 22): a person's, or Claude's alone.
  if (who.claude[1]) console.log(`  of those right lines: ${who.person[0]} of ${who.person[1]} a person judged; ${who.claude[0]} of ${who.claude[1]} only Claude judged`)
  // A saved run marked again can be the accepted one too: until Dec 22
  // `--from <run> --accept` printed the score and kept nothing.
  if (from) {
    if (accept && !only) {
      writeFileSync(acceptedFile, `${JSON.stringify(run, null, 1)}\n`)
      console.log(`accepted: later runs are compared with this one`)
    }
    continue
  }
  mkdirSync(path.join(root, 'runs'), { recursive: true })
  const file = path.join(root, 'runs', `${kind}-${run.ranAt.replace(/[:.]/g, '-')}.json`)
  writeFileSync(file, JSON.stringify({ ...run, total: t }, null, 1))
  console.log(`saved to ${path.relative(process.cwd(), file)}`)
  if (accept && !only) {
    writeFileSync(acceptedFile, `${JSON.stringify(run, null, 1)}\n`)
    console.log(`accepted: later runs are compared with this one`)
  }
}
process.exit(failedAny ? 1 : 0)
