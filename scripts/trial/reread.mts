// Reads a judged fresh trial's pages again with today's reader, into a new
// trial, carrying the marks over: a line read the same as before keeps its
// mark, so only the lines that changed wait to be judged. Every picture is
// taken again too, so it shows the page as it was read.
//
//   npx tsx scripts/trial/reread.mts <judged-trial> <new-trial>
//
// Like fresh.mts, it takes the shul category and reader settings from a
// saved Philly item and never touches the database (the guard refuses it).

import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'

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

const [from, to] = process.argv.slice(2)
if (!from || !to) {
  console.error('Usage: npx tsx scripts/trial/reread.mts <judged-trial> <new-trial>')
  process.exit(1)
}
const oldRoot = path.resolve('trials', from)
const root = path.resolve('trials', to)
if (existsSync(root)) {
  console.error(`${root} already exists.`)
  process.exit(1)
}
cpSync(oldRoot, root, { recursive: true })
const itemsDir = path.join(root, 'items')

const base = path.resolve('trials', '2026-12-17-shul-times', 'items')
const model = JSON.parse(readFileSync(path.join(base, readdirSync(base).sort()[0], 'meta.json'), 'utf8'))
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

type Mark = { lines: Record<string, 'right' | 'wrong'>; saved?: boolean; unseen?: boolean }
const marksFile = path.join(root, 'marks.json')
const marks: Record<string, Mark> = existsSync(marksFile) ? JSON.parse(readFileSync(marksFile, 'utf8')) : {}

const renderer = pageRenderer()
const browser = await chromium.launch({ headless: true })
let changed = 0
try {
  for (const id of readdirSync(itemsDir).sort()) {
    const dir = path.join(itemsDir, id)
    const meta = JSON.parse(readFileSync(path.join(dir, 'meta.json'), 'utf8')) as { url: string; shul: string; where: typeof model.where }
    const before: string[] = JSON.parse(readFileSync(path.join(dir, 'read-ours.json'), 'utf8')).read ?? []
    const listing = { id: `fresh-${slug(meta.shul)}`, category: model.listing.category, name: meta.shul, anchorId: 'all', distance: 0, address: '', details: {} }
    let read: string[] = []
    try {
      const source = await readListingPage(meta.url, { timezone: meta.where.timezone, pictures: true, render: renderer.render })
      if (source) read = (await readPageFor(listing as never, model.category, model.reads, source, { apiKey, communityName: meta.shul, where: meta.where, watchUrl: meta.url })).read
    } catch (err) {
      console.log(`${id}: failed: ${err instanceof Error ? err.message : err}`)
      continue
    }
    writeFileSync(path.join(dir, 'read-ours.json'), JSON.stringify({ read }, null, 1))
    for (const old of ['shot.jpg', 'page.pdf', 'shot-firecrawl.png']) rmSync(path.join(dir, old), { force: true })
    await shoot(browser, meta.url, dir)

    // Marks for lines no longer read go; a page with a new line is open again.
    const m = marks[id]
    const now = new Set(read)
    const gone = before.filter((l) => !now.has(l))
    const added = read.filter((l) => !before.includes(l))
    if (m) {
      for (const l of Object.keys(m.lines)) if (!now.has(l)) delete m.lines[l]
      if (read.some((l) => !m.lines[l])) m.saved = false
    }
    if (gone.length || added.length) changed++
    console.log(`${id}: ${read.length} lines, ${added.length} new, ${gone.length} gone`)
    for (const l of gone) console.log(`   - ${l}`)
    for (const l of added) console.log(`   + ${l}`)
  }
} finally {
  await renderer.close()
  await browser.close()
}
writeFileSync(marksFile, JSON.stringify(marks, null, 1))
console.log(`\n${changed} pages changed; judge them with judge.mts ${to}.`)
