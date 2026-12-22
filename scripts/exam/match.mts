// The matching exam (Dec 22): is a place a kosher list names the place
// Google has? Choosing among Google's answers is code, not AI
// (src/lib/placeMatch.ts), so with Google's answers saved it can be run
// again in a second, with no Google and no cost, after every change to the
// rules.
//
//   npx tsx scripts/exam/match.mts build <google-trial> [set]   cases from a judged trial
//   npx tsx scripts/exam/match.mts                        run them
//
// A case is one line of a list as kosherGoogle.mts asked it (cases.json in
// the trial: the line, Google's places, the area) with what was chosen then
// and how that was judged (the trial's marks.json, else marks-claude.json,
// said which). Run: the choice is made again from the saved answers and
// set beside the judged one.
//   right, and chosen the same     kept
//   right, and chosen differently  LOST: a rule change broke a good match
//   wrong, and chosen the same     still wrong
//   wrong, and chosen differently  changed: to be judged again
//
// The cases stay on this machine (exam/kosher-match is git-ignored): they
// are Google's place names and addresses, which its terms don't let us
// publish. The runner and the rules it tests are in the repository.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { chooseLinked, choosePlace, type GooglePlace } from '../../src/lib/placeMatch'
import { chooseMikvah } from '../../src/lib/mikvahOrg'

type Saved = {
  text: string
  /** A kosher list's line (kosherGoogle.mts)… */
  line?: { name: string; address: string; storeType?: string; website?: string }
  area?: { towns: string | null; flags: string; state: string | null }
  /** …or a mikvah from mikvah.org (mikvahOrg.mts), chosen by chooseMikvah. */
  mikvah?: { name: string; address: string; region: string }
  state?: string | null
  found?: GooglePlace[]
  mapped?: GooglePlace
  websites?: [string, string][]
  areaKnown?: boolean
  areaLabel?: string
  numberFrom?: string
  got: { placeId?: string; name?: string; address?: string; how: string }
}
type Case = Saved & { list: string; judged: 'right' | 'wrong'; why?: string; by: 'person' | 'claude' }

const dir = path.resolve('exam', 'kosher-match')
const [cmd, trial, set = 'tuned'] = process.argv.slice(2)
// A set to a file: "tuned" (the lists the rules were worked out on) and
// "set-aside" (lists from cities no trial had read, judged before the
// rules were touched and never fixed against).
const file = path.join(dir, `cases-${set}.json`)
const keyOf = (text: string) => text.split(' → Google')[0]

if (cmd === 'build') {
  if (!trial) {
    console.error('Usage: npx tsx scripts/exam/match.mts build <google-trial>')
    process.exit(1)
  }
  const root = path.resolve('trials', trial)
  const person = existsSync(path.join(root, 'marks.json'))
  type Marks = Record<string, { lines: Record<string, string>; why?: Record<string, string>; byClaude?: string[] }>
  // Marks made on this trial, or carried from the run before it by the
  // list's line (the part before Google's answer), when the choice made is
  // the same one that was judged.
  const marks: Marks = JSON.parse(readFileSync(path.join(root, person ? 'marks.json' : 'marks-claude.json'), 'utf8'))
  const out: Case[] = []
  let unjudged = 0
  for (const item of readdirSync(path.join(root, 'items')).sort()) {
    const casesFile = path.join(root, 'items', item, 'cases.json')
    if (!existsSync(casesFile)) continue
    const mine = marks[item]
    const byKey = new Map(Object.entries(mine?.lines ?? {}).map(([line, mark]) => [keyOf(line), { line, mark }]))
    for (const c of JSON.parse(readFileSync(casesFile, 'utf8')) as Saved[]) {
      const j = byKey.get(keyOf(c.text))
      if (!j || (j.mark !== 'right' && j.mark !== 'wrong')) {
        unjudged++
        continue
      }
      out.push({ ...c, list: item, judged: j.mark, ...(mine?.why?.[j.line] ? { why: mine.why[j.line] } : {}), by: person && !mine?.byClaude?.includes(j.line) ? 'person' : 'claude' })
    }
  }
  mkdirSync(dir, { recursive: true })
  writeFileSync(file, `${JSON.stringify(out, null, 1)}\n`)
  console.log(`${out.length} cases from ${trial}${unjudged ? `, ${unjudged} lines not judged left out` : ''}, in ${path.relative(process.cwd(), file)}`)
  process.exit(0)
}

const sets = existsSync(dir) ? readdirSync(dir).filter((f) => /^cases-.*\.json$/.test(f)).sort().reverse() : []
if (!sets.length) {
  console.error('No cases: npx tsx scripts/exam/match.mts build <google-trial>')
  process.exit(1)
}

/** The choice made again from the saved answers. */
export function chooseAgain(c: Saved): { placeId: string | null; how: string } {
  if (c.mikvah) {
    const st = c.state
    const r = chooseMikvah(c.mikvah, c.found ?? [], (a: string) => (st ? new RegExp(`, ${st} \\d{5}|, ${st},|, ${st}$`).test(a) : true))
    return { placeId: r.place?.placeId ?? null, how: r.how }
  }
  if (!c.line || !c.area) return { placeId: c.got.placeId ?? null, how: c.got.how }
  const towns = c.area.towns ? new RegExp(c.area.towns, c.area.flags) : null
  const state = c.area.state
  const inArea = (a: string) => (towns ? towns.test(a) : state ? new RegExp(`, ${state} \\d{5}|, ${state},|, ${state}$`).test(a) : true)
  if (c.mapped) {
    const r = chooseLinked(c.line, c.mapped, inArea)
    if (!('refused' in r)) return { placeId: r.place?.placeId ?? null, how: r.how }
  }
  if (!c.found) return { placeId: c.got.placeId ?? null, how: c.got.how }
  const r = choosePlace(c.line, c.found, { inArea, areaKnown: !!c.areaKnown, areaLabel: c.areaLabel ?? 'the area', websites: new Map(c.websites ?? []), numberFrom: c.numberFrom ?? '' })
  return { placeId: r.place?.placeId ?? null, how: r.how }
}

const what = (c: Saved) => (c.mikvah ? `${c.mikvah.name} (${c.mikvah.address})` : `${c.line?.name} (${c.line?.address || 'no address'})`)
let lostAny = false
for (const name of sets) {
  const cases = JSON.parse(readFileSync(path.join(dir, name), 'utf8')) as Case[]
  const label = name.replace(/^cases-|\.json$/g, '')
  const tally = { kept: 0, lost: 0, stillWrong: 0, changed: 0 }
  const who = { person: [0, 0], claude: [0, 0] }
  for (const c of cases) {
    const now = chooseAgain(c)
    const same = (now.placeId ?? null) === (c.got.placeId ?? null)
    const named = (id: string | null) => (id ? (c.found?.find((g) => g.placeId === id)?.name ?? c.mapped?.name ?? id) : 'left for a person')
    if (c.judged === 'right') {
      who[c.by][1]++
      if (same) {
        tally.kept++
        who[c.by][0]++
      } else {
        tally.lost++
        console.log(`  LOST  ${c.list}: ${what(c)}: was ${named(c.got.placeId ?? null)}, now ${named(now.placeId)} (${now.how})`)
      }
    } else if (same) {
      tally.stillWrong++
      console.log(`  still wrong  ${c.list}: ${what(c)}: ${named(now.placeId)}${c.why ? `. ${c.why}` : ''}`)
    } else {
      tally.changed++
      console.log(`  changed (was judged wrong; judge again)  ${c.list}: ${what(c)}: was ${named(c.got.placeId ?? null)}, now ${named(now.placeId)} (${now.how})`)
    }
  }
  const right = tally.kept + tally.lost
  const wrong = tally.stillWrong + tally.changed
  console.log(`\nkosher-match (${label}): ${tally.kept} of ${right} right choices made again; ${tally.stillWrong} of ${wrong} wrong choices still made${tally.changed ? `; ${tally.changed} changed, to judge again` : ''}`)
  if (who.claude[1]) console.log(`  of those right choices: ${who.person[0]} of ${who.person[1]} a person judged; ${who.claude[0]} of ${who.claude[1]} only Claude judged`)
  if (tally.lost) lostAny = true
}
process.exit(lostAny ? 1 : 0)
