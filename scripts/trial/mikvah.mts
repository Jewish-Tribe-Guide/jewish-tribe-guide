// The mikvah trial (Dec 20): mikvahs the guide has never read, given as a
// name and a website only. For each: find its pages of hours with the
// shul finder and a mikvah's words (finder.ts), read each with the mikvah category's
// hours and notes (readPageFor), and lay out every page that gave a line
// for the judging page, with a screenshot.
//
//   npx tsx scripts/trial/mikvah.mts <trial-name>
//
// Reads trials/<name>/mikvahs.json: [{ mikvah, website, timezone }] and
// trials/<name>/category.json: { category, reads }, the mikvah category
// as the guide has it (read once from dev beforehand). Nothing here reads
// the database; the guard below refuses it. Then judge.mts <name>.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'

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
const { findPages } = await import('./finder')
const { MIKVAH_LINK_WORDS } = await import('../../src/lib/schedulePages')
/** The finder's best pages read, as the shul trial reads them. */
const READ = 6
const { shoot } = await import('./shoot')
const { pageRenderer } = await import('../../src/lib/renderPage')

const name = process.argv[2]
if (!name) {
  console.error('Usage: npx tsx scripts/trial/mikvah.mts <trial-name>')
  process.exit(1)
}
const root = path.resolve('trials', name)
const itemsDir = path.join(root, 'items')
mkdirSync(itemsDir, { recursive: true })
const mikvahs: { mikvah: string; website: string; timezone: string }[] = JSON.parse(readFileSync(path.join(root, 'mikvahs.json'), 'utf8'))
const { category, reads } = JSON.parse(readFileSync(path.join(root, 'category.json'), 'utf8'))

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

// A site that turns the reader away is drawn in a browser, as the shul
// finder and the nightly read do. The live hours search doesn't (Dec 20:
// 9 of 11 mikvah sites refused it), so `drawn` marks a mikvah it would miss.
const renderer = pageRenderer()
const browser = await chromium.launch({ headless: true })
const results = []
let n = 0
// One clock for the trial, saved with each page.
const now = Date.now()
try {
  for (const m of mikvahs) {
    const where = { timezone: m.timezone, mapCenter: { lat: 0, lng: 0 } }
    const listing = { id: `trial-${slug(m.mikvah)}`, category: category.id, name: m.mikvah, anchorId: 'all', distance: 0, address: (m as { address?: string }).address ?? '', details: { website: m.website } }
    console.log(`\n${m.mikvah}  (${m.website})`)
    // The shul finder, with a mikvah's words (Dec 20, the user: one
    // finder for every kind of place): the home page, its links ranked,
    // a step deeper, a refused page drawn in a browser.
    const found = await findPages(m.mikvah, m.website, renderer.render, MIKVAH_LINK_WORDS)
    const drawn = found.drawn
    if (drawn) console.log('  (drawn in a browser)')
    if (!found.home) {
      console.log('  couldn’t open')
      results.push({ ...m, error: 'couldn’t open', pages: [] })
      continue
    }
    const search = { found: found.candidates.slice(0, READ), unloaded: [] as string[] }
    const pages: { url: string; lines: string[]; how: string; text?: string; source?: unknown }[] = []
    for (const p of search.found) {
      try {
        const source = await readListingPage(p.url, { timezone: m.timezone, now, render: renderer.render ?? null })
        if (!source) {
          pages.push({ url: p.url, lines: [], how: 'couldn’t fetch' })
          continue
        }
        const r = await readPageFor(listing as never, category, reads, source, { apiKey, communityName: m.mikvah, where: where as never, now })
        pages.push({ url: p.url, lines: r.read, how: 'read', text: source.text ?? undefined, source })
      } catch (err) {
        pages.push({ url: p.url, lines: [], how: `failed: ${err instanceof Error ? err.message : err}` })
      }
    }
    for (const u of search.unloaded) console.log(`  didn’t load  ${u}`)
    for (const p of pages) console.log(`  ${p.lines.length} lines  ${p.url}  (${p.how})`)
    // SAVE_ALL=1 lays out every page read, the ones that gave nothing too:
    // a page that gives its note on one reading and nothing on the next is
    // one the exam should hold (Dec 22).
    for (const p of pages.filter((p) => p.lines.length || (process.env.SAVE_ALL && p.source))) {
      const id = `${String(++n).padStart(2, '0')}-${slug(m.mikvah)}`
      const dir = path.join(itemsDir, id)
      mkdirSync(dir, { recursive: true })
      writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ id, url: p.url, shul: m.mikvah, capturedAt: now, communityName: m.mikvah, where, listing, category, reads }, null, 1))
      // The page as the reader got it, so a judged page can become an exam
      // case (scripts/exam/build.mts).
      if (p.source) writeFileSync(path.join(dir, 'ours.json'), JSON.stringify(p.source))
      writeFileSync(path.join(dir, 'read-ours.json'), JSON.stringify({ read: p.lines }, null, 1))
      if (p.text) writeFileSync(path.join(dir, 'read-text.txt'), p.text)
      await shoot(browser, p.url, dir)
    }
    results.push({ ...m, drawn, found: search.found, unloaded: search.unloaded, pages: pages.map((p) => ({ url: p.url, how: p.how, lines: p.lines })) })
  }
} finally {
  await renderer.close()
  await browser.close()
}
writeFileSync(path.join(root, 'mikvah.json'), JSON.stringify(results, null, 1))
console.log(`\n${results.filter((r) => r.pages.some((p) => p.lines.length)).length} of ${results.length} mikvahs gave hours; ${n} pages to judge.`)
