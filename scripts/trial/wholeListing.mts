// A whole draft listing from one thing given (Dec 23; the user: "can we
// put together a whole listing … from the admin perspective can this
// website truly self serve to a point", and "I think this makes sense"
// to one script that runs the pieces). Each place in
// trials/<name>/places.json ([{ kind: 'shul' | 'food' | 'mikvah', name,
// where, website?, store_type?, food_type? }]) gets, in one run:
// - Google's place: address, phone, hours, website (wholeGoogle.mts);
// - its logo, from its own site, by code (logoFinder.ts);
// - a shul: its minyan times (fresh.mts), denomination and nusach
//   (shulNusach.mts);
// - a food place: a short description and Meat/Dairy (foodSites.mts), and
//   who certifies it as its own site says, by code (supervisionSaid.ts);
// - a mikvah: its hours and notes (mikvah.mts).
// A place that calls itself Messianic is flagged and not drafted as a
// shul (saysMessianic.ts).
// The pieces are the trial scripts that were each judged on their own;
// this runs them and lays their answers out as one draft per place
// (draft.json, draft.txt). A blank is a blank: nothing is filled in.
//
//   npx tsx scripts/trial/wholeListing.mts <trial-name>      (SKIP_RUN=1: only gather)
//
// Asks the AI and Google. The food piece reads Philly's live listings
// with the read-only key, for the style of a description. No writes.
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const [name] = process.argv.slice(2)
if (!name) {
  console.error('Usage: npx tsx scripts/trial/wholeListing.mts <trial-name>')
  process.exit(1)
}
type Place = { kind: 'shul' | 'food' | 'mikvah'; name: string; where: string; website?: string; store_type?: string; food_type?: string; timezone?: string }
type Googled = Place & { google: { name: string | null; address: string | null; phone: string | null; website: string | null; hours: unknown; businessStatus: string | null } | null }
const T = (...p: string[]) => path.resolve('trials', ...p)
const json = <X,>(file: string): X => JSON.parse(readFileSync(file, 'utf8')) as X
const run = (label: string, args: string[], env: Record<string, string> = {}) => {
  if (process.env.SKIP_RUN) return
  console.log(`… ${label}`)
  const r = spawnSync('npx', ['tsx', ...args], { env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  writeFileSync(T(name, `${label.replace(/\W+/g, '-')}.log`), `${r.stdout}\n${r.stderr}`)
  if (r.status !== 0) console.log(`  ${label} ended with ${r.status}; see its log`)
}
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const places = json<Place[]>(T(name, 'places.json'))
run('google', ['scripts/trial/wholeGoogle.mts', name])
const googled = json<Googled[]>(T(name, 'google.json'))
const siteOf = (p: Googled) => p.website ?? p.google?.website ?? null
const tz = places.find((p) => p.timezone)?.timezone ?? 'America/New_York'

// Shuls: times, then denomination and nusach.
const shuls = googled.filter((p) => p.kind === 'shul' && siteOf(p))
if (shuls.length) {
  mkdirSync(T(`${name}-shuls`), { recursive: true })
  writeFileSync(T(`${name}-shuls`, 'shuls.json'), JSON.stringify(shuls.map((p) => ({ shul: p.name, website: siteOf(p), timezone: p.timezone ?? tz, address: p.google?.address ?? p.where })), null, 1))
  run('shul times', ['scripts/trial/fresh.mts', `${name}-shuls`])
  run('shul nusach', ['scripts/trial/shulNusach.mts', `${name}-nusach`], { SHULS: `${name}-shuls` })
}
// Food: a description and Meat/Dairy.
const food = googled.filter((p) => p.kind === 'food')
if (food.length) {
  mkdirSync(T(`${name}-foodlist`, 'items', 'given'), { recursive: true })
  writeFileSync(T(`${name}-foodlist`, 'items', 'given', 'new.json'), JSON.stringify(food.map((p) => ({ name: p.name, address: p.where, store_type: p.store_type ?? '', food_type: p.food_type ?? '' })), null, 1))
  run('food sites', ['scripts/trial/foodSites.mts', `${name}-food`, `${name}-foodlist`], { LISTS: 'given', NEW_ONLY: '1' })
}
// Mikvahs: hours and notes, with the mikvah category as an earlier trial saved it.
const mikvahs = googled.filter((p) => p.kind === 'mikvah' && siteOf(p))
if (mikvahs.length) {
  mkdirSync(T(`${name}-mikvah`), { recursive: true })
  copyFileSync(T('2026-12-22-mikvah-hours-6', 'category.json'), T(`${name}-mikvah`, 'category.json'))
  writeFileSync(T(`${name}-mikvah`, 'mikvahs.json'), JSON.stringify(mikvahs.map((p) => ({ mikvah: p.name, website: siteOf(p), timezone: p.timezone ?? tz })), null, 1))
  run('mikvah hours', ['scripts/trial/mikvah.mts', `${name}-mikvah`])
}

// By code, here: the logo, and who certifies a food place.
const { findLogo } = await import('../../src/lib/logoFinder')
const { supervisionSaid } = await import('../../src/lib/supervisionSaid')
const { saysMessianic } = await import('../../src/lib/saysMessianic')
const { htmlToText } = await import('../../src/lib/menuReader')
const { WATCH_FETCH_HEADERS } = await import('../../src/lib/websiteWatch')
const { pageRenderer } = await import('../../src/lib/renderPage')
const renderer = pageRenderer()
const page = async (url: string): Promise<{ url: string; body: string } | null> => {
  try {
    const res = await fetch(url, { headers: WATCH_FETCH_HEADERS, redirect: 'follow', signal: AbortSignal.timeout(20_000) })
    const body = await res.text()
    if (res.ok && htmlToText(body).length > 400) return { url: res.url, body }
  } catch { /* drawn below */ }
  return (await Promise.race([renderer.render?.(url).catch(() => null) ?? null, new Promise<null>((r) => setTimeout(() => r(null), 60_000))])) ?? null
}

const readLines = (dir: string, match: (folder: string) => boolean): string[] =>
  !existsSync(dir) ? [] : readdirSync(dir).filter(match).flatMap((f) => { try { return json<{ read?: string[] }>(path.join(dir, f, 'read-ours.json')).read ?? [] } catch { return [] } })
const fresh = existsSync(T(`${name}-shuls`, 'fresh.json')) ? json<{ shul: string; home: string | null; kept: { line: string }[] }[]>(T(`${name}-shuls`, 'fresh.json')) : []

const drafts: Record<string, unknown>[] = []
const out: string[] = []
for (const p of googled) {
  const site = siteOf(p)
  const home = site ? await page(site) : null
  const logo = home ? findLogo(home.body, home.url, p.name) : null
  const d: Record<string, unknown> = {
    kind: p.kind, name: p.name,
    place: p.google ? { address: p.google.address, phone: !!p.google.phone, hours: !!p.google.hours, status: p.google.businessStatus } : null,
    website: site, siteOpened: !!home, logo: logo?.url ?? null,
  }
  // A place that calls itself Messianic is not filed as a shul: said at
  // the top, in its own words, and nothing of a shul's drafted for it
  // (the user, Dec 23: "Yes, flag it").
  const messianic = p.kind === 'shul' ? saysMessianic(p.name, home ? htmlToText(home.body) : '') : null
  if (messianic) {
    drafts.push({ kind: 'not a shul', name: p.name, flag: `It calls itself Messianic: “${messianic}”. Not filed as a shul; for a person.`, place: d.place, website: site })
    out.push(`\n## ${p.name} (NOT A SHUL)`, `  flag: It calls itself Messianic: “${messianic}”. Not filed as a shul; for a person.`)
    continue
  }
  if (p.kind === 'shul') {
    d.times = fresh.find((f) => f.shul === p.name)?.kept.map((k) => k.line) ?? []
    d.movement = readLines(T(`${name}-nusach`, 'items'), (f) => f.endsWith(slug(p.name)))
  }
  if (p.kind === 'food') {
    d.food = readLines(T(`${name}-food`, 'items'), (f) => f === `new-${slug(p.google?.name ?? p.name).slice(0, 60)}` || f === `new-${slug(p.name).slice(0, 60)}`)
    d.certifiedBy = home ? supervisionSaid(htmlToText(home.body)) : null
  }
  if (p.kind === 'mikvah') d.mikvah = [...new Set(readLines(T(`${name}-mikvah`, 'items'), (f) => f.replace(/^\d+-/, '') === slug(p.name)))]
  drafts.push(d)
  const show = (k: string, v: unknown) => out.push(`  ${k}: ${Array.isArray(v) ? (v.length ? `\n    ${v.slice(0, 14).join('\n    ')}${v.length > 14 ? `\n    … and ${v.length - 14} more` : ''}` : '(blank)') : v === null || v === '' ? '(blank)' : typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
  out.push(`\n## ${p.name} (${p.kind})`)
  for (const [k, v] of Object.entries(d)) if (k !== 'kind' && k !== 'name') show(k, v)
}
await Promise.race([renderer.close(), new Promise((r) => setTimeout(r, 5000))])
writeFileSync(T(name, 'draft.json'), JSON.stringify(drafts, null, 1))
writeFileSync(T(name, 'draft.txt'), out.join('\n'))
console.log(out.join('\n'))
process.exit(0)
