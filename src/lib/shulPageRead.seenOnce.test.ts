import { describe, expect, it, vi } from 'vitest'
import type { ReadingMemo } from './readingMemo'

// A made-up page: its Friday night and Shabbos morning are one line in a
// menu, and only one of the watch's three readings gives them. They are
// said to the admin on the page's note, and never among what was read.
const page = 'Morning Minyan\nMondays to Fridays 7AM\nSundays 8:30AM\nFriday Evening Service at 6PM • Saturday Morning Service at 9:30AM\nSunday Mincha 1:30PM'
const morning = [
  { tefillah: 'shacharis', days: ['mon', 'tue', 'wed', 'thu', 'fri'], time: '7AM', quote: 'Mondays to Fridays 7AM' },
  { tefillah: 'shacharis', days: ['sun'], time: '8:30AM', quote: 'Sundays 8:30AM' },
]
const shabbos = [
  { tefillah: 'kabbalas_shabbos', days: ['fri'], time: '6PM', quote: 'Friday Evening Service at 6PM' },
  { tefillah: 'shacharis', days: ['sat'], time: '9:30AM', quote: 'Saturday Morning Service at 9:30AM' },
]
const answer = (times: unknown[]) => ({ kind: 'schedule', complete: true, shape: 'schedule', times })

const readWith = async (answers: unknown[]) => {
  const fake = (async (input: RequestInfo | URL) => {
    if (String(input).includes('openai.com')) return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answers.shift() ?? answer(morning)) } }] }))
    return new Response('{}', { status: 404 })
  }) as typeof fetch
  vi.stubGlobal('fetch', fake)
  try {
    const { readShulPage } = await import('./shulPageRead')
    let kept: unknown
    const memo: ReadingMemo = { recall: () => kept, keep: (_m, _model, _today, raw) => void (kept = raw), used: () => ({}) as ReturnType<ReadingMemo['used']> }
    const listing = { id: 'made-up', name: 'Made-up Shul', details: {} } as unknown as Parameters<typeof readShulPage>[0]
    const category = { slug: 'shuls', detailFields: [] } as unknown as Parameters<typeof readShulPage>[1]
    return await readShulPage(listing, category, 'minyanim', { text: page } as Parameters<typeof readShulPage>[3], 'https://shul.example/minyan', {
      apiKey: 'test',
      where: { timezone: 'America/New_York', mapCenter: { lat: 40.6, lng: -73.7 } } as Parameters<typeof readShulPage>[5]['where'],
      now: Date.parse('2026-12-23T15:00:00Z'),
      fetchImpl: fake,
      memo,
    })
  } finally {
    vi.unstubAllGlobals()
  }
}

describe('readShulPage, when one reading saw a minyan the others didn’t', () => {
  it('says it to the admin, and reads only what the readings agree on', async () => {
    const got = await readWith([answer(morning), answer([...morning, ...shabbos]), answer(morning)])
    expect(got.read.join('\n')).not.toMatch(/Kabbalas Shabbos|Sat/)
    expect(got.note).toContain('Seen on one reading only: ')
    expect(got.note).toMatch(/Kabbalas Shabbos Fri 6:00 PM/)
    expect(got.note).toMatch(/Shacharis Sat 9:30 AM/)
  })

  it('names a line of the page nothing was read from, by code alone', async () => {
    // Every reading misses Sunday's Mincha: no reading saw it, so only the page's own text can say so.
    // The menu's line gives two times, and which is whose isn't code's to say.
    const got = await readWith([answer(morning), answer(morning)])
    expect(got.note).toContain('On the page, not read: “Sunday Mincha 1:30PM”.')
  })

  it('doesn’t name a line a reading gave a time from', async () => {
    const sunday = { tefillah: 'mincha', days: ['sun'], time: '1:30PM', quote: 'Sunday Mincha 1:30PM' }
    const got = await readWith([answer([...morning, sunday]), answer([...morning, sunday])])
    expect(got.note ?? '').not.toContain('On the page, not read')
  })

  it('says nothing of it when the readings agree', async () => {
    const got = await readWith([answer(morning), answer(morning)])
    expect(got.note ?? '').not.toContain('Seen on one reading only')
  })
})
