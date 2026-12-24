// The honest test of steps 3 and 4 (Dec 18): shuls the finder and the
// chooser were never tuned on, given as a name and a website only. For
// each: find its schedule pages (finder.ts), read the best six as the live
// watch would (readListingPage, readPageFor), keep the times they give
// together (chooseTimes), and lay out every page that gave a kept line for
// the judging page, with a screenshot taken under the guide's own name.
//
//   npx tsx scripts/trial/fresh.mts <trial-name>
//
// Reads trials/<name>/shuls.json: [{ shul, website, timezone? }]. Takes
// the shul category and reader settings from a saved Philly item
// (trials/2026-12-17-shul-times), so nothing reads the database; the guard
// below refuses it. Then judge.mts <name> shows the lines to mark.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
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
const { pageRenderer } = await import('../../src/lib/renderPage')
const { shoot } = await import('./shoot')
const { chooseTimes } = await import('../../src/lib/schedulePages')
const { fridayMinchaMissingFromRead } = await import('../../src/lib/timesParts')
const { findPages } = await import('./finder')

const name = process.argv[2]
if (!name) {
  console.error('Usage: npx tsx scripts/trial/fresh.mts <trial-name>')
  process.exit(1)
}
const root = path.resolve('trials', name)
const itemsDir = path.join(root, 'items')
mkdirSync(itemsDir, { recursive: true })
const shuls: { shul: string; website: string; timezone?: string }[] = JSON.parse(readFileSync(path.join(root, 'shuls.json'), 'utf8'))

/** Candidates read per shul, as pick.mts. */
const READ = 6

// The shul category and what a shul's watch reads, from a saved item.
const base = path.resolve('trials', '2026-12-17-shul-times', 'items')
const model = JSON.parse(readFileSync(path.join(base, readdirSync(base).sort()[0], 'meta.json'), 'utf8'))

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

// Each page's own clock, taken as it is fetched and saved with it, so the
// exam reads a saved page as of the moment it was saved (Dec 22). One
// clock for the whole trial read a page fetched ten minutes later, past
// midnight, as the day before: its "Tomorrow" came out a day early (Dec
// 23, the second set-aside batch).
const renderer = pageRenderer()
const browser = await chromium.launch({ headless: true })
const results = []
let n = 0
try {
  for (const s of shuls) {
    const where = { ...model.where, timezone: s.timezone ?? model.where.timezone }
    const listing = { id: `fresh-${slug(s.shul)}`, category: model.listing.category, name: s.shul, anchorId: 'all', distance: 0, address: '', details: { website: s.website } }
    const found = await findPages(s.shul, s.website, renderer.render)
    console.log(`\n${s.shul}  (${s.website}${found.drawn ? ', drawn' : ''})`)
    if (!found.home) console.log('  couldn’t open the website')

    const pages: { url: string; lines: string[]; how: string; text?: string; source?: unknown; at?: number }[] = []
    for (const c of found.candidates.slice(0, READ)) {
      const now = Date.now()
      try {
        const source = await readListingPage(c.url, { timezone: where.timezone, now, pictures: true, render: renderer.render })
        if (!source) {
          pages.push({ url: c.url, lines: [], how: 'couldn’t fetch' })
          continue
        }
        const r = await readPageFor(listing as never, model.category, model.reads, source, { apiKey, communityName: s.shul, where, now, watchUrl: c.url })
        pages.push({ url: c.url, lines: r.read, how: 'read', text: source.text ?? undefined, source, at: now })
      } catch (err) {
        pages.push({ url: c.url, lines: [], how: `failed: ${err instanceof Error ? err.message : err}` })
      }
    }
    const { speaks, lines } = chooseTimes(pages)
    for (const p of pages) console.log(`  ${p.lines.length} lines  ${p.url}  (${p.how})`)
    console.log(`  usual weekday from ${speaks.weekday ?? '—'}; usual Shabbos from ${speaks.shabbos ?? '—'}; ${lines.length} lines kept`)

    // A page to judge for every page a kept line came from.
    for (const url of new Set(lines.map((l) => l.from))) {
      const id = `${String(++n).padStart(2, '0')}-${slug(s.shul)}`
      const dir = path.join(itemsDir, id)
      mkdirSync(dir, { recursive: true })
      // The watch's note, on the page that speaks for the weekdays. A note
      // for the admin, not a line of times: as a line it was judged as one
      // (Dec 20), and the site never shows it to a visitor.
      const note = url === speaks.weekday && fridayMinchaMissingFromRead(lines.map((l) => l.line)) ? 'Friday Mincha not found.' : undefined
      writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ id, url, shul: s.shul, capturedAt: pages.find((p) => p.url === url)?.at ?? Date.now(), communityName: s.shul, where, note, listing, category: model.category, reads: model.reads }, null, 1))
      // The page as the reader got it, so a judged page can become an exam
      // case (scripts/exam/build.mts). Until Dec 22 a fresh trial kept only
      // the reader's lines and the page's words, and couldn't.
      const source = pages.find((p) => p.url === url)?.source
      if (source) writeFileSync(path.join(dir, 'ours.json'), JSON.stringify(source))
      // The page's whole reading, judged against the page: a line another
      // of the shul's pages also gave is still this page's (Dec 20: Great
      // Neck's calendar showed 40 of its 53 lines, the rest credited to
      // its homepage, and read as days the reader dropped).
      const whole = pages.find((p) => p.url === url)?.lines ?? []
      writeFileSync(path.join(dir, 'read-ours.json'), JSON.stringify({ read: whole }, null, 1))
      // The words the reader was given, beside the screenshot: a calendar's
      // are its feed and its next months, which no picture of the page
      // shows (Dec 20: Adas Israel's read ran to Jan 1, its shot from Dec 25).
      const text = pages.find((p) => p.url === url)?.text
      if (text) writeFileSync(path.join(dir, 'read-text.txt'), text)
      await shoot(browser, url, dir)
    }
    results.push({ ...s, home: found.home, candidates: found.candidates.slice(0, READ), speaks, pages: pages.map((p) => ({ url: p.url, how: p.how, lines: p.lines })), kept: lines })
  }
} finally {
  await renderer.close()
  await browser.close()
}
writeFileSync(path.join(root, 'fresh.json'), JSON.stringify(results, null, 1))
console.log(`\n${results.filter((r) => r.kept.length).length} of ${results.length} shuls gave times; ${n} pages to judge.`)
// Its work is done and saved; something left open kept it from ending
// (Dec 23: it sat for 22 minutes after writing its result, and for a day
// that morning).
process.exit(0)
