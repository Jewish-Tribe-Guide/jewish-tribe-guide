// Builds the exam's cases from judged trials (Dec 22).
//
//   npx tsx scripts/exam/build.mts <kind> <judged-trial> [<judged-trial>…]
//
// A case is one page, saved as the reader got it, with what a person judged
// of the reader's lines. It is built from trials that saved the page itself
// (items/<id>/ours.json, with the listing, category and clock in meta.json)
// and were judged (marks.json). Several trials of the same capture add
// their marks together: a line is right or wrong as it was last judged.
//
// The repository is public, so a saved page loses its emails and phone
// numbers, and a listing keeps only what the reader reads against.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { withoutContacts, withoutContactsIn } from './score'

const [kind, ...trials] = process.argv.slice(2)
if (!kind || !trials.length) {
  console.error('Usage: npx tsx scripts/exam/build.mts <kind> <judged-trial> [<judged-trial>…]')
  process.exit(1)
}
type Marks = Record<string, { lines?: Record<string, string>; missed?: string; missedTimes?: string; noTimes?: boolean; saved?: boolean }>
const out = path.resolve('exam', kind, 'cases')
mkdirSync(out, { recursive: true })

const first = path.resolve('trials', trials[0], 'items')
let built = 0
let lines = 0
for (const id of readdirSync(first).sort()) {
  const dir = path.join(first, id)
  if (!existsSync(path.join(dir, 'ours.json')) || !existsSync(path.join(dir, 'meta.json'))) continue
  const meta = JSON.parse(readFileSync(path.join(dir, 'meta.json'), 'utf8'))
  const saved = JSON.parse(readFileSync(path.join(dir, 'ours.json'), 'utf8')) as { url?: string; text?: string | null; pdf?: string | null; error?: string }
  if (saved.error || (!saved.text && !saved.pdf) || !meta.listing || !meta.reads) continue
  // Each trial's marks in turn, the later one's word standing.
  const judged = new Map<string, string>()
  const notes: string[] = []
  let seen = false
  for (const t of trials) {
    const file = path.resolve('trials', t, 'marks.json')
    if (!existsSync(file)) continue
    const mine = (JSON.parse(readFileSync(file, 'utf8')) as Marks)[id]
    if (!mine?.saved) continue
    seen = true
    for (const [line, mark] of Object.entries(mine.lines ?? {})) judged.set(line, mark)
    for (const n of [mine.missedTimes, mine.missed]) if (n?.trim() && !notes.includes(n.trim())) notes.push(n.trim())
  }
  if (!seen) continue
  const key = meta.reads.key as string | undefined
  const keep = ['id', 'category', 'name', 'address', 'website', 'anchorId', 'distance', 'geo', 'denomination', 'nusach', ...(key ? [key, `${key}_schedules`] : meta.reads.keys ?? []), ...(meta.reads.notes ?? [])]
  const listing = Object.fromEntries(keep.filter((k) => meta.listing[k] !== undefined).map((k) => [k, meta.listing[k]]))
  // A judged line can quote the page ("Email … for link"): the same is
  // taken out of it, so it still matches what the saved page reads as.
  const right = [...judged].filter(([, m]) => m === 'right').map(([l]) => withoutContacts(l))
  const wrong = [...judged].filter(([, m]) => m === 'wrong').map(([l]) => withoutContacts(l))
  const one = {
    id,
    place: meta.shul,
    url: meta.url,
    /** The moment the page was saved: the reader is run as of then. */
    capturedAt: Number(meta.capturedAt),
    communityName: meta.communityName,
    where: meta.where,
    reads: meta.reads,
    category: { id: meta.category.id, label: meta.category.label, detailFields: meta.category.detailFields },
    // The listing and the page in one pass, so a link the listing already
    // has stands under the same made-up name on the page.
    ...withoutContactsIn({ listing, source: { url: saved.url ?? meta.url, text: saved.text ?? null } }),
    pdf: saved.pdf ?? null,
    judged: { right, wrong, ...(notes.length ? { missed: notes } : {}) },
    judgedIn: trials,
  }
  writeFileSync(path.join(out, `${id}.json`), `${JSON.stringify(one, null, 1)}\n`)
  built++
  lines += right.length + wrong.length
}
console.log(`${built} cases, ${lines} judged lines, in exam/${kind}/cases`)
