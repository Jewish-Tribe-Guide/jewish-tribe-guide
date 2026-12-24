import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

// The exam's saved pages are in a public repository. A shul's page gives
// people's phones and emails and the links into its WhatsApp groups; none
// of that is ever committed (scripts/exam/build.mts takes it out).
const root = path.resolve('exam')
const kinds = existsSync(root) ? readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(path.join(root, d.name, 'cases'))).map((d) => d.name) : []
const cases = kinds.flatMap((kind) => readdirSync(path.join(root, kind, 'cases')).filter((f) => f.endsWith('.json')).map((f) => ({ file: `${kind}/${f}`, one: JSON.parse(readFileSync(path.join(root, kind, 'cases', f), 'utf8')) })))

// Every judged trial's marks, kept beside the cases (scripts/exam/marks.mts).
const judgedDir = path.join(root, 'judged')
const judged = existsSync(judgedDir) ? readdirSync(judgedDir).filter((f) => f.endsWith('.json')).map((f) => ({ file: `judged/${f}`, one: { listing: null, source: null, judged: JSON.parse(readFileSync(path.join(judgedDir, f), 'utf8')) } })) : []

/** Every string inside a saved case's listing, page and judged lines. */
function strings(v: unknown): string[] {
  return typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []
}

describe('the exam’s saved cases', () => {
  it('there are some', () => {
    expect(cases.length).toBeGreaterThan(0)
  })

  it('hold no one’s email, phone number or group link', () => {
    const found: string[] = []
    for (const { file, one } of [...cases, ...judged]) {
      for (const s of strings([one.listing, one.source, one.judged])) {
        for (const m of s.match(/[A-Za-z0-9._%+-]+@(?!example\.org)[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) ?? []) found.push(`${file}: ${m}`)
        for (const m of s.match(/\(?\b\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g) ?? []) if (!m.includes('000')) found.push(`${file}: ${m}`)
        for (const m of s.match(/(?:chat\.whatsapp\.com|zoom\.us\/(?:j|my|w))\/(?!example)[A-Za-z0-9.]+/g) ?? []) found.push(`${file}: ${m}`)
      }
    }
    expect(found).toEqual([])
  })

  it('each have the page as it was saved, the moment it was saved, and what was judged', () => {
    for (const { file, one } of cases) {
      expect(one.source?.text || one.pdf, file).toBeTruthy()
      expect(Number.isFinite(one.capturedAt), file).toBe(true)
      expect(Array.isArray(one.judged?.right) && Array.isArray(one.judged?.wrong), file).toBe(true)
      expect(one.listing?.name, file).toBeTruthy()
    }
  })

  // The first build kept a page's words and dropped the calendar that came
  // with them, so the exam blamed the reader for lines it was never shown.
  it('keep the calendar a page was saved with', () => {
    const withCalendar = cases.filter(({ one }) => /^Their calendar/.test(one.source?.text ?? ''))
    expect(withCalendar.length).toBeGreaterThan(0)
    for (const { file, one } of withCalendar) expect(one.source.weeks ?? one.source.calendar ?? one.source.calendarEmpty, file).toBeTruthy()
  })
})
