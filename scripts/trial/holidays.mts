// The holiday trial (Dec 21): each Philly shul's fall holiday pages (High
// Holidays, Sukkos), found as the finder would have in early September,
// read by the same reader a pasted Yom Tov schedule goes through
// (scheduleReader.ts's readSchedule), once for each fall festival the page
// names. For the user to judge before a watch files holiday schedules.
//
//   npx tsx scripts/trial/holidays.mts [trial-name]
//
// Reads the live database with the read-only key (every write refused
// before it leaves), the shuls' public sites and Hebcal, and asks the AI
// reader. Writes trials/<name>/holidays.json and index.html (git ignores
// trials/).

import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const url = process.env.PROD_SUPABASE_URL
const key = process.env.PROD_SUPABASE_READ_KEY
const apiKey = process.env.OPENAI_API_KEY
if (!url || !key || !apiKey) {
  console.error('Needs PROD_SUPABASE_URL, PROD_SUPABASE_READ_KEY and OPENAI_API_KEY.')
  process.exit(1)
}
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
  if (target.startsWith(url) && method !== 'GET' && method !== 'HEAD') throw new Error(`Trial: refused ${method} ${target}`)
  return realFetch(input, init)
}) as typeof fetch
process.env.NEXT_PUBLIC_SUPABASE_URL = url
process.env.SUPABASE_SERVICE_ROLE_KEY = key

const { readLiveWithReadKey } = await import('../liveReadKey.mjs')
readLiveWithReadKey()
const { hoursJobPlaces, websiteOf } = await import('../../src/lib/hoursJobRun')
const { readListingPage } = await import('../../src/lib/listingPageRun')
const { pageRenderer } = await import('../../src/lib/renderPage')
const { scheduleLinks, holidaySeason, samePage } = await import('../../src/lib/schedulePages')
const { fetchFestivals } = await import('../../src/lib/festivals')
const { readSchedule } = await import('../../src/lib/scheduleReader')
const { minyanName } = await import('../../src/lib/davening')
const { load, DEEPER } = await import('./finder')
const { fewAtATime } = await import('../../src/lib/fewAtATime')

const COMMUNITY = 'philly'
const TIMEZONE = 'America/New_York'
/** The day the finder is asked as: before Rosh Hashanah 5787 (Sep 12). */
const AS_OF = '2026-09-01'
const PAGES_PER_SHUL = 4
const name = process.argv[2] ?? `${new Date().toISOString().slice(0, 10)}-holidays`
const dir = path.resolve('trials', name)
mkdirSync(dir, { recursive: true })

const festivals = (await fetchFestivals(TIMEZONE, Date.parse(`${AS_OF}T12:00:00Z`))).filter((f) => ['Rosh Hashanah', 'Yom Kippur', 'Sukkos'].includes(f.festival) && f.from < '2026-11-01')
console.log(festivals.map((f) => `${f.name} ${f.from}–${f.to}`).join(', '))
const NAMES: Record<string, RegExp> = {
  'Rosh Hashanah': /rosh ha\W?shan|high holi|\bhhd/i,
  'Yom Kippur': /yom kippur|kol nidr|high holi|\bhhd/i,
  Sukkos: /sukk|simch\w* torah|shemini|shmini/i,
}

const { render, close } = pageRenderer()
const { places } = await hoursJobPlaces(COMMUNITY, 'times')

type Read = { festival: string; days: { date: string; times: { tefillah: string; name: string; notes?: string; time: string; quote: string; unsure?: string; on: string[] }[] }[]; missing: string | null; error?: string }
type Page = { url: string; text: string; kind: 'text' | 'pdf' | 'images' | 'none'; reads: Read[] }
const rows = await fewAtATime(places, 3, async (p) => {
  const website = websiteOf(p)
  const row = { shul: p.name, website, pages: [] as Page[] }
  if (!website) return row
  const home = await load(website, render).catch(() => null)
  if (!home) return row
  const links = scheduleLinks(home.html, home.url, AS_OF)
  const all = [...links]
  for (const l of links.slice(0, DEEPER)) {
    const page = await load(l.url, render).catch(() => null)
    if (page) all.push(...scheduleLinks(page.html, page.url, AS_OF).map((d) => ({ ...d, text: `${l.text} › ${d.text}` })))
  }
  const holiday = all.filter((l, i) => holidaySeason(`${l.text} ${new URL(l.url).pathname}`, AS_OF) === 'in' && all.findIndex((o) => samePage(o.url, l.url)) === i).slice(0, PAGES_PER_SHUL)
  for (const l of holiday) {
    const s = await readListingPage(l.url, { timezone: TIMEZONE, render }).catch(() => null)
    const source = s?.pdf ? { pdf: s.pdf } : s?.images?.length ? { images: s.images } : s?.text ? { text: s.text } : null
    const page: Page = { url: l.url, text: l.text, kind: source ? (Object.keys(source)[0] as Page['kind']) : 'none', reads: [] }
    const words = `${l.text} ${l.url} ${s?.text ?? ''}`
    for (const f of festivals.filter((f) => !s?.text || NAMES[f.festival].test(words))) {
      if (!source) break
      try {
        const r = await readSchedule(source, f, p.name, { apiKey })
        const dates = [...new Set(r.times.flatMap((t) => t.on))].sort()
        page.reads.push({
          festival: f.name,
          days: dates.map((d) => ({ date: d, times: r.times.filter((t) => t.on.includes(d)).map((t) => ({ tefillah: t.tefillah, name: minyanName(t).name, notes: t.notes, time: t.time, quote: t.quote, unsure: t.unsure, on: t.on })) })),
          missing: r.missing,
        })
      } catch (e) {
        page.reads.push({ festival: f.name, days: [], missing: null, error: String(e) })
      }
    }
    row.pages.push(page)
  }
  console.log(`  ${p.name}: ${row.pages.length} holiday page(s), ${row.pages.reduce((n, pg) => n + pg.reads.length, 0)} read(s)`)
  return row
})
await close()
writeFileSync(path.join(dir, 'holidays.json'), JSON.stringify(rows, null, 1))

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Holiday trial</title><style>
body{font:15px/1.45 -apple-system,system-ui,sans-serif;max-width:860px;margin:24px auto;padding:0 16px;color:#1c1c1e}
h2{margin:32px 0 4px}h3{font-size:15px;margin:16px 0 4px}a{color:#0a66c2}.read{border:1px solid #ddd;border-radius:12px;padding:10px 14px;margin:8px 0}
table{border-collapse:collapse;width:100%}td{padding:3px 8px 3px 0;vertical-align:top}.q{color:#666;font-size:13px}.u{color:#b45309;font-size:13px}.none{color:#888}
</style></head><body><h1>Holiday trial: fall pages, read as each holiday's schedule</h1>
<p class="none">Pages found as of ${AS_OF}. Each page is read once for each fall holiday it names. Grey lines are the page's own words.</p>
${rows
  .map(
    (r) => `<h2>${esc(r.shul)}</h2>${
      r.pages.length === 0
        ? '<p class="none">No holiday page found.</p>'
        : r.pages
            .map(
              (pg) => `<h3><a href="${esc(pg.url)}" target="_blank">${esc(pg.text)}</a> <span class="none">(${pg.kind})</span></h3>${pg.reads
                .map(
                  (rd) => `<div class="read"><b>${esc(rd.festival)}</b>${rd.error ? ` <span class="u">${esc(rd.error)}</span>` : ''}${
                    rd.days.length === 0 && !rd.error
                      ? ' <span class="none">— no times read</span>'
                      : `<table>${rd.days
                          .map(
                            (d) => `<tr><td colspan="3"><b>${day(d.date)}</b></td></tr>${d.times
                              .map((t) => `<tr><td>${esc(t.name)}</td><td>${esc(t.time)}</td><td class="q">“${esc(t.quote)}”${t.unsure ? `<div class="u">Unsure: ${esc(t.unsure)}</div>` : ''}</td></tr>`)
                              .join('')}`,
                          )
                          .join('')}</table>`
                  }${rd.missing ? `<p class="u">Says it leaves out: ${esc(rd.missing)}</p>` : ''}</div>`,
                )
                .join('') || '<p class="none">Not read (the page gave nothing to read, or names no fall holiday).</p>'}`,
            )
            .join('')
    }`,
  )
  .join('')}</body></html>`
writeFileSync(path.join(dir, 'index.html'), html)
console.log(`\nWrote trials/${name}/index.html`)
