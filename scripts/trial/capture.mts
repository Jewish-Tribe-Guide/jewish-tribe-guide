// A watch trial's first step (Dec 17): save every page a Philly shul's
// times watch reads, at one moment, as each contestant fetches it, so every
// reader is later judged on the very same page.
//
//   npx tsx scripts/trial/capture.mts [trial-name]
//
// For each page: our own fetch (readListingPage, as the live watch does),
// Jina Reader's and Firecrawl's (both keyless, free), and a whole-page
// screenshot for the user to judge by: Firecrawl's, taken in the same call
// as its text, else our own browser's (which gets only the first screenful
// of a site that scrolls inside a box, as every one in the first trial
// did). Reads the live database with the read-only key and
// writes nothing there. Everything goes to trials/<name>/, which git
// ignores: copies of other people's pages stay on this machine.
//
// Then scripts/trial/read.mts reads them, and judge.mts shows them.

import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')

const url = process.env.PROD_SUPABASE_URL
const key = process.env.PROD_SUPABASE_READ_KEY
if (!url || !key) {
  console.error('Needs PROD_SUPABASE_URL and PROD_SUPABASE_READ_KEY.')
  process.exit(1)
}

// Reads only, and made so: anything but a read sent to the live database
// throws before it leaves this process.
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
  if (target.startsWith(url) && method !== 'GET' && method !== 'HEAD') throw new Error(`Trial: refused ${method} ${target}`)
  return realFetch(input, init)
}) as typeof fetch

process.env.NEXT_PUBLIC_SUPABASE_URL = url
process.env.SUPABASE_SERVICE_ROLE_KEY = key

const { listCategoriesUncached } = await import('../../src/lib/categoryStore')
const { normalizeRow } = await import('../../src/lib/resourceStore')
const { getAdminClient } = await import('../../src/lib/supabase/admin')
const { readListingPage } = await import('../../src/lib/listingPageRun')
const { pageRenderer } = await import('../../src/lib/renderPage')
const { pageReadsFor, isListingPageWatch } = await import('../../src/lib/listingPageWatch')
const { listWatches } = await import('../../src/lib/watchStore')
const { chromium } = await import('@playwright/test')
import type { ResourceRow } from '../../src/types'
import { readLiveWithReadKey } from '../liveReadKey.mjs'

readLiveWithReadKey()

const COMMUNITY = 'philly'
const name = process.argv[2] ?? `${new Date().toISOString().slice(0, 10)}-shul-times`
const dir = path.resolve('trials', name)
mkdirSync(path.join(dir, 'items'), { recursive: true })
const now = Date.now()

const slugOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50)

async function timed<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), ms)
  try {
    return await run(ctl.signal)
  } finally {
    clearTimeout(t)
  }
}

/** Jina Reader: the page as markdown, drawn in their browser. Free, no key. */
async function jina(page: string): Promise<{ text: string } | { error: string }> {
  try {
    return await timed(90_000, async (signal) => {
      const res = await realFetch(`https://r.jina.ai/${page}`, { headers: { 'X-Return-Format': 'markdown' }, signal })
      const text = await res.text()
      return res.ok ? { text } : { error: `${res.status}: ${text.slice(0, 200)}` }
    })
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) }
  }
}

/** Firecrawl's scrape: the page as markdown and a whole-page screenshot,
 *  past blockers where it can ("auto" tries its stronger proxy when the
 *  plain one is turned away). Free and keyless, capped per day. */
async function firecrawl(page: string): Promise<{ text: string; status?: number; shot?: Buffer } | { error: string }> {
  try {
    return await timed(120_000, async (signal) => {
      const res = await realFetch('https://api.firecrawl.dev/v2/scrape', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(process.env.FIRECRAWL_API_KEY ? { Authorization: `Bearer ${process.env.FIRECRAWL_API_KEY}` } : {}) },
        body: JSON.stringify({ url: page, formats: ['markdown', { type: 'screenshot', fullPage: true }], proxy: 'auto' }),
        signal,
      })
      const body = (await res.json().catch(() => null)) as { success?: boolean; error?: string; data?: { markdown?: string; screenshot?: string; metadata?: { statusCode?: number } } } | null
      if (!res.ok || !body?.success) return { error: `${res.status}: ${body?.error ?? 'no document'}` }
      const img = body.data?.screenshot
      const shot = !img ? undefined : img.startsWith('data:') ? Buffer.from(img.split(',')[1], 'base64') : Buffer.from(await (await realFetch(img, { signal })).arrayBuffer())
      return { text: body.data?.markdown ?? '', status: body.data?.metadata?.statusCode, shot }
    })
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) }
  }
}

const browser = await chromium.launch()
async function screenshot(page: string, file: string): Promise<string | null> {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } })
  try {
    const p = await ctx.newPage()
    await p.goto(page, { waitUntil: 'load', timeout: 45_000 })
    await p.waitForTimeout(3_000)
    const height = Math.min(await p.evaluate(() => document.documentElement.scrollHeight), 12_000)
    await p.screenshot({ path: file, type: 'jpeg', quality: 70, clip: { x: 0, y: 0, width: 1200, height } })
    return null
  } catch (err) {
    return err instanceof Error ? err.message.split('\n')[0] : String(err)
  } finally {
    await ctx.close()
  }
}

const { data: community } = await getAdminClient().from('community').select('slug, name, timezone, map_center').eq('slug', COMMUNITY).single()
const where = { timezone: community!.timezone as string, mapCenter: community!.map_center as { lat: number; lng: number } }
const { watches } = await listWatches(COMMUNITY)

type Item = { id: string; listingId: string; shul: string; url: string; categoryId: string }
const items: Item[] = []
for (const category of await listCategoriesUncached(COMMUNITY)) {
  const reads = pageReadsFor(category)
  if (reads?.kind !== 'times') continue
  const { data: rows } = await getAdminClient().from('resource').select('*').eq('community_id', COMMUNITY).eq('status', 'approved').eq('category', category.id).order('name')
  for (const row of (rows ?? []) as ResourceRow[]) {
    const listing = normalizeRow(row)
    for (const w of watches.filter((w) => w.resourceId === row.id && isListingPageWatch(w))) {
      const id = `${String(items.length + 1).padStart(2, '0')}-${slugOf(listing.name)}`
      items.push({ id, listingId: listing.id, shul: listing.name, url: w.url, categoryId: category.id })
      const itemDir = path.join(dir, 'items', id)
      mkdirSync(itemDir, { recursive: true })
      writeFileSync(path.join(itemDir, 'meta.json'), JSON.stringify({ id, url: w.url, shul: listing.name, capturedAt: now, communityName: community!.name, where, listing, category, reads }, null, 1))
    }
  }
}
console.log(`${items.length} pages to save, into ${dir}`)

// A few at a time: each contestant fetches the page within seconds of the
// others, so they all saw the same page.
const renderer = pageRenderer()
for (let i = 0; i < items.length; i += 3) {
  await Promise.all(
    items.slice(i, i + 3).map(async (item) => {
      const itemDir = path.join(dir, 'items', item.id)
      const [ours, j, f, shot] = await Promise.all([
        readListingPage(item.url, { timezone: where.timezone, now, pictures: true, render: renderer.render }).catch((err) => ({ error: err instanceof Error ? err.message : String(err) })),
        jina(item.url),
        firecrawl(item.url),
        screenshot(item.url, path.join(itemDir, 'shot.jpg')),
      ])
      writeFileSync(path.join(itemDir, 'ours.json'), JSON.stringify(ours ?? { error: 'Couldn’t be read (blocked, moved, or nearly empty)' }))
      writeFileSync(path.join(itemDir, 'jina.json'), JSON.stringify(j))
      if ('shot' in f && f.shot) writeFileSync(path.join(itemDir, 'shot-firecrawl.png'), f.shot)
      writeFileSync(path.join(itemDir, 'firecrawl.json'), JSON.stringify({ ...f, shot: undefined }))
      if (shot) writeFileSync(path.join(itemDir, 'shot-error.txt'), shot)
      const mark = (x: unknown) => (x && typeof x === 'object' && 'error' in x ? '✗' : '✓')
      console.log(`${item.id}  ours ${mark(ours ?? { error: 1 })}  jina ${mark(j)}  firecrawl ${mark(f)}  shot ${shot ? '✗' : '✓'}  ${item.url}`)
    }),
  )
}
await renderer.close()
await browser.close()
writeFileSync(path.join(dir, 'items.json'), JSON.stringify(items, null, 1))
console.log('Saved. Next: npx tsx scripts/trial/read.mts', name)
