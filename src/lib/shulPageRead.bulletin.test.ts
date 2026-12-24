import { describe, expect, it, vi } from 'vitest'

// A made-up bulletin, shaped as shuls write them: written for Dec 18–19,
// read on the 23rd. The page reader reads a PDF whole and then again in
// pieces; the pieces, read from today, gave the week after back (the
// exam, Dec 23). Both readings are of the bulletin's own week.
const bulletin = `Bais Example  Parshas Vayigash  December 18 - 19 ’26\nShabbos Z’manim\nShacharis 8:30 am\nTefilos Next Week\nShacharis:\nSunday 8:00 am\nMonday & Thursday 6:45 am\n${'Announcements and thanks to our sponsors this week. '.repeat(6)}`

vi.mock('./pdfWords', async (real) => ({ ...(await real<typeof import('./pdfWords')>()), pdfWords: async () => bulletin }))
vi.mock('./calendarRows', async (real) => ({ ...(await real<typeof import('./calendarRows')>()), drawPdfPage: async () => Buffer.from('png'), weekPictures: async () => null }))
vi.mock('./pagePieces', async (real) => ({ ...(await real<typeof import('./pagePieces')>()), pagePieces: async () => [Buffer.from('piece')] }))

describe('readShulPage of last week’s bulletin', () => {
  it('reads it and its pieces from its own date, and gives nothing past the Shabbos after', async () => {
    const asked: string[] = []
    const answer = {
      kind: 'week',
      times: [
        { tefillah: 'shacharis', date: '2026-12-24', time: '6:45 AM', quote: 'Monday & Thursday 6:45 am' },
        { tefillah: 'shacharis', date: '2026-12-26', time: '8:30 AM', quote: 'Shacharis 8:30 am' },
        { tefillah: 'shacharis', date: '2026-12-27', time: '8:00 AM', quote: 'Sunday 8:00 am' },
        { tefillah: 'shacharis', date: '2026-12-28', time: '6:45 AM', quote: 'Monday & Thursday 6:45 am' },
      ],
    }
    const fake = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('openai.com')) {
        asked.push(String(init?.body))
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) } }] }))
      }
      return new Response('{}', { status: 404 })
    }) as typeof fetch
    vi.stubGlobal('fetch', fake)
    try {
      const { readShulPage } = await import('./shulPageRead')
      const listing = { id: 'be', name: 'Bais Example', details: {} } as unknown as Parameters<typeof readShulPage>[0]
      const category = { slug: 'shuls', detailFields: [] } as unknown as Parameters<typeof readShulPage>[1]
      const got = await readShulPage(listing, category, 'minyanim', { text: null, pdf: Buffer.from('%PDF').toString('base64') } as Parameters<typeof readShulPage>[3], 'https://shul.example/bulletin.pdf', {
        apiKey: 'test',
        where: { timezone: 'America/New_York', mapCenter: { lat: 40.6, lng: -73.7 } } as Parameters<typeof readShulPage>[5]['where'],
        now: Date.parse('2026-12-23T15:00:00Z'),
        fetchImpl: fake,
      })
      // The whole reading and every piece's were asked as of the day it was sent.
      expect(asked.length).toBeGreaterThan(1)
      for (const a of asked) expect(a).toContain('sent on 2026-12-18')
      expect(got.read).toContain('Shacharis Thu Dec 24 6:45 AM')
      expect(got.read).toContain('Shacharis Sat Dec 26 8:30 AM')
      expect(got.read.join('\n')).not.toMatch(/Dec 27|Dec 28/)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
