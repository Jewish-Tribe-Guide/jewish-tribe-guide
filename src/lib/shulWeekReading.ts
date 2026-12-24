import type { Community } from '@/lib/communityStore'
import { dayInTimezone } from './isoDay'
import type { DirectoryResource } from '@/types'
import { fetchDatesInfo } from './dateZmanim'
import { leaveOutHeldElsewhere } from './heldElsewhere'
import { readRegular, type ScheduleSource } from './scheduleReader'
import { compareTimes, weekdayOf, type RegularReading } from './scheduleUpdate'
import { editWeek, type EditWeek } from './thisWeekEdit'
import { regularMinyanim } from './schedules'
import { currentSeason } from './season'

/** `n` dates from `today`, inclusive. */
function datesFrom(today: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => new Date(Date.parse(`${today}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10))
}

/** Where a community counts its days, and works out zmanim for a listing
 *  with no pin: its own timezone and map centre, not the one static
 *  config's for every community. */
export type CommunityPlace = Pick<Community, 'timezone' | 'mapCenter'>

/** A shul's newsletter, or what a person sent, read for the new path
 *  (shulTimes.ts): read from the day it was sent, with what the source is (`describe`: its shape, heading and what it cancels), and
 *  left as read rather than compared with the usual times. `week`: the
 *  guide's week it was sent for, Sunday to Shabbos, the next once Shabbos
 *  is over; its times by weekday are on it. */
export async function readShulText(
  listing: DirectoryResource,
  minyanimKey: string,
  source: ScheduleSource,
  apiKey: string,
  { where, sentAt, others }: { where: CommunityPlace; sentAt?: number; others?: () => Promise<readonly DirectoryResource[]> },
) {
  const { timezone } = where
  const now = Date.now()
  const dayOf = (ms: number) => dayInTimezone(timezone, ms)
  const today = dayOf(now)
  const sentOn = sentAt && Number.isFinite(sentAt) ? dayOf(Math.max(sentAt, now - 14 * 86_400_000)) : undefined
  const first = sentOn && sentOn < today ? sentOn : today
  const dates = datesFrom(first, 21 + Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${first}T12:00:00Z`)) / 86_400_000))
  const coords = listing.geo ?? where.mapCenter
  const ahead = await fetchDatesInfo({ latitude: coords.lat, longitude: coords.lng, timezone }, dates[0], dates.at(-1)!)
  const days = { today, ...(first < today ? { sentOn: first } : {}), days: dates.map((date) => ({ date, names: ahead.names[date] ?? [], ...(ahead.zmanim[date] ? { zmanim: ahead.zmanim[date] } : {}) })) }
  const raw = await readRegular(source, days, listing.name, { apiKey, describe: true })
  const { times, left } = await leaveOutHeldElsewhere(raw.times, { shulId: listing.id, key: minyanimKey, zmanim: ahead.zmanim, others })
  // Sent after Havdalah (a Motzei Shabbos email), it's for the week ahead.
  const at = first === today ? now : (sentAt ?? now)
  const shabbosOver = weekdayOf(first) === 'sat' && localMinutes(at, timezone) >= (ahead.zmanim[first]?.havdalah ?? Infinity)
  const week = editWeek(first, shabbosOver)
  const reading = weekdaysOnGuideWeek({ ...raw, times }, week, 'text' in source ? source.text : undefined)
  return { reading, week, today, zmanim: ahead.zmanim, elsewhere: left, model: raw.model }
}

/** "Update their times" (agreed Oct 1), the reading half: what a person
 *  sent (the paste box, "+ Add", a forwarded post), read as a newsletter
 *  is, then set against the listing's usual times, day by day, for the
 *  person to see and change (scheduleUpdate.ts). What they send back is
 *  filed by withPersonsTimes. `others`: the guide's listings, asked for
 *  only when a time was read as held somewhere else (heldElsewhere.ts);
 *  `elsewhere` says which, for the admin. */
export async function readShulUpdate(
  listing: DirectoryResource,
  minyanimKey: string,
  source: ScheduleSource,
  apiKey: string,
  opts: { where: CommunityPlace; sentAt?: number; others?: () => Promise<readonly DirectoryResource[]> },
) {
  const read = await readShulText(listing, minyanimKey, source, apiKey, opts)
  const update = compareTimes(regularMinyanim(listing[minyanimKey]), read.reading, { season: currentSeason(Date.now(), opts.where.timezone), zmanim: read.zmanim })
  return { ...read, update }
}

// Minutes past midnight in the community's timezone.
function localMinutes(ms: number, timezone: string): number {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms)).split(':').map(Number)
  return h * 60 + m
}

// "Oct 24", "October 24th", "10/24", "the 24th": the message names a date.
const NAMES_A_DATE = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+\d{1,2}\b|\b\d{1,2}\/\d{1,2}\b|\b\d{1,2}(?:st|nd|rd|th)\b/i

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** Whether the message writes one of these dates anywhere, a heading above
 *  its times included: "Weekday Services: November 1 to November 6". */
function textNamesDate(text: string, dates: readonly string[]): boolean {
  return dates.some((date) => {
    const [, month, day] = date.split('-').map(Number)
    return new RegExp(`\\b${MONTHS[month - 1]}[a-z]*\\.?\\s+0?${day}(?:st|nd|rd|th)?\\b|\\b0?${month}/0?${day}\\b`, 'i').test(text)
  })
}

/** A week given by weekday ("this week's schedule: Sunday 9:00 AM…"), on
 *  the guide's week, Sunday to Shabbos (the user, Oct 23: BZBI's, pasted on
 *  a Friday, was dated Fri Oct 23 – Thu Oct 29 one read and Sun Oct 25 –
 *  Sat Oct 31 the next, the AI choosing). Each time keeps its weekday. A
 *  message that names its dates is left as read: a newsletter's "Shabbos
 *  Oct 24, weekdays Oct 25–29" really does run past Shabbos. So it is when
 *  they are only in a heading: Mekor's "Weekday Services: November 1 to
 *  November 6" went on Oct 25–30 (the user, Oct 31). */
export function weekdaysOnGuideWeek(reading: RegularReading, week: EditWeek, text?: string): RegularReading {
  if (reading.kind !== 'week' || reading.namesDates || reading.times.some((t) => NAMES_A_DATE.test(t.quote))) return reading
  if (text && textNamesDate(text, reading.times.flatMap((t) => (t.date ? [t.date] : [])))) return reading
  const days = Array.from({ length: 7 }, (_, i) => new Date(Date.parse(`${week.from}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10))
  const onWeek = (date: string) => days.find((d) => weekdayOf(d) === weekdayOf(date))!
  const seen = new Set<string>()
  const times = reading.times.flatMap((t) => {
    if (!t.date) return [t]
    const date = onWeek(t.date)
    const key = JSON.stringify([date, t.tefillah, t.time, t.anchor ?? null, t.offsetMinutes ?? null])
    if (seen.has(key)) return []
    seen.add(key)
    return [{ ...t, date }]
  })
  return { ...reading, from: week.from, to: week.to, times }
}
