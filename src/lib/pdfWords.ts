// ── A PDF's own words (Dec 23) ──────────────────────────────────────────────
// A web page reaches the minyan reader as words, and code checks every
// answer against them: the line a time was read from names its prayer, a
// date the page doesn't give is left out. A PDF reached it as a file, with
// no words kept, so nothing the AI said of one was checked: three PDFs of
// the fresh batches were 75% right where calendars were 96%. The user, Dec
// 23, asked whether a stronger model there is "a cop out of work we can
// do", and of this work: "Yes, build both".
//
// So a PDF that has words (most bulletins and schedules do; a scan has
// none) gives them too. The AI still reads the file, as it did, for its
// layout; the words are only what code checks its answers against.
//
// And a bulletin says which Shabbos it is for. One read the week after is
// about the week it was written for: its "next week" isn't the week after
// today's. Its own date, from its heading, is the day it is read from, and
// nothing later than the week it speaks of is taken from it.

import { addDays } from './isoDay'
import { datesWritten } from './scheduleReader'

/** The least a PDF's words must hold to be worth checking against. */
const LEAST_WORDS = 200

/** A PDF's words, a page after a page, or null when it has none to speak
 *  of (a scan, a picture) or can't be opened. */
export async function pdfWords(b64: string): Promise<string | null> {
  try {
    const { extractText, getDocumentProxy } = await import('unpdf')
    const { text } = await extractText(await getDocumentProxy(new Uint8Array(Buffer.from(b64, 'base64'))), { mergePages: false })
    const words = (Array.isArray(text) ? text : [text]).join('\n').replace(/[ \t]+\n/g, '\n').trim()
    return words.replace(/[^A-Za-z]/g, '').length >= LEAST_WORDS ? words : null
  } catch {
    return null
  }
}

/** How much of a document's top is its heading. */
const HEADING_CHARS = 400
/** A bulletin older than this isn't read as one: a date that old at the
 *  top of a page is when a standing schedule was written. */
const OLDEST_BULLETIN_DAYS = 14

/** The day a bulletin was written for, from the date in its heading
 *  ("Parshas Vayigash… December 18 - 19"), when that is before today and
 *  no more than two weeks back. Null when its heading gives no date, a
 *  date from today on (it is this week's), or an old one. */
export function documentDate(words: string, today: string): string | null {
  const dates = [...datesWritten(words.slice(0, HEADING_CHARS), today)].sort()
  if (!dates.length || dates.some((d) => d >= today)) return null
  const last = dates.at(-1)!
  return last >= addDays(today, -OLDEST_BULLETIN_DAYS) ? last : null
}

/** The last day a bulletin written for `sentOn` speaks of: the Shabbos it
 *  was written for and the week after it, to that week's Shabbos. */
export function bulletinCoversTo(sentOn: string): string {
  const day = new Date(`${sentOn}T12:00:00Z`).getUTCDay()
  return addDays(sentOn, ((6 - day + 7) % 7) + 7)
}
