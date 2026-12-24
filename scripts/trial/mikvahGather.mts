// Mikvahs gathered from several places, one city (Dec 23; the user:
// "Yes, mikvah finding", and earlier: mikvah.org is "just an aggregator
// … ideally we'd use it to find websites themselves which are primary
// source", and "it's like shuls too … a lot of the gathering needs to
// happen still be done by us"). Two finders, no AI:
// - mikvah.org's directory for the state, each mikvah's own page there
//   read by code (src/lib/mikvahOrg.ts): name, address, the shul it is
//   in, the website it gives;
// - the city's shuls' own sites (a trial's shuls.json), each searched for
//   a page about a mikvah, as the watch searches a mikvah's site.
//
//   npx tsx scripts/trial/mikvahGather.mts <shuls-trial> <city> <ST> <state-name>
//
// Reads mikvah.org and the shuls' public sites. No Google, no database.
// Only a place's name, address and website are written out.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const [shulsTrial, city, state, stateName] = process.argv.slice(2)
if (!shulsTrial || !city || !state || !stateName) {
  console.error('Usage: npx tsx scripts/trial/mikvahGather.mts <shuls-trial> <city> <ST> <state-name>   (ONLY_LIST=1: mikvah.org alone)')
  process.exit(1)
}
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if (target.includes('supabase')) throw new Error(`Trial: refused ${target}`)
  return realFetch(input, init)
}) as typeof fetch

const { MIKVAH_ORG, mikvahOrgCards, parseMikvahOrgPage } = await import('../../src/lib/mikvahOrg')
const { WATCH_FETCH_HEADERS } = await import('../../src/lib/websiteWatch')
const { findPages } = await import('../../src/lib/pageFinder')
const { MIKVAH_LINK_WORDS } = await import('../../src/lib/schedulePages')
const { pageRenderer } = await import('../../src/lib/renderPage')

const get = async (url: string) => (await fetch(url, { headers: WATCH_FETCH_HEADERS, redirect: 'follow', signal: AbortSignal.timeout(30_000) })).text()
const late = <T,>(work: Promise<T>, ms: number): Promise<T | null> => Promise.race([work, new Promise<null>((r) => setTimeout(() => r(null), ms))])
const lines: string[] = []
const say = (l: string) => { console.log(l); lines.push(l) }

function writeOut() {
  const dir = path.resolve('trials', `2026-12-23-mikvah-gather-${city.toLowerCase().replace(/\s+/g, '-')}`)
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, 'result.txt'), lines.join('\n'))
}

say(`## mikvah.org, ${state}`)
const cards = mikvahOrgCards(await get(`${MIKVAH_ORG}/directory/united_states`)).filter((c) => new RegExp(`/mikvaos/\\d+/(?:${state.toLowerCase()}|${stateName.toLowerCase().replace(/\s+/g, '[-_]')})/`).test(c.url) || new RegExp(`,\\s*(?:${state}|${stateName})\\b`, 'i').test(c.address))
for (const c of cards) {
  const page = parseMikvahOrgPage(await get(c.url), c.url)
  say(`- ${c.name} | ${page?.address ?? c.address}\n    in: ${page?.shul ?? '—'} | website it gives: ${page?.website ?? 'none'} | ${page?.schedule ?? ''}`)
}

if (process.env.ONLY_LIST) { writeOut(); process.exit(0) }
say(`\n## ${city}'s shuls' own sites, searched for a mikvah page`)
const shuls = (JSON.parse(readFileSync(path.resolve('trials', shulsTrial, 'shuls.json'), 'utf8')) as { shul: string; website: string; city?: string }[]).filter((s) => !s.city || s.city === city)
const renderer = pageRenderer()
for (const s of shuls) {
  const found = await late(findPages(s.website, renderer.render, MIKVAH_LINK_WORDS).catch(() => null), 90_000)
  // A page whose link or address says mikvah: the home page alone says nothing.
  const pages = (found?.candidates ?? []).filter((c) => /mikva|mikve/i.test(`${c.text} ${c.url}`))
  say(`- ${s.shul} (${s.website}): ${!found ? 'its site didn’t open in time' : pages.length ? pages.map((p) => `${p.url} [${p.text}]`).join(' ; ') : 'no page about a mikvah'}`)
}
await Promise.race([renderer.close(), new Promise((r) => setTimeout(r, 5000))])
writeOut()
process.exit(0)
