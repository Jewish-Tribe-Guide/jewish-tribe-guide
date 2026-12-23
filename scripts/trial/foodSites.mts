// The food website trial (Dec 21): can a food place's own website give
// what the kosher lists and Google leave out? The user, Dec 21, asked
// for "a short description of each place", and for Meat/Dairy filled the
// way a shul's nussach is. Food's Short Description ("Bagel Shop", 27
// characters at most) is written by a person on every listing today and
// nothing fills it, so a place found on a kosher list arrives without one.
//
//   npx tsx scripts/trial/foodSites.mts <trial-name> [match-trial]
//
// Two groups of places:
// - ours: Philly's live food listings, read with the read-only key, so a
//   draft sits beside what a person wrote;
// - new (with a match trial): the places Keystone-K's, Mekor's and IKC's
//   lists have that we don't, found on Google the way the watch files
//   them, kept only where Google's place has the list's name and street
//   number; Google gives its website, summary and kinds.
// For each, the site's home page (and its About and Menu pages when it
// links them) is read, and the AI drafts a Short Description from the
// site's words, Google's summary and kinds and the list's Store Type, and
// says Meat, Dairy or Parve only when the site's words say so, quoting
// them. Then judge it: JUDGE_KIND=places npx tsx scripts/trial/judge.mts <trial>
//
// Reads only: production through the read key, before any other request;
// after that, anything aimed at the database is refused.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright'
import { readLiveWithReadKey } from '../liveReadKey.mjs'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const apiKey = process.env.OPENAI_API_KEY
const googleKey = process.env.GOOGLE_MAPS_SERVER_KEY
if (!apiKey || !googleKey) {
  console.error('Needs OPENAI_API_KEY and GOOGLE_MAPS_SERVER_KEY.')
  process.exit(1)
}
const [name, matchTrial] = process.argv.slice(2)
if (!name) {
  console.error('Usage: npx tsx scripts/trial/foodSites.mts <trial-name> [match-trial]')
  process.exit(1)
}
const only = process.env.ONLY

// Philly's food page, read once. The keys are Philly's own (s, t,
// foodType): the trial's shortcut, where a watch would find the fields by
// what they hold.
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
const { namesOverlap, fetchPlaceSync } = await import('../../src/lib/googlePlaces')
const { quoteOn, oneOf, contradicted } = await import('../../src/lib/quoteCheck')
const model = process.env.TRIAL_MODEL ?? DEFAULT_READER_MODEL

type Item = {
  id: string; group: 'ours' | 'new'; name: string; address: string; website: string | null
  summary: string | null; kinds: string[]; listStoreType: string; listFoodType: string; from?: string
  oursShort?: string; oursFoodType?: string; oursStoreType?: string
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)
const text = (v: unknown) => (Array.isArray(v) ? v.join(', ') : typeof v === 'string' ? v : '')
const items: Item[] = []
for (const r of rows ?? []) {
  const d = (r.details ?? {}) as Record<string, unknown>
  items.push({
    id: `ours-${slug(r.name)}`, group: 'ours', name: r.name, address: r.address ?? '', website: (d.website as string) || null,
    summary: (d.googleDescription as string) || null, kinds: [], listStoreType: '', listFoodType: '',
    oursShort: text(d.s), oursFoodType: text(d.t), oursStoreType: text(d.foodType),
  })
  // Google's kinds, for drafting as a new place would have them. Basic
  // data only: no extra charge beyond the request.
  const placeId = d.placeId as string | undefined
  if (placeId) items[items.length - 1].kinds = (await fetchPlaceSync(placeId, { statusOnly: true }))?.types ?? []
}

let googleCalls = 0
const number = (a: string) => a.match(/\b(\d+)[a-z]?\b/i)?.[1] ?? null
if (matchTrial) {
  // LISTS=a,b: other lists of the match trial (the set-aside lists, Dec 22).
  for (const list of process.env.LISTS?.split(',').filter(Boolean) ?? ['keystone-k', 'mekor-habracha', 'ikc']) {
    const file = path.resolve('trials', matchTrial, 'items', list, 'new.json')
    if (!existsSync(file)) continue
    const places = JSON.parse(readFileSync(file, 'utf8')) as { name: string; address?: string; city?: string; state?: string; store_type?: string; food_type?: string }[]
    for (const p of places) {
      const where = [p.address, p.city, p.state].filter(Boolean).join(', ')
      if (!number(where)) continue
      googleCalls++
      const url = `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=${encodeURIComponent(`${p.name} ${where}`)}&inputtype=textquery&fields=place_id,name,formatted_address&key=${googleKey}`
      const c = ((await (await fetch(url)).json()) as { candidates?: { place_id: string; name?: string; formatted_address?: string }[] }).candidates?.[0]
      if (!c || !namesOverlap(c.name ?? '', p.name) || number(c.formatted_address ?? '') !== number(where)) continue
      googleCalls++
      const g = await fetchPlaceSync(c.place_id)
      if (!g || g.businessStatus === 'CLOSED_PERMANENTLY') continue
      const id = `new-${slug(p.name)}`
      if (items.some((i) => i.id === id)) continue
      items.push({
        id, group: 'new', name: g.name ?? p.name, address: g.address ?? where, website: g.website, summary: g.description,
        kinds: g.types ?? [], listStoreType: p.store_type ?? '', listFoodType: p.food_type ?? '', from: list,
      })
    }
  }
}

// Style for the draft: what people wrote on our listings, the place's own left out.
const examples = items.filter((i) => i.group === 'ours' && i.oursShort).map((i) => ({ name: i.name, s: i.oursShort! }))

const PROMPT = `You write the Short Description for a kosher food place's listing on a community guide: a few words shown under its name, at most 27 characters, saying what kind of place it is. Title Case, no period, no "kosher" (every place here is), no city. Examples people wrote:
{EXAMPLES}

You get the place's name, Google's one-line summary and kinds of place if any, the kind its kosher list gives if any, and the words of its own website. Draft from those only; never from what you know of the place.

Also say whether the place is Meat, Dairy or Parve, only if the website's words say so: "dairy restaurant", "fleishig", "milchig", "cholov Yisroel", "pareve bakery", "a meat restaurant". A menu with cheese or with meat is not enough; the site has to say it. Quote the words.

Answer as JSON: {"short_description":"...","short_from":"which of the inputs it came from, few words","food_type":"Meat"|"Dairy"|"Parve"|"","food_type_quote":"the site's words, or empty"}`

type Got = { how: string; text: string; html: string | null; finalUrl: string } | null
const renderer = pageRenderer()
async function get(url: string): Promise<Got> {
  try {
    const res = await fetch(url, { headers: WATCH_FETCH_HEADERS, redirect: 'follow', signal: AbortSignal.timeout(20_000) })
    const html = await res.text()
    const title = /<title[^>]*>([^<]*)/i.exec(html)?.[1] ?? ''
    const t = htmlToText(html)
    if (res.ok && !isChallenge(title, html) && t.length > 400) return { how: 'plain', text: t, html, finalUrl: res.url }
  } catch {}
  if (!renderer.render) return null
  const drawn = await renderer.render(url, () => {}).catch(() => null)
  return drawn ? { how: 'browser', text: htmlToText(drawn.body), html: drawn.body, finalUrl: drawn.url } : null
}

/** The site's About and Menu pages, when its home page links them. */
function linked(html: string, base: string): string[] {
  const out: string[] = []
  for (const want of [/about|our[- ]story|who[- ]we/i, /menu/i]) {
    for (const m of html.matchAll(/<a\b[^>]*href="([^"#]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
      const label = m[2].replace(/<[^>]+>/g, ' ')
      if (!want.test(label) && !want.test(m[1])) continue
      try {
        const u = new URL(m[1], base)
        if (u.host !== new URL(base).host || /\.(pdf|jpe?g|png)$/i.test(u.pathname)) continue
        if (!out.includes(u.toString()) && u.toString() !== base) {
          out.push(u.toString())
          break
        }
      } catch {}
    }
  }
  return out
}

const root = path.resolve('trials', name)
mkdirSync(path.join(root, 'items'), { recursive: true })
const summary = { ours: 0, new: 0, noSite: 0, unread: 0, shortSame: 0, foodType: { agree: 0, differ: 0, siteSilent: 0, oursEmpty: 0, quoteNotOnSite: 0 } }
const browser = await chromium.launch()
try {
  // NEW_ONLY=1 reads only the places from the lists; the guide's own still
  // give the style for a draft.
  for (const it of process.env.NEW_ONLY ? items.filter((i) => i.group === 'new') : items) {
    if (only && !it.id.includes(only)) continue
    summary[it.group]++
    const dir = path.join(root, 'items', it.id)
    mkdirSync(dir, { recursive: true })
    console.log(`${it.id}  ${it.website ?? '(no website)'}`)
    const parts: string[] = []
    const pages: string[] = []
    if (it.website) {
      const home = await get(it.website)
      if (home) {
        parts.push(home.text.slice(0, 12_000))
        pages.push('home')
        for (const u of home.html ? linked(home.html, home.finalUrl) : []) {
          const p = await get(u)
          if (p) {
            parts.push(p.text.slice(0, 8_000))
            pages.push(new URL(u).pathname)
          }
        }
      }
    }
    if (!it.website) summary.noSite++
    else if (!parts.length) summary.unread++
    const examplesText = examples.filter((e) => e.name !== it.name).slice(0, 25).map((e) => `- ${e.name}: ${e.s}`).join('\n')
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: PROMPT.replace('{EXAMPLES}', examplesText) },
          {
            role: 'user',
            content: [
              `Name: ${it.name}`,
              `Google's summary: ${it.summary ?? '(none)'}`,
              `Google's kinds: ${it.kinds.join(', ') || '(none)'}`,
              `Its kosher list calls it: ${it.listStoreType || '(nothing)'}`,
              `Website words:\n${parts.join('\n\n---\n\n') || '(no website read)'}`,
            ].join('\n'),
          },
        ],
      }),
      signal: AbortSignal.timeout(120_000),
    })
    const body = (await res.json()) as { choices?: { message?: { content?: string } }[]; error?: { message?: string } }
    if (!res.ok) throw new Error(body.error?.message ?? String(res.status))
    const r = JSON.parse(body.choices?.[0]?.message?.content ?? '{}') as { short_description?: string; short_from?: string; food_type?: string; food_type_quote?: string }
    // A draft the place's own name or its list contradicts doesn't stand
    // (quoteCheck.ts): it is left for a person, and the line says why.
    const drafted = (r.short_description ?? '').trim()
    const clash = drafted ? contradicted(drafted, { name: it.name, foodType: it.group === 'new' ? it.listFoodType : '' }) : null
    const short = clash ? '' : drafted
    if (clash) r.short_from = `not kept: “${drafted}” (${r.short_from || '?'}), but ${clash}`
    // Meat, Dairy or Parve stands only on words that are on the site, and
    // only as one of the three (quoteCheck.ts).
    const said = oneOf(r.food_type, ['Meat', 'Dairy', 'Parve'])
    const ft = said && quoteOn(r.food_type_quote, parts) === 'on' ? said : ''
    if (said && !ft) summary.foodType.quoteNotOnSite++
    const read = [
      `Short Description: ${short || '(none)'}${short.length > 27 ? ` (${short.length} characters, over 27)` : ''} · from ${r.short_from || '?'}${it.group === 'ours' ? ` · ours: ${it.oursShort || '(empty)'}` : ''}`,
      `Meat/Dairy: ${ft || 'the site doesn’t say'}${ft && r.food_type_quote ? ` · "${r.food_type_quote}"` : said && !ft ? ` (it said ${said}, on words that aren’t on the site: “${r.food_type_quote ?? ''}”)` : ''}${it.group === 'ours' ? ` · ours: ${it.oursFoodType || '(empty)'}` : it.listFoodType ? ` · the list: ${it.listFoodType}` : ''}`,
    ]
    if (it.group === 'ours') {
      if (short.toLowerCase() === (it.oursShort ?? '').toLowerCase()) summary.shortSame++
      if (!ft) summary.foodType.siteSilent++
      else if (!it.oursFoodType) summary.foodType.oursEmpty++
      else if (it.oursFoodType.toLowerCase().split(',').map((x) => x.trim()).includes(ft.toLowerCase())) summary.foodType.agree++
      else summary.foodType.differ++
    }
    const shown = [
      `${it.group === 'ours' ? 'On the site now' : `New, from ${it.from}'s list`}: ${it.name}, ${it.address}`,
      `Read: ${it.website ? (pages.length ? pages.join(', ') : 'the site couldn’t be read') : 'no website'}`,
      `Google's summary: ${it.summary ?? '(none)'}`,
    ].join(' · ')
    writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ shul: shown, url: it.website ?? '' }, null, 1))
    writeFileSync(path.join(dir, 'read-ours.json'), JSON.stringify({ read, readFailed: false }, null, 1))
    if (it.website && parts.length) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
      try {
        await page.goto(it.website, { waitUntil: 'load', timeout: 30_000 })
        await page.waitForTimeout(1500)
        await page.screenshot({ path: path.join(dir, 'shot.jpg'), type: 'jpeg', quality: 55 })
      } catch {
      } finally {
        await page.close()
      }
    }
    writeFileSync(path.join(root, 'summary.json'), JSON.stringify({ ...summary, googleCalls }, null, 1))
  }
} finally {
  await browser.close()
  await renderer.close?.()
}
console.log(JSON.stringify({ ...summary, googleCalls }, null, 1))
