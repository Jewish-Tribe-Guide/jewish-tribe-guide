// A screenshot for the judge where ours is no use: blank (a site that turns
// our browser away, as Sons of Israel, Lower Merion and Leyv Ha-Ir do), or
// only the first screenful (a site that scrolls inside a box, so the page
// itself reports no height; every one in the first trial). Firecrawl gets
// past both, so it takes the picture instead.
//
//   npx tsx scripts/trial/shots.mts <trial-name>
//
// Taken after the capture, so a page could have changed in between; the
// judging page says so beside it.

import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const name = process.argv[2]
const dir = path.resolve('trials', name, 'items')

/** Ours is blank: a white JPEG this size or smaller, or none. */
const BLANK = 12_000
/** Ours is one screenful: no taller than the window it was taken in. */
const SCREENFUL = 900

for (const id of readdirSync(dir).sort()) {
  const shot = path.join(dir, id, 'shot.jpg')
  if (existsSync(shot) && statSync(shot).size > BLANK && ((await sharp(shot).metadata()).height ?? 0) > SCREENFUL) continue
  if (existsSync(path.join(dir, id, 'shot-firecrawl.png'))) continue
  const { url } = JSON.parse(readFileSync(path.join(dir, id, 'meta.json'), 'utf8'))
  const res = await fetch('https://api.firecrawl.dev/v2/scrape', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(process.env.FIRECRAWL_API_KEY ? { Authorization: `Bearer ${process.env.FIRECRAWL_API_KEY}` } : {}) },
    body: JSON.stringify({ url, formats: [{ type: 'screenshot', fullPage: true }], proxy: 'auto' }),
  })
  const body = (await res.json().catch(() => null)) as { success?: boolean; error?: string; data?: { screenshot?: string } } | null
  const img = body?.data?.screenshot
  if (!img) {
    console.log(`${id}: no screenshot (${res.status} ${body?.error ?? ''})`)
    continue
  }
  const bytes = img.startsWith('data:') ? Buffer.from(img.split(',')[1], 'base64') : Buffer.from(await (await fetch(img)).arrayBuffer())
  writeFileSync(path.join(dir, id, 'shot-firecrawl.png'), bytes)
  console.log(`${id}: ✓ ${bytes.length} bytes`)
}
