// The kosher list trial (Dec 21): can one general reader read any kosher
// agency's own list of the places it certifies, and read it right? The
// user, Dec 21: "I'm curious to see if we can get into all of these
// websites and how accurately we read them."
//
//   npx tsx scripts/trial/kosherLists.mts <trial-name>
//
// Reads trials/<name>/lists.json: [{ agency, url }]. For each list: get the
// page as the watches do (a plain request, a browser when that's refused or
// comes back near empty, a PDF's words when it's a PDF), give its words to
// the reader in pieces, and lay out every place it read for the judging
// page (judge.mts <name>), with a screenshot of the page.
//
// Two checks need no judge, written to trials/<name>/summary.json:
// - every place read is looked for in the page's own words, so a place
//   the reader made up shows as "not on the page";
// - where the guide already has a tested reader for the list (Keystone-K,
//   Mekor, KCL), its names are compared with the general reader's, both
//   ways.
//
// Reads only: nothing here reaches the database (the guard below refuses it).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { extractText, getDocumentProxy } from 'unpdf'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const apiKey = process.env.OPENAI_API_KEY
if (!apiKey) {
  console.error('Needs OPENAI_API_KEY.')
  process.exit(1)
}
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if (target.includes('supabase')) throw new Error(`Trial: refused ${target}`)
  return realFetch(input, init)
}) as typeof fetch

const { htmlToText } = await import('../../src/lib/menuReader')
const { embeddedFrames } = await import('../../src/lib/embeddedFrames')
const { pageRenderer, isChallenge } = await import('../../src/lib/renderPage')
const { WATCH_FETCH_HEADERS } = await import('../../src/lib/websiteWatch')
const { DEFAULT_READER_MODEL } = await import('../../src/lib/readQuestion')
const { parseKeystoneList } = await import('../../src/lib/keystoneWatch')
const { parseMekorList } = await import('../../src/lib/mekorWatch')
const { readKclList } = await import('../../src/lib/kclRun')
const { listPieces, pieceIntro, joinPieces, readWhole, ownPeopleOnly } = await import('../../src/lib/listPieces')

const name = process.argv[2]
if (!name) {
  console.error('Usage: npx tsx scripts/trial/kosherLists.mts <trial-name>')
  process.exit(1)
}
const model = process.env.TRIAL_MODEL ?? DEFAULT_READER_MODEL
const root = path.resolve('trials', name)
const itemsDir = path.join(root, 'items')
mkdirSync(itemsDir, { recursive: true })
const lists: { agency: string; url: string }[] = JSON.parse(readFileSync(path.join(root, 'lists.json'), 'utf8'))
const only = process.argv[3]

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
/** Letters and digits only, for finding a name in the page's words. */
const bare = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '')

type Got = { how: 'plain' | 'browser' | 'pdf'; text: string; html: string | null; finalUrl: string } | { how: 'failed'; why: string }

const renderer = pageRenderer()

/** A list's page, and the words of the frames it embeds under them: an
 *  agency's list isn't always in its page's own words (embeddedFrames.ts;
 *  Atlanta's is a table shown in a frame, read as nothing, Dec 23). */
async function get(url: string, browserOnly = false): Promise<Got> {
  const got = await getPage(url, browserOnly)
  if (got.how === 'failed' || !got.html || !renderer.render) return got
  let text = got.text
  for (const frame of embeddedFrames(got.html, got.finalUrl).slice(0, 2)) {
    const drawn = await Promise.race([renderer.render(frame).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 60_000))])
    if (drawn) text += `\n${htmlToText(drawn.body)}`
  }
  return { ...got, text }
}

async function getPage(url: string, browserOnly = false): Promise<Got> {
  let plainWhy = browserOnly ? 'a plain fetch read no places' : ''
  if (!browserOnly) try {
    const res = await fetch(url, { headers: WATCH_FETCH_HEADERS, redirect: 'follow', signal: AbortSignal.timeout(30_000) })
    const type = res.headers.get('content-type') ?? ''
    if (res.ok && (type.includes('pdf') || url.toLowerCase().endsWith('.pdf'))) {
      const { text } = await extractText(await getDocumentProxy(new Uint8Array(await res.arrayBuffer())), { mergePages: true })
      return { how: 'pdf', text: Array.isArray(text) ? text.join('\n') : text, html: null, finalUrl: res.url }
    }
    const html = await res.text()
    const title = /<title[^>]*>([^<]*)/i.exec(html)?.[1] ?? ''
    const text = htmlToText(html)
    if (res.ok && !isChallenge(title, html) && text.length > 1500) return { how: 'plain', text, html, finalUrl: res.url }
    plainWhy = res.ok ? `only ${text.length} characters` : `answered ${res.status}`
  } catch (err) {
    plainWhy = err instanceof Error ? err.message : String(err)
  }
  if (!renderer.render) return { how: 'failed', why: plainWhy }
  let trouble = ''
  const drawn = await renderer.render(url, (t) => (trouble = t.why))
  if (!drawn) return { how: 'failed', why: `${plainWhy}; in a browser: ${trouble || 'nothing'}` }
  return { how: 'browser', text: htmlToText(drawn.body), html: drawn.body, finalUrl: drawn.url }
}

type Place = {
  name: string; address?: string; city?: string; state?: string; kind?: string; notes?: string; agency?: string
  store_type?: string; food_type?: string; all_kosher?: boolean | null; not_kosher?: string; still_certified?: boolean | null; own_people_only?: boolean | null
}

// A listing's own choices, as Philly's food page has them (Dec 21). The
// watch would take them from the page's fields; the trial writes them out.
const STORE_TYPES = ['Restaurant', 'Bakery', 'Ice Cream & Treats', 'Catering', 'Scheduled Deliveries', 'Food Truck']
const FOOD_TYPES = ['Meat', 'Dairy', 'Parve']
type Reading = { places: Place[]; stated_count?: number | null; updated?: string | null; notes?: string | null; heading_at_end?: string | null }

const PROMPT = `You are reading part of a kosher certification agency's own web page or PDF: its list of the places it certifies (restaurants, bakeries, caterers, stores, takeout, food trucks, factories, and so on).

List every place in this part, exactly as the page gives it. For each:
- name: the place's name as the page spells it
- address: the street address as given, or "" if none
- city: the city or town as given, or ""
- state: the state, province or country as given, or ""
- kind: what the page calls it (Restaurant, Bakery, Caterer, Manufacturing facility…), or ""
- notes: anything the page says about its kosher status (Meat, Dairy, Pareve, Pas Yisroel, Cholov Yisroel, "bar drinks not supervised", closed for renovation…), in few words, or ""
- agency: the agency the page says supervises it, only if this page names an agency per place, else ""
- store_type: one of ${STORE_TYPES.map((t) => `"${t}"`).join(', ')}, only if the page's words for the place plainly say it; a grocery, a supermarket, a factory or a product is none of these, so ""
- food_type: one of ${FOOD_TYPES.map((t) => `"${t}"`).join(', ')}, only if the page says the place is meat (fleishig), dairy (milchig, chalav, cholov) or pareve; else ""
- all_kosher: false if the page says something there isn't under the supervision (the bar, drinks, some dishes, one location); true only if it says everything is; else null
- not_kosher: what the page says isn't under the supervision, in few words, or ""
- still_certified: false if the page says the place is no longer certified, closed, or its certification was withdrawn; else null
- own_people_only: true if the page's words (its name, kind or notes) show it is a kitchen or food service only for its own people, where a visitor can't buy food: a shul's, school's, camp's, nursing home's or hospital's kitchen, a dining hall for an institution's own students or residents, a meal program, a factory, a wholesaler, a supplier to other businesses; false if it's a place anyone can buy food from (a restaurant, bakery, store, supermarket, grocery, butcher, fish store, caterer, a café or dining hall on a campus, at a Hillel or in a shul that sells meals to visitors); a word in its name ("Factory", "Kitchen") or a list's label ("Cafe", "Restaurant") is not enough to say true: only words saying it doesn't sell to the public (manufacturing facility, wholesale, food program, members or residents only) do. A kitchen in a shul, school, camp or other institution ("Kosher Kitchen @ Congregation …") is true unless the page says it sells meals to visitors; a dining hall or café is not a kitchen; null if the words don't tell

Two branches of one chain are two places. A heading, a menu item, a product, a person or a rabbi is not a place. Never add a place the text doesn't name, and never fill a field from what you know: only from these words.

A heading applies to every place under it until the next heading of its kind: places under "No longer certified" are still_certified false, places under "Dairy" are Dairy, places under a town's name are in that town. A part after the first may begin by telling you the heading the part before ended under, and showing that part's last lines again: use the heading, and follow what it says about those lines.

Also give stated_count if the page says how many places it lists ("Showing 76 of 76"), and updated if it gives a date the list was updated or printed; else null. And heading_at_end: the heading or headings the last place of this part sits under, as the page writes them ("Restaurants — Dairy", "No longer certified"), or "" if it sits under none.

Answer as JSON: {"places":[...],"stated_count":null,"updated":null,"heading_at_end":""}`

const { listFoodTypes } = await import('../../src/lib/kosherListFood')

async function readPiece(agency: string, url: string, text: string, n: number, of: number, intro = ''): Promise<Reading> {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: PROMPT },
        { role: 'user', content: `${agency}'s list, ${url}. Part ${n} of ${of}:\n\n${intro ? `${intro}\n` : ''}${text}` },
      ],
    }),
    signal: AbortSignal.timeout(240_000),
  })
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string }; choices?: { message?: { content?: string } }[] }
  if (!res.ok) throw new Error(`${res.status} ${body.error?.message ?? ''}`)
  const raw = JSON.parse(body.choices?.[0]?.message?.content ?? '{}') as Reading
  const read = Array.isArray(raw.places) ? raw.places.filter((p) => p && typeof p.name === 'string' && p.name.trim()) : []
  // Meat, Dairy or Parve only as the page's own words for the place say
  // it (kosherListFood.ts): the AI's answer alone is never kept.
  const names = read.map((p) => p.name)
  const places = read.map((p) => ({ ...p, food_type: listFoodTypes({ ...p, food_types: p.food_type ? [p.food_type] : [] }, text, names).value.join(', ') }))
  return { places, stated_count: raw.stated_count ?? null, updated: raw.updated ?? null, heading_at_end: typeof raw.heading_at_end === 'string' ? raw.heading_at_end : null }
}

// The fields a listing would get, then what's left of the page's words.
const line = (p: Place) =>
  [
    p.name,
    [p.address, p.city, p.state].filter(Boolean).join(', '),
    p.store_type || (p.kind && `(${p.kind})`),
    p.food_type,
    p.all_kosher === false && `not everything kosher${p.not_kosher ? `: ${p.not_kosher}` : ''}`,
    p.notes,
    p.agency && `Agency: ${p.agency}`,
  ].filter((x) => x && String(x).trim()).join(' · ')

/** The guide's tested reader for this list, where it has one: its names. */
async function testedNames(url: string, got: Got): Promise<{ by: string; names: string[] } | null> {
  if (got.how === 'failed') return null
  if (url.includes('keystone-k.org') && got.html) return { by: 'the Keystone-K watch', names: parseKeystoneList(got.html).map((e) => e.name) }
  if (url.includes('mekorhabracha.org') && got.html) return { by: 'the Mekor watch', names: parseMekorList(got.html).entries.map((e) => e.name) }
  if (url.includes('kclkashrus.org')) {
    const r = await readKclList('https://www.kclkashrus.org/')
    return 'error' in r ? null : { by: 'the KCL watch', names: r.entries.map((e) => e.name) }
  }
  return null
}

const browser = await chromium.launch({ headless: true })
const summary: Record<string, unknown>[] = existsSync(path.join(root, 'summary.json')) ? JSON.parse(readFileSync(path.join(root, 'summary.json'), 'utf8')) : []
try {
  for (const l of lists) {
    if (only && slug(l.agency) !== only) continue
    const id = slug(l.agency)
    const dir = path.join(itemsDir, id)
    mkdirSync(dir, { recursive: true })
    console.log(`\n${l.agency}  (${l.url})`)
    // The page as the list is first fetched (PDF first, as KCL's home links it).
    let target = l.url
    if (l.url.includes('kclkashrus.org')) {
      const home = await get(l.url)
      const { kclListLink } = await import('../../src/lib/kclWatch')
      const pdf = home.how !== 'failed' && home.html ? kclListLink(home.html, l.url) : null
      if (pdf) target = pdf
    }
    let got = await get(target)
    const row: Record<string, unknown> = { agency: l.agency, url: target, how: got.how }
    if (got.how === 'failed') {
      console.log(`  couldn’t get it: ${got.why}`)
      row.why = got.why
      writeFileSync(path.join(dir, 'read-ours.json'), JSON.stringify({ fetchFailed: true, why: got.why, read: [] }, null, 1))
    } else {
      console.log(`  got it (${got.how}), ${got.text.length} characters`)
      writeFileSync(path.join(dir, 'read-text.txt'), got.text)
      const readAll = async (text: string) => {
        const parts = listPieces(text)
        const byPart: Place[][] = []
        let stated: number | null = null
        let updated: string | null = null
        let failed = 0
        // The heading the part before ended under, for the next (listPieces.ts).
        let heading: string | null = null
        for (const [i, part] of parts.entries()) {
          try {
            const r = await readPiece(l.agency, target, part.text, i + 1, parts.length, pieceIntro(part, heading))
            byPart.push(r.places)
            heading = r.heading_at_end ?? null
            stated ??= r.stated_count ?? null
            updated ??= r.updated ?? null
            console.log(`  part ${i + 1}/${parts.length}: ${r.places.length} places`)
          } catch (err) {
            failed++
            // The part after a failed one starts with no heading known.
            heading = null
            byPart.push([])
            console.log(`  part ${i + 1}/${parts.length} failed: ${err instanceof Error ? err.message : err}`)
          }
        }
        return { parts, places: joinPieces(byPart), stated, updated, failed }
      }
      let r = await readAll(got.text)
      // A list drawn by the page's own script (OU's) leaves a plain fetch
      // only the menus: no places, so ask a browser for it.
      if (!r.places.length && got.how === 'plain') {
        const drawn = await get(target, true)
        if (drawn.how === 'browser') {
          console.log(`  no places in the plain page; in a browser, ${drawn.text.length} characters`)
          got = drawn
          row.how = 'browser'
          writeFileSync(path.join(dir, 'read-text.txt'), got.text)
          r = await readAll(got.text)
        }
      }
      const { parts, places, stated, updated, failed } = r
      // A place the list says is no longer certified isn't one it certifies
      // (the user, Dec 21, on OU's "no longer OU certified").
      // The user, Dec 21: a kitchen that serves only its own people isn't
      // listed ("Yes, leave them out").
      const dropped = places.filter((p) => p.still_certified === false || ownPeopleOnly(p))
      // One place is one name at one address, and a place cut across two
      // parts is read once (joinPieces).
      const unique = places.filter((p) => !dropped.includes(p))
      const words = bare(got.text)
      const notOnPage = unique.filter((p) => !words.includes(bare(p.name)))
      row.places = unique.length
      row.statedCount = stated
      row.updated = updated
      row.partsFailed = failed
      row.parts = parts.length
      // A reading that isn't the whole list can't say a place has left it.
      const whole = readWhole({ piecesFailed: failed, places: unique.length + dropped.length, statedCount: stated })
      row.whole = whole.whole
      if (whole.why) row.notWholeWhy = whole.why
      row.namesNotOnPage = notOnPage.map((p) => p.name)
      row.leftOut = dropped.map(line)
      const tested = await testedNames(target, got)
      if (tested) {
        const ours = new Set(unique.map((p) => bare(p.name)))
        const theirs = new Set(tested.names.map(bare))
        row.tested = {
          by: tested.by,
          count: tested.names.length,
          missedByGeneral: tested.names.filter((n) => !ours.has(bare(n))),
          onlyGeneral: unique.map((p) => p.name).filter((n) => !theirs.has(bare(n))),
        }
      }
      console.log(`  ${unique.length} places${stated ? ` (page says ${stated})` : ''}; ${notOnPage.length} names not found in the page's words${whole.why ? `; not the whole list: ${whole.why}` : ''}`)
      writeFileSync(path.join(dir, 'read-ours.json'), JSON.stringify({ read: [...unique.map(line), ...dropped.map((p) => `Left out, ${p.still_certified === false ? 'no longer certified' : 'serves only its own people'}: ${line(p)}`)], places: unique, readFailed: failed === parts.length }, null, 1))
    }
    writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ shul: l.agency, url: target }, null, 1))
    // A picture of the page, for the judge. PDFs are opened live.
    if (got.how === 'plain' || got.how === 'browser') {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
      try {
        await page.goto(got.finalUrl, { waitUntil: 'load', timeout: 45_000 })
        await page.waitForTimeout(2000)
        await page.screenshot({ path: path.join(dir, 'shot.jpg'), fullPage: true, type: 'jpeg', quality: 55 }).catch(() => page.screenshot({ path: path.join(dir, 'shot.jpg'), type: 'jpeg', quality: 55 }))
      } catch (err) {
        console.log(`  no screenshot: ${err instanceof Error ? err.message.split('\n')[0] : err}`)
      } finally {
        await page.close()
      }
    }
    const at = summary.findIndex((s) => s.agency === l.agency)
    if (at >= 0) summary[at] = row
    else summary.push(row)
    writeFileSync(path.join(root, 'summary.json'), JSON.stringify(summary, null, 1))
  }
} finally {
  await browser.close()
  await renderer.close()
}
