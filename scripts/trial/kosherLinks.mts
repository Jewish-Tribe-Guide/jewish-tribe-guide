// The kosher list trial's fourth step (Dec 21): a list that gives a place
// no street address often links it somewhere that does: its page on the
// agency's site (Keystone-K, OU), its letter of certification (Star-K) or
// its own website (Lighthouse, some of Mekor's). The user: "I imagine
// somewhere on the site they use a real address it might just be harder to
// find." For each place a list read gave no street number, this finds the
// place on the list page with its links kept, asks which link is that
// place's own, follows it, reads the address there, and asks Google again
// with it, beside what Google said from the list's words alone. Reads only:
// writes nothing anywhere but the trial's folder.
//
//   npx tsx scripts/trial/kosherLinks.mts <read-trial> <links-trial>
//
// Then judge it: JUDGE_KIND=places npx tsx scripts/trial/judge.mts <links-trial>

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { extractText, getDocumentProxy } from 'unpdf'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const [readTrial, linksTrial] = process.argv.slice(2)
const apiKey = process.env.OPENAI_API_KEY
const googleKey = process.env.GOOGLE_MAPS_SERVER_KEY
if (!readTrial || !linksTrial || !apiKey || !googleKey) {
  console.error('Usage: npx tsx scripts/trial/kosherLinks.mts <read-trial> <links-trial>; needs OPENAI_API_KEY and GOOGLE_MAPS_SERVER_KEY.')
  process.exit(1)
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
const { namesOverlap } = await import('../../src/lib/googlePlaces')
const model = process.env.TRIAL_MODEL ?? DEFAULT_READER_MODEL

type Place = { name: string; address?: string; city?: string; state?: string; kind?: string }
type Found = { name: string; address: string; status: string; types: string[] } | null

const bare = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '')
const number = (a: string) => a.match(/\b(\d+)[a-z]?\b/i)?.[1] ?? null
/** A street number somewhere in it, in any order: "2471 Albany Ave.",
 *  "290 8th Avenue", "7002-A Reisterstown Road", "Hahaganah 21". A ZIP code
 *  or a P.O. box is not one. */
const hasStreetNumber = (a = '') => /\d/.test(a.replace(/\b\d{5}(-\d{4})?\b/g, '').replace(/\bp\.?\s*o\.?\s*box\s*\d+/gi, ''))
const spread = <T,>(xs: T[], n: number) => (xs.length <= n ? xs : Array.from({ length: n }, (_, i) => xs[Math.floor((i * xs.length) / n)]))
const PER_LIST = 30
// KCL gives names only, and its PDF is Lakewood's (as kosherGoogle.mts).
const TOWN: Record<string, string> = { kcl: 'Lakewood, NJ' }

const renderer = pageRenderer()

/** A page's html (or a PDF's words), plain first, then in a browser. */
async function get(url: string): Promise<{ html: string | null; text: string; finalUrl: string } | { failed: string }> {
  let why = ''
  try {
    const res = await fetch(url, { headers: WATCH_FETCH_HEADERS, redirect: 'follow', signal: AbortSignal.timeout(30_000) })
    const type = res.headers.get('content-type') ?? ''
    if (res.ok && (type.includes('pdf') || /\.pdf$/i.test(url))) {
      const { text } = await extractText(await getDocumentProxy(new Uint8Array(await res.arrayBuffer())), { mergePages: true })
      return { html: null, text: Array.isArray(text) ? text.join('\n') : text, finalUrl: res.url }
    }
    const html = await res.text()
    const title = /<title[^>]*>([^<]*)/i.exec(html)?.[1] ?? ''
    if (res.ok && !isChallenge(title, html) && htmlToText(html).length > 600) return { html, text: htmlToText(html), finalUrl: res.url }
    why = res.ok ? 'too little text' : `answered ${res.status}`
  } catch (err) {
    why = err instanceof Error ? err.message : String(err)
  }
  if (!renderer.render) return { failed: why }
  const drawn = await renderer.render(url, () => {})
  return drawn ? { html: drawn.body, text: htmlToText(drawn.body), finalUrl: drawn.url } : { failed: why }
}

/** The page's words with every link written in beside its words, so the
 *  reader can say which belongs to a place. */
function linkedText(html: string, base: string): string {
  return htmlToText(
    html.replace(/<a\b[^>]*\bhref\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi, (_, _q, href: string, inner: string) => {
      let to = ''
      try {
        to = new URL(href.replace(/&amp;/g, '&'), base).toString()
      } catch {}
      const keep = /^https?:/.test(to) && !/^#/.test(href) && to.split('#')[0] !== base.split('#')[0]
      return keep ? `${inner} ⟨${to}⟩` : inner
    }),
  )
}

async function ask<T>(system: string, user: string): Promise<T> {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
    signal: AbortSignal.timeout(180_000),
  })
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string }; choices?: { message?: { content?: string } }[] }
  if (!res.ok) throw new Error(`${res.status} ${body.error?.message ?? ''}`)
  return JSON.parse(body.choices?.[0]?.message?.content ?? '{}') as T
}

const WHICH_LINK = `You are reading part of a kosher certification agency's list of the places it certifies. Links are written as ⟨url⟩ right after the words they're on.

Say which link belongs to the one place you're asked about: its own page on the agency's site, its letter or certificate of certification, or its own website. Only a link that sits with that place's entry, never one for the place before or after it, never the site's menus, a map search, a phone number or an email. If its entry has no such link, say null.

Answer as JSON: {"link": "<url>" or null, "kind": "agency page" | "certificate" | "website" | null}`

const ONWARD = `You are reading a kosher certification agency's page for one place. Links are written as ⟨url⟩ right after the words they're on.

Say which link is that place's own certificate or letter of certification (often a PDF), or else its own website. Never the site's menus, other places, a map search, a phone number or an email, and never a certificate for a different place. If there is none, say null.

Answer as JSON: {"link": "<url>" or null, "kind": "certificate" | "website" | null}`

const ADDRESS = `You are reading a web page or PDF about one place a kosher certification agency lists. Give that place's street address exactly as the page gives it, only from these words, never from what you know. If the page gives more than one location, give the one the agency's list means (its town, if given) or, if you can't tell, none. If it gives no street address, say "".

Answer as JSON: {"address": "", "city": "", "state": ""}`

async function google(input: string): Promise<Found> {
  const url =
    `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=${encodeURIComponent(input)}` +
    `&inputtype=textquery&fields=place_id,name,formatted_address,business_status,types&key=${googleKey}`
  const data = (await (await fetch(url, { signal: AbortSignal.timeout(15_000) })).json()) as { status: string; candidates?: { name?: string; formatted_address?: string; business_status?: string; types?: string[] }[] }
  const c = data.candidates?.[0]
  return c ? { name: c.name ?? '', address: c.formatted_address ?? '', status: c.business_status ?? '', types: c.types ?? [] } : null
}

/** As kosherGoogle.mts: Google's place beside the list's words. */
function verdict(name: string, address: string, g: Found): string {
  if (!g) return 'Google couldn’t find it'
  const sameName = namesOverlap(g.name, name)
  const n = number(address)
  const closed = g.status === 'CLOSED_PERMANENTLY' ? ', permanently closed' : g.status === 'CLOSED_TEMPORARILY' ? ', temporarily closed' : ''
  if (sameName && n && number(g.address) === n) return `same place${closed}`
  if (sameName && n) return `same name, different address${closed}`
  if (sameName) return `same place by name${closed}`
  return `different name${n && number(g.address) === n ? ', same address' : ''}${closed}`
}

const root = path.resolve('trials', linksTrial)
mkdirSync(path.join(root, 'items'), { recursive: true })
const lists = JSON.parse(readFileSync(path.resolve('trials', readTrial, 'lists.json'), 'utf8')) as { agency: string; url: string }[]
const summary: Record<string, unknown>[] = []

for (const item of readdirOrEmpty(path.resolve('trials', readTrial, 'items'))) {
  const readFile = path.resolve('trials', readTrial, 'items', item, 'read-ours.json')
  const meta = JSON.parse(readFileSync(path.resolve('trials', readTrial, 'items', item, 'meta.json'), 'utf8')) as { shul: string; url: string }
  const places = (JSON.parse(readFileSync(readFile, 'utf8')).places ?? []) as Place[]
  const all = places.filter((p) => !hasStreetNumber(p.address))
  if (!all.length) continue
  const asked = spread(all, PER_LIST)
  console.log(`${meta.shul}: ${asked.length} of ${all.length} with no street number`)
  const lines: string[] = []
  const counts: Record<string, number> = {}
  const tally = (k: string) => (counts[k] = (counts[k] ?? 0) + 1)

  const listUrl = lists.find((l) => l.agency === meta.shul)?.url ?? meta.url
  let page = await get(listUrl)
  // A list that draws its places in the browser (OU's) has few of their
  // names in its plain page: draw it.
  const named = (t: string) => asked.filter((p) => bare(t).includes(bare(p.name).slice(0, 14))).length
  if (!('failed' in page) && page.html && named(page.text) < asked.length / 2 && renderer.render) {
    const drawn = await renderer.render(listUrl, () => {})
    if (drawn && named(htmlToText(drawn.body)) > named(page.text)) page = { html: drawn.body, text: htmlToText(drawn.body), finalUrl: drawn.url }
  }
  const text = 'failed' in page || !page.html ? '' : linkedText(page.html, page.finalUrl)
  const rows = text.split('\n')
  if (!text) lines.push(`The list page couldn’t be read with its links: ${'failed' in page ? page.failed : 'a PDF has none'}`)

  for (const p of asked) {
    const was = [p.address, p.city, p.state].filter(Boolean).join(', ') || TOWN[item] || ''
    const before = await google([p.name, was].filter(Boolean).join(', ')).catch(() => null)
    const head = `${p.name} (${was || 'no address'}) — before: ${before ? `${before.name}, ${before.address}` : '—'} → ${verdict(p.name, p.address ?? '', before)}`
    const key = bare(p.name).slice(0, 14)
    const at = key.length >= 3 ? rows.findIndex((r) => bare(r).includes(key)) : -1
    const near = at < 0 ? '' : rows.slice(Math.max(0, at - 2), at + 10).join('\n')
    if (!near.includes('⟨')) {
      tally(at < 0 ? 'not found on the page' : 'no link beside it')
      lines.push(`${head}\n   no link: ${at < 0 ? 'its name isn’t on the page as read' : 'nothing linked beside it'}`)
      continue
    }
    let link: { link?: string | null; kind?: string | null } = {}
    try {
      link = await ask(WHICH_LINK, `The place: ${p.name}\n\nThe list, around it:\n${near}`)
    } catch (err) {
      lines.push(`${head}\n   which link failed: ${err instanceof Error ? err.message : err}`)
      continue
    }
    if (!link.link) {
      tally('no link of its own')
      lines.push(`${head}\n   no link of its own beside it`)
      continue
    }
    const there = await get(link.link)
    if ('failed' in there) {
      tally('its link failed')
      lines.push(`${head}\n   ${link.kind}: ${link.link} — couldn’t read it: ${there.failed}`)
      continue
    }
    const readAt = (t: string) => ask<{ address?: string; city?: string; state?: string }>(ADDRESS, `The place: ${p.name}${was ? ` (the list says: ${was})` : ''}\n\n${t.slice(0, 40_000)}`).catch(() => ({}) as { address?: string; city?: string; state?: string })
    let read = await readAt(there.text)
    // The agency's own page for a place often has no address but links its
    // certificate (VKM's PDF) or its website (Keystone-K's, in a closed
    // fold): follow that one more link.
    if (!hasStreetNumber(read.address) && link.kind === 'agency page' && there.html) {
      const next = await ask<{ link?: string | null; kind?: string | null }>(ONWARD, `The place: ${p.name}\n\nIts page:\n${linkedText(there.html, there.finalUrl).slice(0, 30_000)}`).catch(() => ({}) as { link?: string | null; kind?: string | null })
      const onward = next.link && next.link !== link.link ? await get(next.link) : null
      if (onward && !('failed' in onward)) {
        const again = await readAt(onward.text)
        if (hasStreetNumber(again.address)) {
          read = again
          link = { link: `${link.link} → ${next.link}`, kind: `${link.kind} → ${next.kind}` }
        }
      }
    }
    const now = [read.address, read.city, read.state].filter(Boolean).join(', ')
    if (!hasStreetNumber(read.address)) {
      tally('no address on its page')
      lines.push(`${head}\n   ${link.kind}: ${link.link} — no street address there${now ? ` (only “${now}”)` : ''}`)
      continue
    }
    const after = await google(`${p.name}, ${now}`).catch(() => null)
    const v = verdict(p.name, read.address ?? '', after)
    tally(`address found → ${v.split(',')[0]}`)
    lines.push(`${head}\n   ${link.kind}: ${link.link}\n   address there: ${now}\n   after: ${after ? `${after.name}, ${after.address}` : '—'} → ${v}`)
  }

  const dir = path.join(root, 'items', item)
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, 'read-ours.json'), JSON.stringify({ read: lines }, null, 1))
  writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ shul: `${meta.shul}: ${asked.length} of ${all.length} with no street number`, url: meta.url }, null, 1))
  const shot = path.resolve('trials', readTrial, 'items', item, 'shot.jpg')
  if (existsSync(shot)) writeFileSync(path.join(dir, 'shot.jpg'), readFileSync(shot))
  console.log(' ', counts)
  summary.push({ list: meta.shul, asked: asked.length, of: all.length, ...counts })
}
writeFileSync(path.join(root, 'summary.json'), JSON.stringify(summary, null, 1))
await renderer.close?.()
process.exit(0)

function readdirOrEmpty(dir: string): string[] {
  return existsSync(dir) ? readdirSync(dir).sort() : []
}
