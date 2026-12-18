import { describe, expect, it, vi } from 'vitest'
import { keepUnread } from './shulPageRead'
import type { TimesUpdate, UpdateRow } from './scheduleUpdate'

const update = (rows: Partial<UpdateRow>[]): TimesUpdate => ({
  kind: 'schedule',
  complete: true,
  season: null,
  title: null,
  startsOn: null,
  from: null,
  to: null,
  otherSeason: 0,
  rows: rows.map((r, i) => ({ id: `r${i}`, day: 'sun', tefillah: 'mincha_maariv', time: '', status: 'gone', ...r }) as UpdateRow),
})

describe('keepUnread', () => {
  it("keeps a listed time in words the page can't be checked against (Chabad's Call to Confirm, Dec 4)", () => {
    const got = keepUnread(update([{ day: 'sun', time: 'Call to Confirm' }, { day: 'mon', time: 'Call to Confirm' }]), [])
    expect(got.rows.map((r) => r.status)).toEqual(['kept', 'kept'])
  })

  it('takes it off when the page gives that tefillah that day a time', () => {
    const got = keepUnread(update([{ day: 'sun', time: 'Call to Confirm' }, { day: 'sun', time: '4:30 PM', status: 'new' }]), [])
    expect(got.rows.map((r) => r.status)).toEqual(['gone', 'new'])
  })

  it('still takes off a listed clock time the page no longer gives', () => {
    expect(keepUnread(update([{ day: 'sun', time: '4:30 PM' }]), []).rows[0].status).toBe('gone')
  })

  it('keeps a minyan the page gives that day only in words', () => {
    const got = keepUnread(update([{ day: 'sun', time: '4:30 PM' }]), [{ tefillah: 'mincha_maariv', days: ['sun'] }])
    expect(got.rows[0].status).toBe('kept')
  })
})

// Bais Medrash of Cedarhurst, Dec 18: read on a Friday, a page's week
// runs into next week, and the AI was given the days only to Sunday
// (datesBetween stops at eight), so Monday to Friday went unread.
describe('readShulPage on a Friday', () => {
  it('gives the AI both weeks’ days and keeps next week’s times', async () => {
    const asked: string[] = []
    const answer = {
      kind: 'week',
      from: '2026-12-18',
      to: '2026-12-25',
      times: [
        { tefillah: 'mincha', date: '2026-12-18', time: '4:21 PM', quote: 'Mincha: 4:21 PM' },
        { tefillah: 'shacharis', date: '2026-12-23', time: '7:00 AM', quote: 'Monday - Friday: 7:00 AM' },
      ],
    }
    const fake = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const u = String(input)
      if (u.includes('openai.com')) {
        asked.push(String(init?.body))
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) } }] }))
      }
      return new Response('{}', { status: 404 })
    }) as typeof fetch
    vi.stubGlobal('fetch', fake)
    try {
      const { readShulPage } = await import('./shulPageRead')
      const listing = { id: 'bmc', name: 'Bais Medrash', details: {} } as unknown as Parameters<typeof readShulPage>[0]
      const category = { slug: 'shuls', detailFields: [] } as unknown as Parameters<typeof readShulPage>[1]
      const got = await readShulPage(listing, category, 'minyanim', { text: 'Friday, December 18:\nMincha: 4:21 PM\nSchedule: Week of December 20:\nMonday - Friday: 7:00 AM' } as Parameters<typeof readShulPage>[3], 'https://shul.example/schedule.pdf', {
        apiKey: 'test',
        where: { timezone: 'America/New_York', mapCenter: { lat: 40.6, lng: -73.7 } } as Parameters<typeof readShulPage>[5]['where'],
        now: Date.parse('2026-12-18T15:00:00Z'),
        fetchImpl: fake,
      })
      expect(asked.join('')).toContain('2026-12-26 (Sat')
      expect(got.read).toContain('Shacharis Wed Dec 23 7:00 AM')
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
