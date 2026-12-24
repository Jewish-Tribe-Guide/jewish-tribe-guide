// The short description exam (Dec 22): a food place's Short Description
// and Meat/Dairy, drafted again from the saved words of its site
// (src/lib/shortDescription.ts).
//
//   npx tsx scripts/exam/short.mts build <trial> <set>   cases from a trial that saved asked.json
//   npx tsx scripts/exam/short.mts [readings]            run them (default 2 readings a place)
//
// A draft is worded afresh each reading, so a judge can't mark the words.
// The judge says what the place is instead, in trials/<trial>/truth.json:
//   { "<item id>": { "any": ["pizza", "pizzeria"], "never": ["meat"], "foodType": "Dairy" } }
// A draft is right when it has one of `any` and none of `never`, and fits
// in 27 characters; no draft is a miss; anything else is wrong. `foodType`
// is what the place is ("" when the judge doesn't know): the site's answer
// is right, silent or wrong against it.
//
// A case holds Google's summary and kinds of place, which can't be
// published: exam/short-description/ is git-ignored, as exam/kosher-match is.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { ShortAsk } from '../../src/lib/shortDescription'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if (target.includes('supabase')) throw new Error(`Exam: refused ${target}`)
  return realFetch(input, init)
}) as typeof fetch

type Truth = { any: string[]; never?: string[]; foodType?: string }
type Case = { id: string; ask: ShortAsk; truth: Truth }
const dir = path.resolve('exam', 'short-description')
const [cmd, trial, set] = process.argv.slice(2)

if (cmd === 'build') {
  if (!trial || !set) {
    console.error('Usage: npx tsx scripts/exam/short.mts build <trial> <set>')
    process.exit(1)
  }
  const root = path.resolve('trials', trial)
  const truth = JSON.parse(readFileSync(path.join(root, 'truth.json'), 'utf8')) as Record<string, Truth>
  const out: Case[] = []
  for (const id of readdirSync(path.join(root, 'items')).sort()) {
    const file = path.join(root, 'items', id, 'asked.json')
    if (existsSync(file) && id in truth) out.push({ id, ask: JSON.parse(readFileSync(file, 'utf8')) as ShortAsk, truth: truth[id] })
  }
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, `cases-${set}.json`), `${JSON.stringify(out, null, 1)}\n`)
  console.log(`${out.length} cases from ${trial}, in exam/short-description/cases-${set}.json (git-ignored)`)
  process.exit(0)
}

const apiKey = process.env.OPENAI_API_KEY
if (!apiKey) {
  console.error('Needs OPENAI_API_KEY.')
  process.exit(1)
}
const readings = Number(cmd ?? 2) || 2
const { readShort } = await import('../../src/lib/shortDescription')
const sets = existsSync(dir) ? readdirSync(dir).filter((f) => /^cases-.*\.json$/.test(f)).sort().reverse() : []
for (const file of sets) {
  const cases = JSON.parse(readFileSync(path.join(dir, file), 'utf8')) as Case[]
  const s = { right: 0, none: 0, wrong: 0 }
  const f = { right: 0, silent: 0, wrong: 0, unknown: 0 }
  await Promise.all(
    cases.map(async (c) => {
      for (let i = 0; i < readings; i++) {
        const got = await readShort(c.ask, { apiKey }).catch(() => null)
        const d = (got?.short ?? '').toLowerCase()
        if (!d) s.none++
        else if (d.length <= 27 && c.truth.any.some((w) => d.includes(w.toLowerCase())) && !(c.truth.never ?? []).some((w) => d.includes(w.toLowerCase()))) s.right++
        else {
          s.wrong++
          console.log(`  WRONG  ${c.ask.name}: “${got?.short}”${d.length > 27 ? ` (${d.length} characters)` : ''}`)
        }
        const t = c.truth.foodType ?? ''
        if (!t) f.unknown++
        else if (!got?.foodType) f.silent++
        else if (t.toLowerCase().split(',').map((x) => x.trim()).includes(got.foodType.toLowerCase())) f.right++
        else {
          f.wrong++
          console.log(`  WRONG  ${c.ask.name}: ${got.foodType} from the site (“${got.foodTypeQuote}”); it is ${t}`)
        }
      }
    }),
  )
  console.log(`\nshort description (${file.replace(/^cases-|\.json$/g, '')}), ${cases.length} places × ${readings} readings: ${s.right} right, ${s.none} no draft, ${s.wrong} wrong`)
  console.log(`  Meat/Dairy from the site: ${f.right} right, ${f.silent} silent, ${f.wrong} wrong${f.unknown ? `, ${f.unknown} the judge doesn’t know` : ''}`)
}
if (!sets.length) console.log('No cases: npx tsx scripts/exam/short.mts build <trial> <set>')
