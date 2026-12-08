// An events page with no feed and no event data (Dec 8): the Weitzman's,
// Mikveh Israel's, Mekor's, B'nai Abraham's. Each lists its events as
// words laid out for people ("Wednesday, Dec. 9 / Offsite / Latkes +
// Vodkas"), nothing saying which words are the name. The AI reads them,
// as it reads a shul's times, a menu or a newsletter's events: each event
// as the page writes it, never a date it works out. Our code reads the
// day (readEventDay), and only a written date counts: a page isn't sent on
// a day, so "Sunday" or "tonight" says nothing. Read only when the page's
// words changed (pageTextHash), and every event still goes to To do.

import { createHash } from 'node:crypto'
import { DEFAULT_READER_MODEL } from './readQuestion'
import { readEventDay } from './messageEvents'
import type { CalendarEntry } from './calendarFeed'

/** An event as the reader gives it: as the page writes it. */
export type PageEventRead = { name: string; date: string; start: string | null; end: string | null }

/** At most this much of a page goes to the reader. */
export const MAX_PAGE_TEXT = 40_000

const WRITTEN_DATE = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?\b|\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\b\d{1,2}\/\d{1,2}\b/i

/** Whether the words give a date at all: a page with none has no events
 *  to read, and costs no read. */
export const hasWrittenDate = (text: string) => WRITTEN_DATE.test(text)

/** The page's fingerprint: its words. An events page changes as its
 *  events pass, so one further ahead than EVENTS_AHEAD_DAYS is read again
 *  long before its day. */
export function pageTextHash(text: string): string {
  return createHash('sha256').update(text.replace(/\s+/g, ' ').trim()).digest('hex')
}

export function eventsPageMessages(text: string, { title }: { title: string }): unknown[] {
  return [
    {
      role: 'system',
      content: `You read a web page that lists upcoming events, and list each event on it exactly as the page writes it. Never work anything out, and never add an event the page doesn't list.

For each event: "name": its title as written (not where it's held, not "Offsite", not a time); "date": its day exactly as the page writes it, with the month and day ("Wednesday, Dec. 9", "12/14"), never a date you work out; "start" and "end": its times as written, or null.

Leave out: services, davening or a minyan; anything held every week or every day; anything with no date written beside it; past events the page marks as past; the site's menus, footers and sign-up boxes.

Answer in JSON: {"events":[{"name":"…","date":"…","start":"…"|null,"end":"…"|null}]}. No events: {"events":[]}.`,
    },
    { role: 'user', content: `The page: ${title}\n\n${text.slice(0, MAX_PAGE_TEXT)}` },
  ]
}

const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null)

/** What came back, in its checked shape: anything else is dropped. */
export function tidyEventsPage(raw: unknown): PageEventRead[] {
  const events = raw && typeof raw === 'object' && Array.isArray((raw as { events?: unknown }).events) ? (raw as { events: unknown[] }).events : []
  return events.slice(0, 200).flatMap((e) => {
    if (!e || typeof e !== 'object') return []
    const o = e as Record<string, unknown>
    const name = str(o.name, 200)
    const date = str(o.date, 80)
    return name && date ? [{ name, date, start: str(o.start, 20), end: str(o.end, 20) }] : []
  })
}

/** The events read, as a calendar's entries: each with a date our code
 *  read from what's written, the rest dropped. */
export function pageTextEntries(reads: readonly PageEventRead[], today: string): CalendarEntry[] {
  return reads.flatMap((r) => {
    if (!hasWrittenDate(r.date)) return []
    const day = readEventDay(r.date, today)
    if ('why' in day) return []
    return [{ date: day.date, time: r.start, end: r.end, title: r.name }]
  })
}

/** The AI's reading of a page's events. Throws when it couldn't be asked. */
export async function readEventsPage(
  text: string,
  { title, apiKey, model = DEFAULT_READER_MODEL, fetchImpl = fetch }: { title: string; apiKey: string; model?: string; fetchImpl?: typeof fetch },
): Promise<PageEventRead[]> {
  const res = await fetchImpl('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, messages: eventsPageMessages(text, { title }), response_format: { type: 'json_object' }, reasoning_effort: 'low' }),
    signal: AbortSignal.timeout(50_000),
  })
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string }; choices?: { message?: { content?: string } }[] }
  if (!res.ok) throw new Error(`Events page reader: ${res.status} ${body.error?.message ?? ''}`.trim())
  try {
    return tidyEventsPage(JSON.parse(body.choices?.[0]?.message?.content ?? 'null'))
  } catch {
    return []
  }
}
