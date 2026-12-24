// Keeps every judged trial's marks in the repository (Dec 22). The judging
// is the ground truth for the reader, and it was in trials/, which git
// ignores, on one laptop.
//
//   npx tsx scripts/exam/marks.mts
//
// For each trials/<name>/marks.json: the place and address of each page
// judged, the lines marked right and wrong, and the notes of what was
// missed, into exam/judged/<name>.json. Emails, phone numbers and group
// links are taken out, as for the cases. Where the page itself was saved
// the trial can become cases (build.mts); where it wasn't, this is still
// what a person said of what the reader gave that day.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { withoutContactsIn } from './score'

type Mark = { lines?: Record<string, string>; missed?: string; missedTimes?: string; noTimes?: boolean; saved?: boolean; unseen?: boolean }
const out = path.resolve('exam', 'judged')
mkdirSync(out, { recursive: true })
let trials = 0
let lines = 0
for (const name of readdirSync('trials').sort()) {
  const file = path.join('trials', name, 'marks.json')
  if (!existsSync(file)) continue
  const marks = JSON.parse(readFileSync(file, 'utf8')) as Record<string, Mark>
  const pages = Object.entries(marks).flatMap(([id, m]) => {
    if (!m || typeof m !== 'object' || !m.saved) return []
    const metaFile = path.join('trials', name, 'items', id, 'meta.json')
    const meta = existsSync(metaFile) ? (JSON.parse(readFileSync(metaFile, 'utf8')) as { shul?: string; url?: string; capturedAt?: string | number }) : {}
    const of = (mark: string) => Object.entries(m.lines ?? {}).filter(([, v]) => v === mark).map(([l]) => l)
    lines += Object.keys(m.lines ?? {}).length
    return [{ id, place: meta.shul ?? id, url: meta.url ?? null, capturedAt: meta.capturedAt ?? null, right: of('right'), wrong: of('wrong'), ...(m.missedTimes?.trim() ? { missedTimes: m.missedTimes.trim() } : {}), ...(m.missed?.trim() ? { missed: m.missed.trim() } : {}), ...(m.noTimes ? { noTimes: true } : {}) }]
  })
  if (!pages.length) continue
  writeFileSync(path.join(out, `${name}.json`), `${JSON.stringify(withoutContactsIn({ trial: name, pages }), null, 1)}\n`)
  trials++
}
console.log(`${trials} judged trials, ${lines} judged lines, in exam/judged`)
