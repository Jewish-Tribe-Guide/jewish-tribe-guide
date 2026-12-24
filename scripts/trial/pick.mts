// A watch trial's step after find.mts: read each shul's pages found and
// keep the times they give together (chooseTimes), with no page picked by
// a person, then score what's kept against the user's marks.
//
//   npx tsx scripts/trial/pick.mts <trial-name>
//
// A page an admin had picked was read on Dec 17 (read.mts): that reading
// is reused, so it's compared like for like. Every other page found is
// fetched now as the live watch fetches (readListingPage, drawn in a
// browser when turned away) and read by today's reader. The database is
// never touched (the guard below refuses it). Writes trials/<name>/pick.json.

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const apiKey = process.env.OPENAI_API_KEY
if (!apiKey) {
  console.error('Needs OPENAI_API_KEY.')
  process.exit(1)
}
const db = process.env.NEXT_PUBLIC_SUPABASE_URL
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if ((db && target.startsWith(db)) || target.includes('supabase')) throw new Error(`Trial: refused ${target}`)
  return realFetch(input, init)
}) as typeof fetch

const { readListingPage, readPageFor } = await import('../../src/lib/listingPageRun')
const { pageRenderer } = await import('../../src/lib/renderPage')
const { chooseTimes, samePage } = await import('../../src/lib/schedulePages')

const name = process.argv[2]
if (!name) {
  console.error('Usage: npx tsx scripts/trial/pick.mts <trial-name>')
  process.exit(1)
}
const trial = path.resolve('trials', name)
const itemsDir = path.join(trial, 'items')
/** Candidates read per shul: find.mts's top six. */
const READ = 6

type Mark = { lines?: Record<string, 'right' | 'wrong'> }
const marks = JSON.parse(readFileSync(path.join(trial, 'marks.json'), 'utf8')) as Record<string, Mark>
type Found = { shul: string; website: string; candidates: { url: string; text: string; score: number }[] }
const found = JSON.parse(readFileSync(path.join(trial, 'find.json'), 'utf8')) as Found[]

type Item = { id: string; meta: { url: string; listing: { id: string; name: string }; [k: string]: unknown } }
const items: Item[] = readdirSync(itemsDir)
  .sort()
  .map((id) => ({ id, meta: JSON.parse(readFileSync(path.join(itemsDir, id, 'meta.json'), 'utf8')) }))

const renderer = pageRenderer()
const results: { right: number; wrong: number; unjudged: number; rightKnown: number; rightMissed: string[] }[] = []
try {
  for (const shul of found) {
    const mine = items.filter((i) => i.meta.listing.name === shul.shul)
    if (!mine.length) continue
    const meta = mine[0].meta as unknown as Record<string, never>
    // The shul's marks: a line right on any of its pages is right.
    const verdict = new Map<string, 'right' | 'wrong'>()
    for (const i of mine) for (const [line, v] of Object.entries(marks[i.id]?.lines ?? {})) if (verdict.get(line) !== 'right') verdict.set(line, v)

    const pages = []
    for (const c of shul.candidates.slice(0, READ)) {
      const picked = mine.find((i) => samePage(i.meta.url, c.url))
      const saved = picked && path.join(itemsDir, picked.id, 'read-ours.json')
      if (saved && existsSync(saved)) {
        const r = JSON.parse(readFileSync(saved, 'utf8'))
        pages.push({ url: c.url, lines: (r.read ?? []) as string[], how: `Dec 17 read (${picked!.id})` })
        continue
      }
      try {
        const source = await readListingPage(c.url, { timezone: (meta.where as { timezone: string }).timezone, pictures: true, render: renderer.render })
        if (!source) {
          pages.push({ url: c.url, lines: [], how: 'couldn’t fetch' })
          continue
        }
        const r = await readPageFor(meta.listing, meta.category, meta.reads, source, { apiKey, communityName: meta.communityName, where: meta.where, watchUrl: c.url })
        pages.push({ url: c.url, lines: r.read, how: 'read now' })
      } catch (err) {
        pages.push({ url: c.url, lines: [], how: `failed: ${err instanceof Error ? err.message : err}` })
      }
    }

    const { speaks, lines } = chooseTimes(pages)
    const scored = lines.map((l) => ({ ...l, mark: verdict.get(l.line) ?? 'unjudged' }))
    const rightKnown = [...verdict].filter(([, v]) => v === 'right').map(([l]) => l)
    const kept = new Set(lines.map((l) => l.line))
    const result = {
      shul: shul.shul,
      speaks,
      pages: pages.map((p) => ({ url: p.url, how: p.how, lines: p.lines.length })),
      lines: scored,
      right: scored.filter((l) => l.mark === 'right').length,
      wrong: scored.filter((l) => l.mark === 'wrong').length,
      unjudged: scored.filter((l) => l.mark === 'unjudged').length,
      rightKnown: rightKnown.length,
      rightMissed: rightKnown.filter((l) => !kept.has(l)),
    }
    results.push(result)
    console.log(`\n${shul.shul}: ${result.right} right, ${result.wrong} wrong, ${result.unjudged} unjudged; ${result.rightKnown - result.rightMissed.length}/${result.rightKnown} of the right lines kept`)
    for (const p of result.pages) console.log(`  ${p.lines} lines  ${p.url}  (${p.how})`)
    console.log(`  usual weekday from ${speaks.weekday ?? '—'}; usual Shabbos from ${speaks.shabbos ?? '—'}`)
    for (const l of scored.filter((x) => x.mark !== 'right')) console.log(`  ${l.mark}: ${l.line}  [${l.part}, ${l.from}]`)
  }
} finally {
  await renderer.close()
}
writeFileSync(path.join(trial, 'pick.json'), JSON.stringify(results, null, 1))
const sum = (k: 'right' | 'wrong' | 'unjudged' | 'rightKnown') => results.reduce((n, r) => n + r[k], 0)
const missed = results.reduce((n, r) => n + r.rightMissed.length, 0)
console.log(`\nAll: ${sum('right')} right, ${sum('wrong')} wrong, ${sum('unjudged')} unjudged; ${sum('rightKnown') - missed}/${sum('rightKnown')} of the right lines kept`)
