// The food certificate trial (Dec 21): can we fill and keep a food place's
// Kosher Certification link (Philly's `k`) and its Meat/Dairy/Parve (`t`)
// from the certificate itself? The user, Dec 21: "yeah let's do it", after
// the field table showed nothing keeps either current today.
//
//   npx tsx scripts/trial/foodCerts.mts <trial-name>
//
// For each of Philly's live food listings:
// - where the certificate is: the listing's own link if it has one, else a
//   link on the place's website that says kosher, certificate or
//   supervision;
// - that page is read (a PDF as a PDF, a picture as a picture, a page as
//   its words), and one more link from it when it points at a certificate
//   (an agency's page for the place often links the letter itself);
// - the AI says whether it certifies this place, by which agency, which
//   locations, Meat, Dairy or Parve with the words that say so, Cholov
//   Yisroel, and until when, only from what it was shown.
// Then judge it: JUDGE_KIND=places npx tsx scripts/trial/judge.mts <trial>
//
// Reads only: production through the read key, before any other request;
// after that, anything aimed at the database is refused.

import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { chromium } from '@playwright/test'
import { extractText, getDocumentProxy } from 'unpdf'
import { readLiveWithReadKey } from '../liveReadKey.mjs'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const apiKey = process.env.OPENAI_API_KEY
const [name] = process.argv.slice(2)
if (!name || !apiKey) {
  console.error('Usage: npx tsx scripts/trial/foodCerts.mts <trial-name>; needs OPENAI_API_KEY.')
  process.exit(1)
}
const only = process.env.ONLY

readLiveWithReadKey()
const db = createClient(process.env.PROD_SUPABASE_URL!, process.env.PROD_SUPABASE_READ_KEY!, { auth: { persistSession: false } })
const { data: rows, error } = await db.from('resource').select('id, name, address, details').eq('community_id', 'philly').eq('category', 'restaurant').eq('status', 'approved')
if (error) throw new Error(error.message)

const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if (target.includes('supabase')) throw new Error(`Trial: refused ${target}`)
  return realFetch(input, init)
}) as typeof fetch

const { htmlToText } = await import('../../src/lib/menuReader')
const { pageRenderer, isChallenge } = await import('../../src/lib/renderPage')
const { WATCH_FETCH_HEADERS } = await import('../../src/lib/websiteWatch')
const { DEFAULT_READER_MODEL } = await import('../../src/lib/readQuestion')
const model = process.env.TRIAL_MODEL ?? DEFAULT_READER_MODEL

/** What a link opened to: words, a PDF, or a picture. */
type Got =
  | { kind: 'page'; text: string; html: string; url: string }
  | { kind: 'pdf'; text: string; b64: string; url: string }
  | { kind: 'image'; mime: string; b64: string; url: string }
  | { kind: 'failed'; why: string; url: string }

const renderer = pageRenderer()
async function get(url: string): Promise<Got> {
  let why = ''
  try {
    const res = await fetch(url, { headers: WATCH_FETCH_HEADERS, redirect: 'follow', signal: AbortSignal.timeout(30_000) })
    const type = res.headers.get('content-type') ?? ''
    if (res.ok && (type.includes('pdf') || /\.pdf(\?|$)/i.test(url))) {
      const bytes = new Uint8Array(await res.arrayBuffer())
      const b64 = Buffer.from(bytes).toString('base64')
      const { text } = await extractText(await getDocumentProxy(bytes.slice()), { mergePages: true })
      return { kind: 'pdf', text: Array.isArray(text) ? text.join('\n') : text, b64, url: res.url }
    }
    if (res.ok && type.startsWith('image/')) {
      return { kind: 'image', mime: type.split(';')[0], b64: Buffer.from(await res.arrayBuffer()).toString('base64'), url: res.url }
    }
    const html = await res.text()
    const title = /<title[^>]*>([^<]*)/i.exec(html)?.[1] ?? ''
    if (res.ok && !isChallenge(title, html) && htmlToText(html).length > 300) return { kind: 'page', text: htmlToText(html), html, url: res.url }
    why = res.ok ? 'too little text' : `answered ${res.status}`
  } catch (err) {
    why = err instanceof Error ? err.message : String(err)
  }
  if (!renderer.render) return { kind: 'failed', why, url }
  const drawn = await renderer.render(url, () => {}).catch(() => null)
  return drawn ? { kind: 'page', text: htmlToText(drawn.body), html: drawn.body, url: drawn.url } : { kind: 'failed', why, url }
}

/** Links on a page that look like a certificate or a kosher page: a PDF
 *  or picture whose words or address say certificate/letter/kosher, or
 *  (wanted = 'page') any link that says kosher, certificate or
 *  supervision. */
function certLinks(html: string, base: string, wanted: 'file' | 'page'): string[] {
  const out: string[] = []
  const say = /certif|letter|loc\b|hechsher|hashgach|kosher|supervis|kashrus|kashrut/i
  const tags = [
    ...[...html.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)].map((m) => ({ href: m[1], words: m[2].replace(/<[^>]+>/g, ' ') + ' ' + (/alt=["']([^"']*)/i.exec(m[2])?.[1] ?? '') })),
    ...(wanted === 'file' ? [...html.matchAll(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi)].map((m) => ({ href: m[1], words: /alt=["']([^"']*)/i.exec(m[0])?.[1] ?? '' })) : []),
  ]
  for (const { href, words } of tags) {
    let u: URL
    try {
      u = new URL(href.replace(/&amp;/g, '&'), base)
    } catch {
      continue
    }
    if (!/^https?:/.test(u.protocol) || u.toString() === base) continue
    const file = /\.(pdf|jpe?g|png|webp)(\?|$)/i.test(u.pathname)
    if (/logo|icon|favicon|apple-icon|sprite/i.test(u.pathname)) continue
    if (wanted === 'file' ? file && (say.test(words) || say.test(u.pathname)) : say.test(words) || say.test(u.pathname)) {
      if (!out.includes(u.toString())) out.push(u.toString())
    }
  }
  return out.slice(0, 3)
}

// The prompt and what stands of the answer are in src/lib/certificateRead.ts
// since Dec 22, with their tests.
const { CERTIFICATE_PROMPT: PROMPT, tidyCertificate } = await import('../../src/lib/certificateRead')
type Read = ReturnType<typeof tidyCertificate>

async function readCert(place: string, address: string, got: Got[]): Promise<Read> {
  const content: unknown[] = [{ type: 'text', text: `The place: ${place}, ${address}` }]
  for (const g of got) {
    if (g.kind === 'page') content.push({ type: 'text', text: `Page ${g.url}:\n${g.text.slice(0, 14_000)}` })
    else if (g.kind === 'pdf') {
      content.push({ type: 'text', text: `PDF ${g.url}:` })
      content.push({ type: 'file', file: { filename: 'certificate.pdf', file_data: `data:application/pdf;base64,${g.b64}` } })
    } else if (g.kind === 'image') {
      content.push({ type: 'text', text: `Picture ${g.url}:` })
      content.push({ type: 'image_url', image_url: { url: `data:${g.mime};base64,${g.b64}` } })
    }
  }
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: PROMPT }, { role: 'user', content }] }),
    signal: AbortSignal.timeout(180_000),
  })
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string }; choices?: { message?: { content?: string } }[] }
  if (!res.ok) throw new Error(`${res.status} ${body.error?.message ?? ''}`)
  // Only what its own words say: quotes looked for in the words shown, a
  // picture's marked as unchecked, another branch's certificate set aside.
  const texts = got.flatMap((g) => (g.kind === 'page' || g.kind === 'pdf' ? [g.text] : [])).filter((t) => t.trim())
  const pictures = got.some((g) => g.kind === 'image' || (g.kind === 'pdf' && !g.text.trim()))
  return tidyCertificate(JSON.parse(body.choices?.[0]?.message?.content ?? '{}'), { texts, pictures, ourAddress: address, today: new Date().toISOString().slice(0, 10) })
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)
const list = (v: unknown) => (Array.isArray(v) ? v : typeof v === 'string' && v ? v.split(',') : []).map((x) => String(x).trim()).filter(Boolean)
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.map((y) => y.toLowerCase()).includes(x.toLowerCase()))

const root = path.resolve('trials', name)
mkdirSync(path.join(root, 'items'), { recursive: true })
const summary = { places: 0, ourLink: 0, foundOnSite: 0, noCertificate: 0, unread: 0, notThisPlace: 0, expired: 0, foodType: { agree: 0, differ: 0, certSilent: 0, oursEmpty: 0, notThisPlace: 0, unchecked: 0 } }
const browser = await chromium.launch()
try {
  for (const r of rows ?? []) {
    const d = (r.details ?? {}) as Record<string, unknown>
    const id = slug(r.name)
    if (only && !id.includes(only)) continue
    summary.places++
    const ours = { k: (d.k as string) || '', cert: String(d.kosherCert ?? ''), t: list(d.t), website: (d.website as string) || '' }
    console.log(`${id}  ${ours.k || '(no link)'}`)
    let start = ours.k
    let where = 'our link'
    if (start) summary.ourLink++
    else if (ours.website) {
      const home = await get(ours.website)
      const found = home.kind === 'page' ? certLinks(home.html, home.url, 'page')[0] : undefined
      if (found) {
        start = found
        where = 'its website'
        summary.foundOnSite++
      }
    }
    const lines: string[] = []
    let shotUrl = start
    if (!start) {
      summary.noCertificate++
      lines.push(`Certificate: none found · ours: ${ours.cert || '(no hechsher)'}${ours.website ? ', its website has no kosher link' : ', no website'}`)
      lines.push(`Meat/Dairy/Parve: nothing to read · ours: ${ours.t.join(', ') || '(empty)'}`)
    } else {
      const got: Got[] = [await get(start)]
      const first = got[0]
      if (first.kind === 'page') for (const u of certLinks(first.html, first.url, 'file').slice(0, 2)) got.push(await get(u))
      const readable = got.filter((g) => g.kind !== 'failed')
      if (!readable.length) {
        summary.unread++
        lines.push(`Certificate: ${start} (from ${where}) couldn't be read: ${first.kind === 'failed' ? first.why : ''} · ours: ${ours.cert || '(no hechsher)'}`)
        lines.push(`Meat/Dairy/Parve: nothing read · ours: ${ours.t.join(', ') || '(empty)'}`)
      } else {
        const c = await readCert(r.name, r.address ?? '', readable)
        if (!c.forThisPlace) summary.notThisPlace++
        if (c.expired) summary.expired++
        const read = got.map((g) => `${g.kind === 'failed' ? 'unread ' : ''}${g.kind} ${g.url}`).join(' + ')
        lines.push(
          `Certificate: ${c.forThisPlace ? 'for this place' : `NOT for this place: ${c.notThisPlaceWhy}`} · ${c.agency || 'agency not named'}${c.expiresAsWritten ? ` · until ${c.expiresAsWritten}${c.expired ? ' (RUN OUT)' : c.expires ? '' : ' (date not read)'}` : ''} · from ${where}: ${read} · ours: ${ours.cert || '(no hechsher)'}`,
        )
        if (c.locations.length) lines.push(`Locations on it: ${c.locations.join('; ')} · ours: ${r.address ?? ''}`)
        const ft = c.foodTypes.map((f) => f.type)
        const unchecked = c.foodTypes.some((f) => f.quoteCheck === 'unseen')
        lines.push(
          `Meat/Dairy/Parve: ${c.forThisPlace ? ft.join(', ') || 'it doesn’t say' : 'not read: not this place’s'}${c.foodTypes.map((f) => ` · "${f.quote}"`).join('')}${unchecked ? ' · read off a picture: words not checked' : ''} · ours: ${ours.t.join(', ') || '(empty)'}`,
        )
        if (c.cholovYisroel) lines.push(`Cholov Yisroel: ${c.cholovYisroel} · "${c.cholovYisroelQuote}"`)
        if (c.note) lines.push(`Note: ${c.note}`)
        if (!c.forThisPlace) summary.foodType.notThisPlace++
        else if (!ft.length) summary.foodType.certSilent++
        else if (!ours.t.length) summary.foodType.oursEmpty++
        else if (same(ft, ours.t)) summary.foodType.agree++
        else summary.foodType.differ++
        if (unchecked) summary.foodType.unchecked++
        shotUrl = (got.find((g) => g.kind === 'page')?.url ?? '') || start
      }
    }
    const dir = path.join(root, 'items', id)
    mkdirSync(dir, { recursive: true })
    writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ shul: `${r.name}, ${r.address ?? ''} · hechsher ${ours.cert || '(none)'}`, url: start || ours.website }, null, 1))
    writeFileSync(path.join(dir, 'read-ours.json'), JSON.stringify({ read: lines, readFailed: false }, null, 1))
    if (shotUrl && !/\.pdf(\?|$)/i.test(shotUrl)) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
      try {
        await page.goto(shotUrl, { waitUntil: 'load', timeout: 30_000 })
        await page.waitForTimeout(1500)
        await page.screenshot({ path: path.join(dir, 'shot.jpg'), type: 'jpeg', quality: 55 })
      } catch {
      } finally {
        await page.close()
      }
    }
    writeFileSync(path.join(root, 'summary.json'), JSON.stringify(summary, null, 1))
  }
} finally {
  await browser.close()
  await renderer.close?.()
}
console.log(JSON.stringify(summary, null, 1))
