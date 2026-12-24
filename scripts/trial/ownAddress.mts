// A place's address from its own website, tried (Dec 23): for every line
// of the saved matching cases whose list links the place's site, the
// site's home page and the pages it links for where it is are fetched,
// and the one address they give in the list's area is read by code
// (src/lib/ownSiteAddress.ts). Then:
// - a line Google's place was already taken for: does the site's address
//   agree with Google's? That is the check on the reading itself.
// - a line that waits: the choice is made again with the site's address,
//   from Google's saved answers.
//
//   npx tsx scripts/trial/ownAddress.mts
//
// Reads the places' own public sites and nothing else: no Google, no AI,
// no database. The cases are exam/kosher-match's (kept on this machine).

import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { htmlToText } from '../../src/lib/menuReader'
import { load } from '../../src/lib/pageFinder'
import { pageRenderer } from '../../src/lib/renderPage'

// A site that turns a plain request away is drawn in a browser, as the
// watch does; one that takes longer than this is given up on.
const renderer = pageRenderer()
const open = (url: string) => Promise.race([load(url, renderer.render).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 45_000))])
import { choosePlace, sameSpot, streetNumber, type GooglePlace } from '../../src/lib/placeMatch'
import { ownAddress, WHERE_LINK } from '../../src/lib/ownSiteAddress'

type Case = { list: string; text: string; line?: { name: string; address: string; storeType?: string; website?: string }; area?: { towns: string | null; flags: string; state: string | null }; found?: GooglePlace[]; websites?: [string, string][]; areaKnown?: boolean; areaLabel?: string; got: { placeId?: string; name?: string; address?: string; how: string } }

const dir = 'exam/kosher-match'
const cases = readdirSync(dir).filter((f) => /^cases-(tuned|set-aside)\.json$/.test(f)).flatMap((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')) as Case[])
const out: string[] = []
const say = (l: string) => { console.log(l); out.push(l) }
let agreed = 0, disagreed = 0, none = 0, several = 0, settled = 0, stillWaits = 0
for (const c of cases) {
  if (!c.line?.website || !c.area) continue
  const towns = c.area.towns ? new RegExp(c.area.towns, c.area.flags) : null
  const state = c.area.state
  const inArea = (a: string) => (towns ? towns.test(a) : state ? new RegExp(`, ${state}\\b`).test(a) : true)
  const home = await open(c.line.website)
  const pages = home ? [home] : []
  if (home) {
    const more = [...home.html.matchAll(/<a\b[^>]*\bhref\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi)]
      .map((m) => ({ href: m[2], text: htmlToText(m[3]) }))
      .filter((l) => WHERE_LINK.test(`${l.text} ${l.href}`) && !/^(#|mailto:|tel:|javascript:)/i.test(l.href))
      .map((l) => { try { return new URL(l.href, home.url).toString() } catch { return null } })
      .filter((u): u is string => !!u && new URL(u).hostname.replace(/^www\./, '') === new URL(home.url).hostname.replace(/^www\./, ''))
    for (const u of [...new Set(more)].slice(0, 3)) {
      const p = await open(u)
      if (p) pages.push(p)
    }
  }
  const got = ownAddress(pages.map((p) => ({ html: p.html, text: htmlToText(p.html) })), inArea)
  const head = `${c.list} | ${c.line.name} | list address ${JSON.stringify(c.line.address)} | ${c.line.website}`
  if (!home) { none++; say(`${head}\n    site didn’t open`); continue }
  if (!got) { none++; say(`${head}\n    no address in the list’s area on ${pages.length} page(s)`); continue }
  if ('several' in got) { several++; say(`${head}\n    several: ${got.several.join(' ; ')}`); continue }
  if (c.got.placeId && c.got.address) {
    const same = sameSpot(got.address, c.got.address)
    if (same) agreed++
    else disagreed++
    say(`${head}\n    site: ${got.address}\n    Google's, taken before: ${c.got.address} → ${same ? 'AGREES' : 'DIFFERS'}`)
    continue
  }
  if (streetNumber(c.line.address)) { say(`${head}\n    site: ${got.address} (the list has an address; waits for: ${c.got.how})`); continue }
  const r = choosePlace({ ...c.line, address: got.address }, c.found ?? [], { inArea, areaKnown: !!c.areaKnown, areaLabel: c.areaLabel ?? 'the area', websites: new Map(c.websites ?? []), numberFrom: ' its own website gave' })
  if (r.place) settled++
  else stillWaits++
  say(`${head}\n    site: ${got.address}\n    was: ${c.got.how}\n    now: ${r.place ? `${r.place.name}, ${r.place.address} (${r.how})` : r.how}`)
}
say(`\nTaken before: the site's address agrees with Google's for ${agreed}, differs for ${disagreed}. Waiting: ${settled} settled, ${stillWaits} still wait. No address read: ${none}. Several addresses: ${several}.`)
mkdirSync('trials/2026-12-23-own-address', { recursive: true })
writeFileSync('trials/2026-12-23-own-address/result.txt', out.join('\n'))
await Promise.race([renderer.close(), new Promise((r) => setTimeout(r, 5000))])
process.exit(0)
