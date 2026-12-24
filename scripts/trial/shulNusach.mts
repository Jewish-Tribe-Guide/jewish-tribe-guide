// The shul denomination and nusach trial (Dec 21): can a shul's own
// website fill Denomination and Nusach? The user, Dec 21: "Also nussach
// and denomination for minyan if possible." Nothing fills or keeps either
// today; Philly's live shuls have Denomination on every one (a person
// wrote it) and Nusach on one.
//
//   npx tsx scripts/trial/shulNusach.mts <trial-name>
//
// For each live shul (any community's page with a Denomination field),
// the website's home page is read, with its About and Davening/Services
// pages when it links them. The AI picks Denomination and Nusach from the
// page's own choices, only when the site's words say so or name an
// affiliation that does (the OU, USCJ, URJ, Reconstructing Judaism,
// Chabad-Lubavitch), quoting the words. Then judge it:
// JUDGE_KIND=places npx tsx scripts/trial/judge.mts <trial>
//
// Reads only: production through the read key, before any other request;
// after that, anything aimed at the database is refused.

import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { chromium } from '@playwright/test'
import { readLiveWithReadKey } from '../liveReadKey.mjs'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const apiKey = process.env.OPENAI_API_KEY
const [name] = process.argv.slice(2)
if (!name || !apiKey) {
  console.error('Usage: npx tsx scripts/trial/shulNusach.mts <trial-name>; needs OPENAI_API_KEY.')
  process.exit(1)
}
const only = process.env.ONLY

readLiveWithReadKey()
const db = createClient(process.env.PROD_SUPABASE_URL!, process.env.PROD_SUPABASE_READ_KEY!, { auth: { persistSession: false } })
type Field = { key: string; type: string; options?: { value: string }[] }
const { data: cats, error: catErr } = await db.from('category').select('id, community_id, fields')
if (catErr) throw new Error(catErr.message)
// A shul page: one with minyan times and a Denomination field.
const pages = (cats ?? []).filter((c) => (c.fields as Field[]).some((f) => f.type === 'minyanim') && (c.fields as Field[]).some((f) => f.key === 'denomination'))
const shuls: { community: string; name: string; address: string; state?: string; d: Record<string, unknown>; denoms: string[]; nusachs: string[] }[] = []
for (const c of pages) {
  const fields = c.fields as Field[]
  const opts = (k: string) => (fields.find((f) => f.key === k)?.options ?? []).map((o) => o.value)
  const { data, error } = await db.from('resource').select('name, address, details').eq('community_id', c.community_id).eq('category', c.id).eq('status', 'approved')
  if (error) throw new Error(error.message)
  for (const r of data ?? []) shuls.push({ community: c.community_id, name: r.name, address: r.address ?? '', d: r.details ?? {}, denoms: opts('denomination'), nusachs: opts('nusach') })
}

// SHULS=<trial> reads that trial's shuls.json ([{ shul, website }]) in place
// of the guide's own, with the guide's choices for each field: the
// set-aside shuls (Dec 22), which have no listing to compare with.
if (process.env.SHULS) {
  const { readFileSync } = await import('node:fs')
  const given = JSON.parse(readFileSync(path.join('trials', process.env.SHULS, 'shuls.json'), 'utf8')) as { shul: string; website: string; city?: string; address?: string }[]
  const like = shuls[0]
  // The set-aside shuls have a city and no address: its state, for the
  // movement's list.
  const STATE: Record<string, string> = { Cleveland: 'OH', Boston: 'MA', Detroit: 'MI', Chicago: 'IL', Miami: 'FL', 'St. Louis': 'MO', Baltimore: 'MD', 'Los Angeles': 'CA', Atlanta: 'GA' }
  shuls.splice(0, shuls.length, ...given.map((g) => ({ community: 'set-aside', name: g.shul, address: g.address ?? '', state: STATE[g.city ?? ''], d: { website: g.website }, denoms: like?.denoms ?? [], nusachs: like?.nusachs ?? [] })))
}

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
const { readMovementAgreed } = await import('../../src/lib/movementRead')
const { fetchOuShuls, onOuList, stateOf } = await import('../../src/lib/movementLists')
// The Orthodox Union's list, a state at a time, read once a run. A state
// whose list can't be read gives nothing, and the shul is read without it.
const ouLists = new Map<string, Awaited<ReturnType<typeof fetchOuShuls>>>()
const ouList = async (state: string) => {
  if (!state) return []
  if (!ouLists.has(state)) ouLists.set(state, await fetchOuShuls(state).catch(() => []))
  return ouLists.get(state)!
}
const model = process.env.TRIAL_MODEL ?? DEFAULT_READER_MODEL

const renderer = pageRenderer()
async function get(url: string): Promise<{ text: string; html: string; url: string } | null> {
  try {
    const res = await fetch(url, { headers: WATCH_FETCH_HEADERS, redirect: 'follow', signal: AbortSignal.timeout(20_000) })
    const html = await res.text()
    const title = /<title[^>]*>([^<]*)/i.exec(html)?.[1] ?? ''
    if (res.ok && !isChallenge(title, html) && htmlToText(html).length > 400) return { text: htmlToText(html), html, url: res.url }
  } catch {}
  if (!renderer.render) return null
  const drawn = await renderer.render(url, () => {}).catch(() => null)
  return drawn ? { text: htmlToText(drawn.body), html: drawn.body, url: drawn.url } : null
}

/** The site's About and Davening pages, when its home page links them. */
function linked(html: string, base: string): string[] {
  const out: string[] = []
  for (const want of [/about|our[- ]story|who[- ]we|mission|history/i, /daven|services|minyan|prayer|worship|schedule/i]) {
    for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
      const label = m[2].replace(/<[^>]+>/g, ' ')
      if (!want.test(label) && !want.test(m[1])) continue
      try {
        const u = new URL(m[1].replace(/&amp;/g, '&'), base)
        if (u.host !== new URL(base).host || /\.(pdf|jpe?g|png)$/i.test(u.pathname) || u.toString() === base) continue
        if (!out.includes(u.toString())) {
          out.push(u.toString())
          break
        }
      } catch {}
    }
  }
  return out
}

/** The hosts a page links out to: a link to its movement's own site says
 *  the movement (movementInLinks, Dec 23). */
function outLinks(html: string, base: string): string[] {
  const own = new URL(base).host.replace(/^www\./, '')
  const out = new Set<string>()
  for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["'](https?:\/\/[^"'#\s]+)["']/gi)) {
    try {
      const h = new URL(m[1]).host.toLowerCase()
      if (h.replace(/^www\./, '') !== own) out.add(h)
    } catch {}
  }
  return [...out]
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)
const root = path.resolve('trials', name)
mkdirSync(path.join(root, 'items'), { recursive: true })
const summary = { shuls: 0, noSite: 0, unread: 0, denomination: { agree: 0, differ: 0, siteSilent: 0, oursEmpty: 0, dropped: 0 }, nusach: { agree: 0, differ: 0, siteSilent: 0, oursEmpty: 0, dropped: 0 } }
const tally = (k: 'denomination' | 'nusach', got: string, ours: string) => {
  const s = summary[k]
  if (!got) s.siteSilent++
  else if (!ours) s.oursEmpty++
  else if (got.toLowerCase() === ours.toLowerCase()) s.agree++
  else s.differ++
}
const browser = await chromium.launch()
try {
  for (const s of shuls) {
    const id = `${s.community}-${slug(s.name)}`
    if (only && !id.includes(only)) continue
    summary.shuls++
    const website = (s.d.website as string) || ''
    const ours = { denomination: String(s.d.denomination ?? ''), nusach: String(s.d.nusach ?? '') }
    console.log(`${id}  ${website || '(no website)'}`)
    const parts: string[] = []
    const read: string[] = []
    const links = new Set<string>()
    if (website) {
      const home = await get(website)
      if (home) {
        parts.push(home.text.slice(0, 12_000))
        for (const h of outLinks(home.html, home.url)) links.add(h)
        read.push('home')
        for (const u of linked(home.html, home.url)) {
          const p = await get(u)
          if (p) {
            parts.push(p.text.slice(0, 8_000))
            for (const h of outLinks(p.html, p.url)) links.add(h)
            read.push(new URL(u).pathname)
          }
        }
      }
    }
    const lines: string[] = []
    let asked: unknown = null
    if (!website) summary.noSite++
    else if (!parts.length) summary.unread++
    if (!parts.length) {
      lines.push(`Denomination: ${website ? 'the site couldn’t be read' : 'no website'} · ours: ${ours.denomination || '(empty)'}`)
      if (s.nusachs.length) lines.push(`Nusach: nothing read · ours: ${ours.nusach || '(empty)'}`)
    } else {
      const listed = process.env.NO_LISTS ? null : onOuList(website, await ouList(s.state ?? stateOf(s.address)))
      const ask = { name: s.name, address: s.address, denoms: s.denoms, nusachs: s.nusachs, parts, links: [...links], ...(listed ? { listed } : {}) }
      const got = await readMovementAgreed(ask, { apiKey: apiKey!, model })
      // What the reader was given, so a judged reading can become an exam
      // case (scripts/exam/fields.mts).
      asked = ask
      const r = { denomination_quote: got.denominationQuote, nusach_quote: got.nusachQuote }
      const d = { value: got.denomination, why: got.denominationWhy }
      const n = { value: got.nusach, why: got.nusachWhy }
      const den = d.value
      const nus = n.value
      if (d.why) summary.denomination.dropped++
      if (n.why) summary.nusach.dropped++
      lines.push(`Denomination: ${den || 'the site doesn’t say'}${den && r.denomination_quote ? ` · "${r.denomination_quote}"` : d.why} · ours: ${ours.denomination || '(empty)'}`)
      lines.push(`Nusach: ${nus || 'the site doesn’t say'}${nus && r.nusach_quote ? ` · "${r.nusach_quote}"` : n.why} · ours: ${ours.nusach || (s.nusachs.length ? '(empty)' : '(no Nusach field here)')}`)
      tally('denomination', den, ours.denomination)
      tally('nusach', nus, ours.nusach)
    }
    const dir = path.join(root, 'items', id)
    mkdirSync(dir, { recursive: true })
    writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ shul: `${s.name}, ${s.address} · read: ${read.join(', ') || 'nothing'}`, url: website }, null, 1))
    writeFileSync(path.join(dir, 'read-ours.json'), JSON.stringify({ read: lines, readFailed: false }, null, 1))
    if (asked) writeFileSync(path.join(dir, 'asked.json'), JSON.stringify(asked))
    if (website && parts.length) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
      try {
        await page.goto(website, { waitUntil: 'load', timeout: 30_000 })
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
