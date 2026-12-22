// ── A section's notes, the same every time the page is read (Dec 22) ────────
// A mikvah's page says things its weekly hours can't hold ("by appointment,
// 48 hours ahead", "Friday: 6:00 am until an hour before Shabbos", a door
// code). The hours reader used to write each section's note itself, and two
// readings of one unchanged page chose different sentences: B'nai Sephardim's
// men's note was its Friday hours one run and its door instructions the
// next. The user, Dec 22: "fix the notes so they're stable between runs".
//
// So a note is no longer written by the AI. The page is cut into numbered
// lines, the AI only says which lines belong to which section, and code
// builds the note from those lines, in the page's order and its own words:
// - two readings are asked and a line either chose is kept, so a line one
//   reading skipped isn't lost;
// - a line of the page that the listing's note already holds stays, asked
//   or not, so a note can gain a line on a later read and never shuffles.

import { DEFAULT_READER_MODEL } from './readQuestion'

/** A page line is at most this long; a longer paragraph is cut at its
 *  sentences. */
const LINE_CHARS = 300
/** Lines sent; a mikvah's page is short. */
const MAX_LINES = 400
/** How many readings are asked, and joined. */
export const NOTE_READINGS = 2

const squash = (s: string) => s.toLowerCase().replace(/[‘’`]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim()

/** The page's words as lines to choose among: its own lines, a long
 *  paragraph cut at sentence ends, blank ones left out. */
export function pageLines(text: string): string[] {
  const out: string[] = []
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\s+/g, ' ').trim()
    if (!line) continue
    if (line.length <= LINE_CHARS) out.push(line)
    else out.push(...(line.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/g) ?? [line]).map((s) => s.trim()).filter(Boolean))
  }
  return out.slice(0, MAX_LINES)
}

export type NoteSection = { /** The notes field's key. */ key: string; label: string }

export function sectionNotesPrompt(sections: readonly NoteSection[]): string {
  return `You are shown a place's own web page as numbered lines, and the sections of the place (${sections.map((s) => s.label).join(', ')}).
For each section, give the numbers of EVERY line that tells a visitor something about using that section which a table of weekly opening hours can't hold:
- booking: by appointment, how to book, how far ahead, walk-ins;
- times a weekly table can't hold: set by sunrise, sunset, candle lighting or nightfall, Friday or the eve of a holiday, Motzei Shabbos, Yom Tov, a fast, a season, "call for hours";
- getting in: which entrance, a door code, a key, who to call to be let in;
- what it costs;
- what to bring or what is provided, and rules for using it.
Take every such line, not the main one. A line under a section's heading belongs to that section; a line that plainly covers several sections belongs to each.
Leave out: a line that only gives weekly clock hours for named days ("Sun–Thu 7:00–10:00 PM"); headings, menus, addresses, donation appeals, history, articles about the practice; a line about another place or a mikvah at another address; a line saying the place doesn't have that section.
Never reword and never add: only line numbers. A section the page says nothing of gets [].
Answer JSON: {"notes": [{"section": "<key>", "lines": [<number>, ...]}]}`
}

/** One reading's line numbers for each section, or null when the answer
 *  isn't one. */
function chosen(raw: unknown, sections: readonly NoteSection[], lines: readonly string[]): Map<string, Set<number>> | null {
  const given = raw && typeof raw === 'object' && Array.isArray((raw as { notes?: unknown }).notes) ? ((raw as { notes: unknown[] }).notes as Record<string, unknown>[]) : null
  if (!given) return null
  const out = new Map<string, Set<number>>()
  for (const s of sections) {
    const r = given.find((g) => g && g.section === s.key)
    const nums = Array.isArray(r?.lines) ? (r!.lines as unknown[]).filter((n): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= lines.length) : []
    out.set(s.key, new Set(nums))
  }
  return out
}

/** A line the listing's note already holds: long enough to be a sentence
 *  of its own, and there word for word. */
const held = (line: string, note: string) => line.length >= 20 && line.split(' ').length >= 4 && squash(note).includes(squash(line))

/** Each section's note, built from the page's own lines: every line any
 *  reading chose, and every line the listing's note already holds, in the
 *  page's order. Null when no reading came back as one. A section with no
 *  lines has no note here. When the lines say only what the listing's note
 *  holds, the listing's note is given back as it is. */
export function buildNotes(readings: readonly unknown[], sections: readonly NoteSection[], lines: readonly string[], listed: Record<string, unknown> = {}): Record<string, string> | null {
  const good = readings.map((r) => chosen(r, sections, lines)).filter((r): r is Map<string, Set<number>> => !!r)
  if (!good.length) return null
  const out: Record<string, string> = {}
  for (const s of sections) {
    const now = typeof listed[s.key] === 'string' ? (listed[s.key] as string) : ''
    const picked = new Set<number>()
    for (const g of good) for (const n of g.get(s.key) ?? []) picked.add(n)
    // A section with nothing chosen keeps nothing: lines the note holds
    // only stay beside others that were chosen, or a page that dropped a
    // section would still give its old note.
    if (!picked.size) continue
    lines.forEach((l, i) => void (now && held(l, now) && picked.add(i + 1)))
    const seen = new Set<string>()
    const mine = [...picked].sort((a, b) => a - b).map((n) => lines[n - 1]).filter((l) => (seen.has(squash(l)) ? false : (seen.add(squash(l)), true)))
    const note = mine.join(' ')
    out[s.key] = now && mine.every((l) => squash(now).includes(squash(l))) ? now : note
  }
  return out
}

/** Reads a page for each section's notes. Null when the reading failed:
 *  the caller keeps whatever it had. */
export async function readSectionNotes(
  name: string,
  sections: readonly NoteSection[],
  text: string,
  { apiKey, address, listed = {}, model = DEFAULT_READER_MODEL, fetchImpl = fetch, readings = NOTE_READINGS }: { apiKey: string; address?: string | null; listed?: Record<string, unknown>; model?: string; fetchImpl?: typeof fetch; readings?: number },
): Promise<Record<string, string> | null> {
  const lines = pageLines(text)
  if (!sections.length || !lines.length) return {}
  const ask = async (): Promise<unknown> => {
    const res = await fetchImpl('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        response_format: { type: 'json_object' },
        reasoning_effort: 'low',
        messages: [
          { role: 'system', content: sectionNotesPrompt(sections) },
          {
            role: 'user',
            content: [`Place: ${name}${address ? `, ${address}` : ''}`, `Sections: ${sections.map((s) => `"${s.key}" (${s.label})`).join(', ')}`, '', ...lines.map((l, i) => `${i + 1}. ${l}`)].join('\n'),
          },
        ],
      }),
      signal: AbortSignal.timeout(120_000),
    })
    if (!res.ok) return null
    const body = (await res.json()) as { choices?: { message?: { content?: string } }[] }
    try {
      return JSON.parse(body.choices?.[0]?.message?.content ?? 'null')
    } catch {
      return null
    }
  }
  const got = await Promise.all(Array.from({ length: readings }, () => ask().catch(() => null)))
  return buildNotes(got, sections, lines, listed)
}
