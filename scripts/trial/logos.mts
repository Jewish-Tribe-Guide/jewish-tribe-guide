// The logo trial (Dec 22): does a place's own website say which picture is
// its logo, in a way code can read (src/lib/logoFinder.ts)? The user, Dec
// 21: "let's also do finding logo photos for the listing".
//
//   npx tsx scripts/trial/logos.mts <trial-name> <trial-with-shuls.json>
//
// For each place in that trial's shuls.json ([{ shul, website }]): its home
// page as the watches fetch it (a browser when a plain request is refused
// or comes back near empty), the logo the page marks, and a sheet of every
// picture found, to judge by eye (trials/<name>/sheet.png). The pictures
// are fetched only to be looked at here; nothing is stored on a listing.
// Reads public websites and nothing else: no database, no AI.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'

const [name, from] = process.argv.slice(2)
if (!name || !from) {
  console.error('Usage: npx tsx scripts/trial/logos.mts <trial-name> <trial-with-shuls.json>')
  process.exit(1)
}
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if (target.includes('supabase')) throw new Error(`Trial: refused ${target}`)
  return realFetch(input, init)
}) as typeof fetch

const { findLogo } = await import('../../src/lib/logoFinder')
const { WATCH_FETCH_HEADERS } = await import('../../src/lib/websiteWatch')
const { pageRenderer } = await import('../../src/lib/renderPage')
const renderer = pageRenderer()

const places = JSON.parse(readFileSync(path.join('trials', from, 'shuls.json'), 'utf8')) as { shul: string; website: string }[]
const root = path.resolve('trials', name)
mkdirSync(root, { recursive: true })
const browser = await chromium.launch({ headless: true })
const rows: { name: string; website: string; found: ReturnType<typeof findLogo>; via: string; error?: string }[] = []
for (const p of places) {
  let html = ''
  let via = 'plain'
  let at = p.website
  try {
    const res = await fetch(p.website, { headers: WATCH_FETCH_HEADERS, redirect: 'follow', signal: AbortSignal.timeout(20_000) })
    at = res.url || p.website
    html = res.ok ? await res.text() : ''
  } catch {
    html = ''
  }
  let found = html ? findLogo(html, at) : null
  if (!found) {
    // A page built in the browser, or one that refuses a plain request:
    // drawn as the watches draw one (renderPage.ts), which gives up on a
    // person check as they do.
    const drawn = renderer.render ? await renderer.render(p.website).catch(() => null) : null
    if (!drawn) {
      rows.push({ name: p.shul, website: p.website, found: null, via: 'failed', error: 'couldn’t open, or a person check' })
      console.log(`${p.shul}: couldn’t open`)
      continue
    }
    at = drawn.url
    html = drawn.body
    via = 'drawn'
    found = findLogo(html, at)
  }
  // The page as it was read, to see how a site that marked none is built.
  mkdirSync(path.join(root, 'html'), { recursive: true })
  writeFileSync(path.join(root, 'html', `${String(rows.length + 1).padStart(2, '0')}.html`), html)
  rows.push({ name: p.shul, website: p.website, found, via })
  console.log(`${p.shul}: ${found ? `${found.how}${found.sure ? '' : ' (unsure)'} ${found.url.slice(0, 90)}` : 'none marked'}`)
}
// Does the picture load for someone who isn't on the site? A logo a listing
// can't show is no logo: ShulCloud's home-screen icon answers 406 from
// anywhere but its own pages, and one site's "logo.png" answers with a web
// page (the first trial, Dec 22).
for (const r of rows) {
  if (!r.found) continue
  try {
    const res = await fetch(r.found.url, { headers: { ...WATCH_FETCH_HEADERS, Accept: 'image/avif,image/webp,image/png,image/svg+xml,image/*;q=0.8' }, redirect: 'follow', signal: AbortSignal.timeout(15_000) })
    const type = res.headers.get('content-type') ?? ''
    ;(r as { loads?: boolean; why?: string }).loads = res.ok && /^image\//i.test(type)
    if (!(r as { loads?: boolean }).loads) (r as { why?: string }).why = `${res.status} ${type.split(';')[0]}`
  } catch (err) {
    ;(r as { loads?: boolean; why?: string }).loads = false
    ;(r as { why?: string }).why = err instanceof Error ? err.message.slice(0, 60) : String(err)
  }
}
writeFileSync(path.join(root, 'logos.json'), JSON.stringify(rows, null, 1))

// The sheet: each place's name and the picture, on a grey ground so a white
// logo shows.
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const sheet = `<!DOCTYPE html><meta charset="utf-8"><style>body{font:13px system-ui;margin:12px;background:#fff}
.g{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.c{border:1px solid #ccc;padding:8px;height:170px;overflow:hidden}
.c b{display:block;height:32px;overflow:hidden}.c i{color:#666;font-style:normal;font-size:11px}
.p{height:100px;background:#9aa0a6;display:flex;align-items:center;justify-content:center;margin-top:4px}
.p img{max-width:100%;max-height:100px}</style><div class="g">${rows
  .map((r, i) => `<div class="c"><b>${i + 1}. ${esc(r.name)}</b><i>${r.found ? `${r.found.how}${r.found.sure ? '' : ' (unsure)'}${(r as { loads?: boolean; why?: string }).loads === false ? ` · DOESN’T LOAD (${esc((r as { why?: string }).why ?? '')})` : ''}` : r.error ? 'couldn’t open' : 'none marked'}</i><div class="p">${r.found ? `<img src="${esc(r.found.url)}">` : ''}</div></div>`)
  .join('')}</div>`
writeFileSync(path.join(root, 'sheet.html'), sheet)
const page = await browser.newPage({ viewport: { width: 1100, height: 800 } })
await page.goto(`file://${path.join(root, 'sheet.html')}`)
await page.waitForTimeout(6000)
await page.screenshot({ path: path.join(root, 'sheet.png'), fullPage: true })
await browser.close()
const n = rows.filter((r) => r.found).length
console.log(`\n${n} of ${rows.length} have a logo marked; ${rows.filter((r) => r.found && (r as { loads?: boolean }).loads).length} of those load from outside the site; sheet at trials/${name}/sheet.png`)
if (!existsSync(path.join(root, 'sheet.png'))) process.exit(1)
