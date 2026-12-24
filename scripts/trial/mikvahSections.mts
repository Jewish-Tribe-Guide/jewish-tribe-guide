// Which sections a mikvah offers, read from its own pages (Dec 22).
// For each mikvah: the finder's pages (as the hours watch finds them), all
// read together by readSectionsOffered, and laid out for the judging page
// beside what the listing ticks today. Philly's live mikvahs come with
// their ticks (read with the read key); the Dec 20 trial's 11 mikvahs
// have none, as a new place wouldn't.
//
//   npx tsx scripts/trial/mikvahSections.mts <trial-name>
//
// Reads only. After the one production read, any fetch to Supabase is
// refused. ONLY=<words> runs the mikvahs whose name has them.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { chromium } from '@playwright/test'
import { readLiveWithReadKey } from '../liveReadKey.mjs'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const apiKey = process.env.OPENAI_API_KEY
if (!apiKey) {
  console.error('Needs OPENAI_API_KEY.')
  process.exit(1)
}
const name = process.argv[2]
if (!name) {
  console.error('Usage: npx tsx scripts/trial/mikvahSections.mts <trial-name>')
  process.exit(1)
}

const { category } = JSON.parse(readFileSync('trials/2026-12-20-mikvah-finder/category.json', 'utf8'))
const others: { mikvah: string; website: string; timezone: string }[] = JSON.parse(readFileSync('trials/2026-12-20-mikvah-finder/mikvahs.json', 'utf8'))

// Philly's live mikvahs and what each ticks.
readLiveWithReadKey()
const live = createClient(process.env.PROD_SUPABASE_URL!, process.env.PROD_SUPABASE_READ_KEY!, { auth: { persistSession: false } })
const { data: rows, error } = await live.from('resource').select('name, details, category').eq('community_id', 'philly').eq('status', 'approved').ilike('category', '%mikv%')
if (error) throw error

const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if (target.includes('supabase')) throw new Error(`Trial: refused ${target}`)
  return realFetch(input, init)
}) as typeof fetch

const { hoursSections } = await import('../../src/lib/hoursSections')
const { pageReadsFor } = await import('../../src/lib/listingPageWatch')
const { readSectionsOffered } = await import('../../src/lib/sectionsOffered')
const { readListingPage } = await import('../../src/lib/listingPageRun')
const { MIKVAH_LINK_WORDS } = await import('../../src/lib/schedulePages')
const { pageRenderer } = await import('../../src/lib/renderPage')
const { findPages } = await import('./finder')
const { shoot } = await import('./shoot')

const reads = pageReadsFor(category)
if (!reads || reads.kind !== 'hours') throw new Error('The mikvah category reads no hours.')
const sections = hoursSections(category, reads.keys).map((s) => ({ section: s.section, label: s.label }))
console.log(`Sections: ${sections.map((s) => s.label).join(', ')}`)

type Mikvah = { mikvah: string; website: string; timezone: string; address?: string | null; ours?: Record<string, boolean> }
const mikvahs: Mikvah[] = [
  ...(rows ?? [])
    .filter((r) => typeof (r.details as Record<string, unknown>)?.website === 'string')
    .map((r) => {
      const d = r.details as Record<string, unknown>
      return { mikvah: r.name as string, website: d.website as string, timezone: 'America/New_York', address: typeof d.address === 'string' ? d.address : null, ours: Object.fromEntries(sections.map((s) => [s.section, d[s.section] === true])) }
    }),
  // The Dec 20 list put B'nai Sephardim in Seattle; its site is in Fort
  // Lauderdale, and the reader rightly wouldn't vouch for a Seattle mikvah.
  ...others.map((o) => (o.website.includes('mybnai.com') ? { ...o, mikvah: "B'nai Sephardim Men's Mikveh (Fort Lauderdale)", timezone: 'America/New_York' } : o)),
].filter((m) => !process.env.ONLY || m.mikvah.toLowerCase().includes(process.env.ONLY.toLowerCase()))

const root = path.resolve('trials', name)
const itemsDir = path.join(root, 'items')
mkdirSync(itemsDir, { recursive: true })
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const READ = 6

const renderer = pageRenderer()
const browser = await chromium.launch({ headless: true })
const summary = { mikvahs: 0, unread: 0, agree: 0, differ: 0, pagesSilent: 0, newFound: 0, elsewhere: 0 }
let n = 0
try {
  for (const m of mikvahs) {
    summary.mikvahs++
    console.log(`\n${m.mikvah}  (${m.website})`)
    const found = await findPages(m.mikvah, m.website, renderer.render, MIKVAH_LINK_WORDS)
    const urls = [...new Set([m.website, ...found.candidates.slice(0, READ).map((c) => c.url)])]
    const pages: { url: string; text: string }[] = []
    for (const url of urls) {
      try {
        const source = await readListingPage(url, { timezone: m.timezone, render: renderer.render ?? null })
        if (source?.text?.trim()) pages.push({ url, text: source.text })
      } catch {
        // A page that fails is left out; the rest still speak.
      }
    }
    const lines: string[] = []
    if (!pages.length) {
      summary.unread++
      lines.push('Sections: the site couldn’t be read')
    } else {
      const { sections: answers, elsewhere } = await readSectionsOffered(m.mikvah, sections, pages, { apiKey, address: m.address })
      if (m.address) lines.push(`At: ${m.address}`)
      for (const a of answers) {
        const read = a.offered === true ? 'offered' : a.offered === false ? 'not offered' : 'the pages don’t say'
        const ours = m.ours ? (m.ours[a.section] ? 'ticked' : 'not ticked') : 'new place'
        lines.push(`${a.label}: ${read}${a.quote ? ` · "${a.quote}"` : ''}${a.url && a.url !== m.website ? ` · ${a.url}` : ''} · ours: ${ours}`)
        if (a.offered === null) summary.pagesSilent++
        else if (!m.ours) summary.newFound++
        else if (a.offered === m.ours[a.section]) summary.agree++
        else summary.differ++
      }
      // A section at another address is a place of its own to list.
      for (const e of elsewhere) {
        lines.push(`Elsewhere: ${e.place}${e.address ? `, ${e.address}` : ''} has ${e.label} · "${e.quote}" · ${e.url}`)
        summary.elsewhere++
      }
    }
    for (const l of lines) console.log(`  ${l}`)
    console.log(`  (${pages.length} pages read)`)
    const id = `${String(++n).padStart(2, '0')}-${slug(m.mikvah)}`
    const dir = path.join(itemsDir, id)
    mkdirSync(dir, { recursive: true })
    writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ id, url: m.website, shul: m.mikvah, capturedAt: new Date().toISOString(), pages: pages.map((p) => p.url) }, null, 1))
    writeFileSync(path.join(dir, 'read-ours.json'), JSON.stringify({ read: lines, readFailed: !pages.length }, null, 1))
    await shoot(browser, m.website, dir)
  }
} finally {
  await renderer.close()
  await browser.close()
}
writeFileSync(path.join(root, 'summary.json'), JSON.stringify(summary, null, 1))
console.log('\n', summary)
