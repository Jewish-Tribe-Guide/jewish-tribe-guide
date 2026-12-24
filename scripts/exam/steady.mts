// How steady is the reader on a page? (Dec 22)
//
//   npx tsx scripts/exam/steady.mts <kind> <part of a case's id, or all> [times]
//
// Reads one exam case several times and says, for each line, how many of
// the readings gave it. A line every reading gives is steady; one that
// comes and goes is what makes two exam runs differ.

import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { daysOf } from './score'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const apiKey = process.env.OPENAI_API_KEY
const [kind, want, times = '6'] = process.argv.slice(2)
if (!apiKey || !kind || !want) {
  console.error('Usage: npx tsx scripts/exam/steady.mts <kind> <part of a case id> [times]; needs OPENAI_API_KEY.')
  process.exit(1)
}
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if (target.includes('supabase')) throw new Error(`Exam: refused ${target}`)
  return realFetch(input, init)
}) as typeof fetch
const { readPageFor } = await import('../../src/lib/listingPageRun')
const { readingMemo } = await import('../../src/lib/readingMemo')

const dir = path.resolve('exam', kind, 'cases')
for (const file of readdirSync(dir).filter((f) => want === 'all' || f.includes(want)).sort()) {
  const c = JSON.parse(readFileSync(path.join(dir, file), 'utf8'))
  const n = Number(times)
  const runs = await Promise.all(
    Array.from({ length: n }, () =>
      readPageFor(c.listing, c.category, c.reads, { ...c.source, pdf: c.pdf }, { apiKey, communityName: c.communityName, where: c.where, now: c.capturedAt, watchUrl: c.url, memo: readingMemo({}) })
        .then((r) => r.read)
        .catch((err: unknown) => (console.log(`  a reading failed: ${err instanceof Error ? err.message : err}`), null)),
    ),
  )
  const good = runs.filter((r): r is string[] => !!r)
  const seen = new Map<string, { line: string; n: number }>()
  // Day by day, so the same times grouped another way aren't a line that
  // comes and goes.
  for (const r of good) for (const k of new Set(r.flatMap(daysOf))) seen.set(k, { line: k, n: (seen.get(k)?.n ?? 0) + 1 })
  const mark = (lines: string[], as: string) => lines.flatMap((l) => daysOf(l).map((d) => [d, as] as const))
  const judged = new Map<string, string>([...mark(c.judged.wrong, 'in a line judged wrong'), ...mark(c.judged.rightElsewhere ?? [], 'right, never ours'), ...mark(c.judged.right, 'right')])
  const steady = [...seen.values()].filter((s) => s.n === good.length).length
  console.log(`\n${c.place}  (${file})  ${good.length} readings: ${steady} of ${seen.size} lines in every one`)
  for (const [k, s] of [...seen].sort((a, b) => b[1].n - a[1].n)) console.log(`  ${s.n}/${good.length}  ${s.line}${judged.has(k) ? `   [${judged.get(k)}]` : ''}`)
  for (const [k, as] of judged) if (!seen.has(k) && as !== 'in a line judged wrong') console.log(`  0/${good.length}  (${as}, never read) ${k}`)
}
