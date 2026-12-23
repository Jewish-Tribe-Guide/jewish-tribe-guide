// The field exam (Dec 22): a listing field read from a place's own website,
// run again over the saved words of the site. First field: a shul's
// denomination (src/lib/movementRead.ts).
//
//   npx tsx scripts/exam/fields.mts build <trial> <set>   cases from a trial that saved asked.json
//   npx tsx scripts/exam/fields.mts [readings]            run them (default 2 readings a shul)
//
// A case is what the reader was given (the site's pages as words, the
// field's choices) and the answer a judge says is true:
//   a movement   the site's, whether or not the pages saved say it
//   ""           nothing should be said (not a shul; a church Google lists)
//   null         the judge doesn't know: neither credit nor blame
// from trials/<trial>/truth.json: { "<item id>": { "denomination": … } }.
// Run: each case is read `readings` times, each the reader's own three
// readings joined (readMovementAgreed, since Dec 23). Right, silent (a miss: the
// pages don't say, or the reader didn't find it) and wrong are counted
// apart, because a wrong movement on a listing is worse than none.
//
// Sets: "tuned" (the guide's own shuls) and "set-aside" (shuls no trial was
// tuned on, never fixed against). The saved words lose their emails and
// phone numbers, as the other exams' do.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { withoutContactsIn } from './score'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if (target.includes('supabase')) throw new Error(`Exam: refused ${target}`)
  return realFetch(input, init)
}) as typeof fetch

type Ask = { name: string; address: string; denoms: string[]; nusachs: string[]; parts: string[] }
type Case = { id: string; ask: Ask; truth: { denomination: string | null } }
const dir = path.resolve('exam', 'denomination')
const [cmd, trial, set] = process.argv.slice(2)

if (cmd === 'build') {
  if (!trial || !set) {
    console.error('Usage: npx tsx scripts/exam/fields.mts build <trial> <set>')
    process.exit(1)
  }
  const root = path.resolve('trials', trial)
  const truth = JSON.parse(readFileSync(path.join(root, 'truth.json'), 'utf8')) as Record<string, { denomination: string | null }>
  const out: Case[] = []
  for (const id of readdirSync(path.join(root, 'items')).sort()) {
    const file = path.join(root, 'items', id, 'asked.json')
    if (!existsSync(file) || !(id in truth)) continue
    out.push({ id, ...withoutContactsIn({ ask: JSON.parse(readFileSync(file, 'utf8')) as Ask }), truth: truth[id] })
  }
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, `cases-${set}.json`), `${JSON.stringify(out, null, 1)}\n`)
  console.log(`${out.length} cases from ${trial}, in exam/denomination/cases-${set}.json`)
  process.exit(0)
}

const apiKey = process.env.OPENAI_API_KEY
if (!apiKey) {
  console.error('Needs OPENAI_API_KEY.')
  process.exit(1)
}
const readings = Number(cmd ?? 2) || 2
const { readMovementAgreed } = await import('../../src/lib/movementRead')
const sets = existsSync(dir) ? readdirSync(dir).filter((f) => /^cases-.*\.json$/.test(f)).sort().reverse() : []
for (const file of sets) {
  const cases = JSON.parse(readFileSync(path.join(dir, file), 'utf8')) as Case[]
  const label = file.replace(/^cases-|\.json$/g, '')
  const t = { right: 0, silent: 0, wrong: 0, rightlySilent: 0, unknown: 0 }
  const unsteady: string[] = []
  await Promise.all(
    cases.map(async (c) => {
      const got: string[] = []
      for (let i = 0; i < readings; i++) got.push((await readMovementAgreed(c.ask, { apiKey }).catch(() => ({ denomination: '(failed)' }))).denomination)
      if (process.env.EACH) console.log(`  ${c.ask.name} [${c.truth.denomination ?? '?'}]: ${got.map((g) => g || 'silent').join(' / ')}`)
      if (new Set(got).size > 1) unsteady.push(`${c.ask.name}: ${got.map((g) => g || 'silent').join(' / ')}`)
      for (const g of got) {
        if (c.truth.denomination === null) t.unknown++
        else if (c.truth.denomination === '') {
          if (!g) t.rightlySilent++
          else {
            t.wrong++
            console.log(`  WRONG  ${c.ask.name}: said ${g}; nothing should be said`)
          }
        }
        else if (!g) t.silent++
        else if (g.toLowerCase() === c.truth.denomination.toLowerCase()) t.right++
        else {
          t.wrong++
          console.log(`  WRONG  ${c.ask.name}: said ${g}; it is ${c.truth.denomination}`)
        }
      }
    }),
  )
  for (const u of unsteady) console.log(`  differs between readings  ${u}`)
  const known = t.right + t.silent + t.wrong + t.rightlySilent
  console.log(`\ndenomination (${label}), ${cases.length} shuls × ${readings} readings: ${t.right} right, ${t.silent} silent where the shul has one, ${t.wrong} wrong, ${t.rightlySilent} rightly silent${t.unknown ? `, ${t.unknown} the judge doesn’t know` : ''}; of what it said, ${t.right + t.wrong ? Math.round((100 * t.right) / (t.right + t.wrong)) : 0}% right; ${known ? Math.round((100 * (t.right + t.rightlySilent)) / known) : 0}% of readings as they should be`)
}
if (!sets.length) console.log('No cases: npx tsx scripts/exam/fields.mts build <trial> <set>')
