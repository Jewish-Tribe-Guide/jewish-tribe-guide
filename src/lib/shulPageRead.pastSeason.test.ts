import { describe, expect, it, vi } from 'vitest'

// A made-up season sheet from years ago, still on a shul's site: its
// heading says what it is for, so it isn't read, and the AI isn't asked.
describe('readShulPage of a past season’s page', () => {
  const run = async (text: string) => {
    const asked = vi.fn()
    const fake = (async (input: RequestInfo | URL) => {
      if (String(input).includes('openai.com')) {
        asked()
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ kind: 'schedule', complete: true, times: [{ tefillah: 'shacharis', days: ['mon', 'thu'], time: '6:40', quote: 'Mon., Thu. 6:40' }] }) } }] }))
      }
      return new Response('{}', { status: 404 })
    }) as typeof fetch
    vi.stubGlobal('fetch', fake)
    try {
      const { readShulPage } = await import('./shulPageRead')
      const listing = { id: 'made-up', name: 'Made-up Shul', details: {} } as unknown as Parameters<typeof readShulPage>[0]
      const category = { slug: 'shuls', detailFields: [] } as unknown as Parameters<typeof readShulPage>[1]
      const got = await readShulPage(listing, category, 'minyanim', { text } as Parameters<typeof readShulPage>[3], 'https://shul.example/times-2', {
        apiKey: 'test',
        where: { timezone: 'America/New_York', mapCenter: { lat: 40.6, lng: -73.7 } } as Parameters<typeof readShulPage>[5]['where'],
        now: Date.parse('2026-12-23T15:00:00Z'),
        fetchImpl: fake,
      })
      return { got, asked: asked.mock.calls.length }
    } finally {
      vi.unstubAllGlobals()
    }
  }

  it('reads nothing from it, says why, and doesn’t ask the AI', async () => {
    const { got, asked } = await run('Congregation Made-up Shabbos Times Nov. 19, 2021 – Jan 6, 2022\nMorning Services\nMon., Thu. 6:40')
    expect(got.read).toEqual([])
    expect(got.proposal).toBeNull()
    expect(got.note).toBe('Not read: this page is an old schedule, for Nov. 19, 2021 – Jan 6, 2022.')
    expect(asked).toBe(0)
  })

  it('reads this season’s page as ever', async () => {
    const { got, asked } = await run('Congregation Made-up Shabbos Times Nov. 20, 2026 – Jan 8, 2027\nMorning Services\nMon., Thu. 6:40')
    expect(asked).toBeGreaterThan(0)
    expect(got.read.join('\n')).toMatch(/Shacharis Mon, Thu 6:40/)
  })
})
