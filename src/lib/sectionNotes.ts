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
// - three readings are asked and a line most of them chose is kept, so a
//   line one reading skipped isn't lost and one only one reading took
//   doesn't come and go;
// - a line the listing's note already holds stays while any reading still
//   chooses it, so a note can gain a line on a later read and never
//   shuffles;
// - a line's answer is kept on the watch from one read to the next, so a
//   line the readings are split on is decided once and never again;
// - only what a visitor needs to use the section counts (booking, times a
//   table can't hold, getting in, cost): asked for "every line about the
//   section", the readings took welcomes and form fields too.

import { DEFAULT_READER_MODEL } from './readQuestion'

/** A page line is at most this long; a longer paragraph is cut at its
 *  sentences. */
const LINE_CHARS = 300
/** Lines sent; a mikvah's page is short. */
const MAX_LINES = 400
/** How many readings are asked, and joined. */
export const NOTE_READINGS = 5

const squash = (s: string) => s.toLowerCase().replace(/[‘’`]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim()

/** The page's words as lines to choose among: its own lines, a long
 *  paragraph cut at sentence ends, blank ones left out. */
export function pageLines(text: string): string[] {
  const out: string[] = []
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\s+/g, ' ').trim()
    if (!line) continue
    if (line.length <= LINE_CHARS) out.push(line)
    // A sentence ends at a full stop before a space, not at one inside an
    // address or a price: "email mikvah@chabadneworleans.com or text…"
    // lost everything before ".com" and began "com or text" (Dec 22).
    else out.push(...(line.match(/.+?(?:[.!?]+(?=\s|$)|$)/g) ?? [line]).map((s) => s.trim()).filter(Boolean))
  }
  return out.slice(0, MAX_LINES)
}

const FEE_LABEL = /\b(?:fees?|costs?|prices?|charges?|rates?|admission|per (?:visit|use|immersion))\b/i
const BARE_PRICE = /^\$\s?\d+(?:\.\d\d)?$/
const words = (line: string) => line.split(/\s+/).filter(Boolean).length

/** The lines a note is chosen from: the page's lines, with a price that
 *  stands alone joined to the fee named on the line above it. A page's
 *  price table reads as "Keilim Mikvah Usage Fee" and then "$20": the
 *  first came back as a note with no price and, on another page, the
 *  second as a note with nothing to say what for (Dec 23, the second
 *  set-aside batch). */
export function noteLines(text: string): string[] {
  const out: string[] = []
  for (const line of pageLines(text)) {
    const above = out.at(-1)
    if (BARE_PRICE.test(line) && above && words(above) <= 8 && !/\d/.test(above) && FEE_LABEL.test(above)) out[out.length - 1] = `${above.replace(/[:\s]+$/, '')}: ${line}`
    else out.push(line)
  }
  return out
}

/** Words that make a short line say something a visitor can use. */
const SAYS = /\b(?:by appointment|appointments? (?:only|required|necessary|needed|preferred)|no appointment|walk-?ins?|call|text|email|e-mail|whatsapp|ring|knock|enter|entrance|door|park|parking|free|no charge|closed|open|cash|check|venmo|zelle|required|only|please|must|available|located|is|are|at|on|in|behind|through|before|after|until|from)\b/i
const POINTS_ELSEWHERE = /\b(?:click here|tap here|learn more|read more)\b/i
/** A sentence that only sends the reader round the site ("Please
 *  navigate through our site to make an appointment, learn more…", "For
 *  current information… visit example.org/mikvah"): both came back as
 *  notes (Dec 23, the third set-aside batch). */
const SENDS_TO_THE_SITE = /\b(?:navigate through|browse)\s+(?:our|the|this)\s+(?:web)?(?:mini)?site\b|\bvisit\s+[a-z0-9.-]+\.(?:org|com|net)\S*\s*\.?$/i
const ONLY_POINTS = /^(?:(?:please\s+)?(?:click|tap) here|learn more|read more)[.!]?$/i
const BOOKING_FACT = /\b(?:by appointment|appointments? (?:only|required|necessary|needed|preferred|are|is)|no appointment|walk-?ins?)\b/i
const THE_LAWS = /\b(?:menstruat\w*|nidd?ah|spotless|seven (?:clean|white) days|hefsek|bedik\w*|marital (?:relations|intimacy)|laws of family purity)\b/i
/** Part of a sentence the page breaks over lines ("To make an
 *  appointment," then "contact the office:"), not a label. */
const A_PIECE = /[,:;]$|^[a-z]\S*\s+\S/

const PHONE = /\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g
const SMALL_WORD = /^(?:a|an|the|to|of|for|and|or|us|our|at|in|on|with|&)$/i
/** A site's top bar, which every page carries: its phone number and then
 *  its buttons' labels, or the labels alone with their arrows ("555-010-
 *  0199 Schedule a Visit Support Us", "Contact Us ↗ Schedule a Visit ↗").
 *  Each came back as a note for the men's, the women's and the keilim
 *  mikvah of a place with one mikvah (the whole-listing test, Dec 23). A
 *  phone number made it "something said". Labels are words that each
 *  start with a capital, with no sentence's punctuation; a number after
 *  one word that says what to do with it stays ("Call 555-010-0199"). */
export function isMenuBar(line: string): boolean {
  const arrows = /[↗→›»]/.test(line)
  const phones = line.match(PHONE)?.length ?? 0
  if (!arrows && !phones) return false
  // Words and then their number is a label for the number ("Women's
  // Mikvah Appointments 555-010-0199"); a bar leads with the number.
  if (!arrows && !new RegExp(`^\\s*${PHONE.source}`).test(line)) return false
  const rest = line.replace(PHONE, ' ').replace(/[↗→›»|·•]/g, ' ').trim()
  if (/[.,:;!?]/.test(rest)) return false
  const ws = rest.split(/\s+/).filter(Boolean)
  if (ws.length < (arrows ? 2 : 3) || ws.length > 12) return false
  return ws.every((w) => /^[A-Z0-9]/.test(w) || SMALL_WORD.test(w))
}

/** A line that can't be a note, whatever the readings chose (Dec 23, the
 *  second set-aside batch; told not to, the readings took them all the
 *  same): a button's or a menu's label ("View Hours", "Men's Membership &
 *  Usage Fee"), which is a few words with no number and nothing said; a
 *  short pointer to somewhere the note can't follow ("For appointment
 *  information please click here"); and the laws of mikvah in general,
 *  which are about the practice and not this place. */
export function saysNothing(line: string): boolean {
  if (THE_LAWS.test(line)) return true
  if (isMenuBar(line)) return true
  // A number, an email address or a web address is something said.
  if (SENDS_TO_THE_SITE.test(line) && words(line) < 30 && !BOOKING_FACT.test(line) && !/\d{3}|@/.test(line)) return true
  if (/\d|@|\bwww\.|https?:/.test(line)) return false
  if (POINTS_ELSEWHERE.test(line) && words(line) < 9 && !BOOKING_FACT.test(line)) return true
  return words(line) < 6 && !SAYS.test(line) && !A_PIECE.test(line.trim())
}

/** The chosen lines that can stand in a note, by what they are and what
 *  is chosen beside them: nothing that says nothing; a price standing
 *  alone ("$20") only under a chosen line, which says what for; and the
 *  start of a sentence whose end was only "click here". */
export function standing(picked: ReadonlySet<number>, lines: readonly string[]): Set<number> {
  const out = new Set([...picked].filter((n) => !saysNothing(lines[n - 1])))
  for (const n of [...out].sort((a, b) => a - b)) {
    const line = lines[n - 1]
    if (BARE_PRICE.test(line) && !out.has(n - 1)) out.delete(n)
  }
  for (const n of picked) {
    const before = lines[n - 2] ?? ''
    if (ONLY_POINTS.test(lines[n - 1].trim()) && out.has(n - 1) && words(before) < 9 && !/\d/.test(before)) out.delete(n - 1)
  }
  return out
}

export type NoteSection = { /** The notes field's key. */ key: string; label: string }

export function sectionNotesPrompt(sections: readonly NoteSection[]): string {
  return `You are shown a place's own web page as numbered lines, and the sections of the place (${sections.map((s) => s.label).join(', ')}).
For each section, give the numbers of the lines a visitor needs in order to USE that section, and that a table of weekly opening hours can't hold. Only these four kinds:
1. booking: by appointment or walk-in, how to book, who to call or write to book, how far ahead;
2. times a weekly table can't hold: set by sunrise, sunset, candle lighting or nightfall, Friday or the eve of a holiday, Motzei Shabbos, Yom Tov, a fast, a season, "call for hours";
3. getting in: where the entrance or parking is, a door code, a key, who to call to be let in;
4. what it costs.
Take every line of those four kinds, and nothing else. Never: a welcome, thanks or an announcement, also one that hours will change which doesn't give the new hours; a line about the website and not the place (refresh the page, check back, stay tuned, updates by email); what the place is like or has (rooms, amenities, how it is kept); what the practice means; rules of conduct; a donation appeal; a form's own fields and buttons ("Date of desired appt", "Submit"); headings and menus; a line that only gives weekly clock hours for named days ("Sun–Thu 7:00–10:00 PM"); a line about another place or a mikvah at another address.
A line belongs to a section when it is under that section's heading or names it, or when it plainly speaks for the whole place and the page shows the place has that section. A sentence about one section is never another's.
If the page says the place does NOT have a section ("we do not allow toiveling", "women only"), list its key under "not_offered" and give it no lines.
Never reword and never add: only line numbers. A section the page says nothing of gets [].
Then, as a separate answer that changes nothing above: for each section, "shows" is the number of ONE line that shows the place has that section (its heading, or a line that names it: "Men's Mikvah", "Dishes may be immersed…"), or null when no line does. A menu link or another group's name ("Men's Club") shows nothing. Give a section its lines whether or not a line shows it: a page that only says how to book still gives every section that booking line.
Answer JSON: {"notes": [{"section": "<key>", "lines": [<number>, ...]}], "not_offered": ["<key>", ...], "shows": {"<key>": <number or null>, ...}}`
}

type Chosen = { lines: Map<string, Set<number>>; notOffered: Set<string>; shows: Map<string, number> }
/** One reading's line numbers for each section, or null when the answer
 *  isn't one. */
function chosen(raw: unknown, sections: readonly NoteSection[], lines: readonly string[]): Chosen | null {
  const given = raw && typeof raw === 'object' && Array.isArray((raw as { notes?: unknown }).notes) ? ((raw as { notes: unknown[] }).notes as Record<string, unknown>[]) : null
  if (!given) return null
  const out = new Map<string, Set<number>>()
  const shows = new Map<string, number>()
  for (const s of sections) {
    const r = given.find((g) => g && g.section === s.key)
    const nums = Array.isArray(r?.lines) ? (r!.lines as unknown[]).filter((n): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= lines.length) : []
    out.set(s.key, new Set(nums))
    // Where a line shows the section: its own answer beside the notes
    // (asked inside each note, the AI stopped giving lines at all: every
    // made-up page came back empty, Dec 22), or in the note as first asked.
    const all = (raw as { shows?: unknown }).shows
    const shown = all && typeof all === 'object' ? (all as Record<string, unknown>)[s.key] : r?.shows
    if (Number.isInteger(shown) && (shown as number) >= 1 && (shown as number) <= lines.length) shows.set(s.key, shown as number)
  }
  const no = (raw as { not_offered?: unknown }).not_offered
  return { lines: out, notOffered: new Set(Array.isArray(no) ? no.filter((k): k is string => typeof k === 'string') : []), shows }
}

/** A line the listing's note already holds: long enough to be a sentence
 *  of its own, and there word for word. */
const held = (line: string, note: string) => line.length >= 20 && line.split(' ').length >= 4 && squash(note).includes(squash(line))

/** A page line's answer for a section, kept from one read of the page to
 *  the next, so a line that hasn't changed is never decided twice. Without
 *  it a line the readings split on ("CLICK HERE TO SCHEDULE AN
 *  APPOINTMENT": in five runs of six) came and went with each read. On a
 *  watch it is its kept readings (readingMemo.ts). */
export type KeptLines = { recall(section: string, line: string): boolean | undefined; keep(section: string, line: string, takes: boolean): void }

/** Each section's note, built from the page's own lines: every line most
 *  of the readings chose, and every line the listing's note already holds,
 *  in the page's order. Most, not any: a line one reading in three takes is
 *  the kind that comes and goes. Null when no reading came back as one. A
 *  section with no lines, or one most readings say the place doesn't have,
 *  has no note here. When the lines say only what the listing's note
 *  holds, the listing's note is given back as it is. */
export function buildNotes(
  readings: readonly unknown[],
  sections: readonly NoteSection[],
  lines: readonly string[],
  listed: Record<string, unknown> = {},
  kept?: KeptLines,
): Record<string, string> | null {
  const good = readings.map((r) => chosen(r, sections, lines)).filter((r): r is Chosen => !!r)
  if (!good.length) return null
  const most = Math.floor(good.length / 2) + 1
  const out: Record<string, string> = {}
  const lineSets = new Map<string, string>()
  for (const s of sections) {
    if (good.filter((g) => g.notOffered.has(s.key)).length >= most) continue
    const now = typeof listed[s.key] === 'string' ? (listed[s.key] as string) : ''
    const votes = new Map<number, number>()
    for (const g of good) for (const n of g.lines.get(s.key) ?? []) votes.set(n, (votes.get(n) ?? 0) + 1)
    // A line decided on an earlier read keeps its answer (KeptLines): the
    // readings only decide lines they haven't been asked about before.
    const picked = new Set<number>()
    for (const [n, v] of votes) {
      const was = kept?.recall(s.key, lines[n - 1])
      const takes = was ?? v >= most
      kept?.keep(s.key, lines[n - 1], takes)
      if (takes) picked.add(n)
    }
    // A section with nothing chosen keeps nothing: lines the note holds
    // only stay beside others that were chosen, or a page that dropped a
    // section would still give its old note.
    if (!picked.size) continue
    // A line the note holds stays if any reading still chose it.
    lines.forEach((l, i) => void (now && votes.has(i + 1) && held(l, now) && picked.add(i + 1)))
    // Only lines that can stand in a note (standing).
    const stands = standing(picked, lines)
    if (!stands.size) continue
    const seen = new Set<string>()
    const mine = [...stands].sort((a, b) => a - b).map((n) => lines[n - 1]).filter((l) => (seen.has(squash(l)) ? false : (seen.add(squash(l)), true)))
    const note = mine.join(' ')
    out[s.key] = now && mine.every((l) => squash(now).includes(squash(l))) ? now : note
    lineSets.set(s.key, [...stands].sort((a, b) => a - b).join(','))
  }
  // A note that is another section's, line for line, speaks for the whole
  // place, and is this section's only where the page shows the place has
  // it: most readings point at a line that does, a line of its own, or the
  // listing already has a note for it. Chabad of North Fulton's page says
  // how to book the mikvah and nothing of men or of dishes, and its note
  // came back under Women's, Men's and Keilim alike (Dec 22, the set-aside
  // mikvahs; written here on a made-up page).
  for (const s of sections) {
    const mine = lineSets.get(s.key)
    if (!mine || typeof listed[s.key] === 'string') continue
    const same = sections.filter((o) => o.key !== s.key && lineSets.get(o.key) === mine)
    if (!same.length) continue
    const shown = (key: string) => good.map((g) => g.shows.get(key)).filter((n): n is number => n !== undefined)
    // A line of its own, or one that names it beside another: Scarsdale's
    // "by appointment only for Men and Women" is both sections', and its
    // men's note was dropped as a copy (Dec 22, the re-read of the earlier
    // mikvahs). The section's own name, from its label, as a whole word.
    const stem = s.label.toLowerCase().replace(/[’']s\b/g, '').replace(/[^a-z ]/g, '').trim()
    const namesIt = (n: number) => !!stem && new RegExp(`\\b${stem}(?:[’']?s)?\\b`, 'i').test(lines[n - 1] ?? '')
    const own = shown(s.key).filter((n) => namesIt(n) || !same.some((o) => shown(o.key).includes(n)))
    // The first of the like sections, in the category's order, always
    // stands: the page speaks of the place, and its first section is the
    // place (a section the page says it lacks is already out, above).
    const first = [s, ...same].sort((a, b) => sections.indexOf(a) - sections.indexOf(b))[0]
    if (own.length >= most || first.key === s.key) continue
    delete out[s.key]
  }
  return out
}

/** Reads a page for each section's notes. Null when the reading failed:
 *  the caller keeps whatever it had. */
export async function readSectionNotes(
  name: string,
  sections: readonly NoteSection[],
  text: string,
  { apiKey, address, listed = {}, model = DEFAULT_READER_MODEL, fetchImpl = fetch, readings = NOTE_READINGS, kept }: { apiKey: string; address?: string | null; listed?: Record<string, unknown>; model?: string; fetchImpl?: typeof fetch; readings?: number; kept?: KeptLines },
): Promise<Record<string, string> | null> {
  const lines = noteLines(text)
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
  return buildNotes(got, sections, lines, listed, kept)
}
