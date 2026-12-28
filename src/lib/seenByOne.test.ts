import { describe, expect, it, vi } from 'vitest'
import { readRegular, tidyRegularReading } from './scheduleReader'
import type { ReadingMemo } from './readingMemo'

// The watch reads the same words two or three times and keeps what two
// agree on. A line only one of them gave was dropped and nobody heard of
// it (the exam, Dec 23: a "Friday Evening Service at 6PM" in a page's
// menu, read on one pass in three). The user: "build the one reading saw
// this flag". A made-up page.
const page = 'Morning Minyan\nMondays to Fridays 7AM\nSundays 8:30AM\nFriday Evening Service at 6PM • Saturday Morning Service at 9:30AM'
const morning = [
  { tefillah: 'shacharis', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: '7AM', quote: 'Mondays to Fridays 7AM' },
  { tefillah: 'shacharis', days: ['sun'], time: '8:30AM', quote: 'Sundays 8:30AM' },
]
const shabbos = [
  { tefillah: 'kabbalas_shabbos', days: ['fri'], time: '6PM', quote: 'Friday Evening Service at 6PM' },
  { tefillah: 'shacharis', days: ['sat'], time: '9:30AM', quote: 'Saturday Morning Service at 9:30AM' },
]
const days = { today: '2026-12-23', days: Array.from({ length: 9 }, (_, i) => ({ date: `2026-12-${String(23 + i).padStart(2, '0')}`, names: [] })) }
const answer = (times: unknown[]) => ({ kind: 'schedule', complete: true, times })
// The minyan and its days: the time is spelled the reader's way.
const line = (t: { tefillah: string; days: string[] }) => `${t.tefillah} ${t.days.join(',')}`

describe('a minyan only one reading saw', () => {
  let n = 0
  const id = () => `s${++n}`

  it('is given beside the agreed reading, and never among its times', () => {
    const r = tidyRegularReading({ ...answer(morning), seenOnce: [answer([...shabbos, ...morning])] }, { text: page }, days, id)
    expect(r.times.map(line)).toEqual(['shacharis mon,tue,wed,thu,fri', 'shacharis sun'])
    expect(r.seenOnce?.map(line)).toEqual(['kabbalas_shabbos fri', 'shacharis sat'])
  })

  it('isn’t a minyan the agreed reading has at that day and time under another name or as a date', () => {
    const others = [
      // The same Friday 6PM, named another way: the readings differ about it, and that isn't this flag.
      answer([{ tefillah: 'maariv', days: ['fri'], time: '6:00 PM', quote: 'Friday Evening Service at 6PM' }]),
      // The same Shabbos 9:30, given as this week's date.
      answer([{ tefillah: 'shacharis', date: '2026-12-26', time: '9:30AM', quote: 'Saturday Morning Service at 9:30AM' }]),
    ]
    const r = tidyRegularReading({ ...answer([...morning, ...shabbos]), seenOnce: others }, { text: page }, days, id)
    expect(r.seenOnce).toBeUndefined()
  })

  it('says nothing when the readings agree, or there was one reading', () => {
    expect(tidyRegularReading({ ...answer(morning), seenOnce: [answer(morning)] }, { text: page }, days, id).seenOnce).toBeUndefined()
    expect(tidyRegularReading(answer(morning), { text: page }, days, id).seenOnce).toBeUndefined()
  })

  it('still drops what the page doesn’t say: one reading’s made-up line is no flag', () => {
    const made = answer([...morning, { tefillah: 'mincha', days: ['sun'], time: '1:30PM', quote: 'Sunday Mincha 1:30PM' }])
    expect(tidyRegularReading({ ...answer(morning), seenOnce: [made] }, { text: page }, days, id).seenOnce).toBeUndefined()
  })

  it('is only a time a person can check: words in place of a time are no flag', () => {
    const worded = answer([...morning, { tefillah: 'shacharis', days: ['sat'], time: 'every morning', quote: 'Saturday Morning Service at 9:30AM' }])
    expect(tidyRegularReading({ ...answer(morning), seenOnce: [worded] }, { text: page }, days, id).seenOnce).toBeUndefined()
  })

  it('comes from the watch’s own readings, and is kept with them for the next night', async () => {
    // Two readings without the line, one with: the third decides, and the odd one out is kept beside it.
    const answers = [answer(morning), answer([...morning, ...shabbos]), answer(morning)]
    const fake = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answers.shift()) } }] }))) as unknown as typeof fetch
    // Kept by the words asked, as the watch's own memo keeps them: a reading is kept under its week's question, and as its words' first reading (sameWords).
    const kept = new Map<string, unknown>()
    const memo: ReadingMemo = { recall: (m) => kept.get(JSON.stringify(m)), keep: (m, _model, _today, raw) => void kept.set(JSON.stringify(m), raw), used: () => ({}) as ReturnType<ReadingMemo['used']> }
    const first = await readRegular({ text: page }, days, 'Made-up Shul', { apiKey: 'test', fetchImpl: fake, memo })
    expect(first.times).toHaveLength(2)
    expect(first.seenOnce?.map(line)).toEqual(['kabbalas_shabbos fri', 'shacharis sat'])
    // The next read is from the memo, with no new asking, and says it again.
    const again = await readRegular({ text: page }, days, 'Made-up Shul', { apiKey: 'test', fetchImpl: fake, memo })
    expect(fake).toHaveBeenCalledTimes(3)
    expect(again.seenOnce?.map(line)).toEqual(['kabbalas_shabbos fri', 'shacharis sat'])
  })
})
