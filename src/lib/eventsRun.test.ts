import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeCategory } from '@/test/providerFixtures'

const m = vi.hoisted(() => ({
  listCategoriesUncached: vi.fn(),
  submitListingCreate: vi.fn(),
  submitListingDelete: vi.fn(),
  readAll: vi.fn(),
  listResourcesForAdmin: vi.fn(),
}))
vi.mock('@/lib/categoryStore', () => ({ listCategoriesUncached: m.listCategoriesUncached }))
vi.mock('@/lib/communityStore', () => ({ readCommunity: async () => ({ timezone: 'America/New_York' }) }))
vi.mock('@/lib/resourceStore', () => ({ listResourcesForAdmin: m.listResourcesForAdmin }))
vi.mock('@/lib/readAll', () => ({ readAll: m.readAll }))
vi.mock('@/lib/supabase/admin', () => ({ getAdminClient: () => ({}) }))
vi.mock('@/lib/submissionStore', () => ({
  submitListingCreate: m.submitListingCreate,
  submitListingDelete: m.submitListingDelete,
  submitListingUpdate: vi.fn(),
  replacePendingSuggestion: vi.fn(),
}))

import { previewEventsSource, readEventsSource, runEventsSource } from './eventsRun'
import { pageTextHash } from './eventsPageReader'
import { htmlToText } from './menuReader'

const NOW = Date.parse('2026-12-08T15:00:00Z')
const URL_ = 'https://theweitzman.org/eventcalendar/'
const events = makeCategory({ id: 'events', label: 'Events', detailFields: [{ key: 'when', label: 'When', type: 'when' }] })

// The Weitzman's events page as a browser draws it: words, no feed, no data.
const PAGE = `<html><head><title>Events | The Weitzman</title></head><body><main>
<h2>Upcoming</h2>
<div><p>Wednesday, Dec. 9</p><p>Offsite</p><h3>Latkes + Vodkas: The Hebrew Hammer</h3></div>
<div><p>Sunday, Dec. 13</p><p>Live at The Weitzman</p><h3>Second Sunday | FREE Community Day</h3></div>
${'<p>Plan your visit to the museum, open Wednesday through Sunday.</p>'.repeat(8)}
</main></body></html>`

const html = (body: string, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/html' } })
/** The page, and the AI answering with `events`. */
function site(page: string | null, events: unknown[], ai: { calls: number } = { calls: 0 }): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const u = String(input)
    if (u.includes('api.openai.com')) {
      ai.calls++
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ events }) } }] }), { status: 200 })
    }
    return page === null ? html('Forbidden', 403) : html(page)
  }) as typeof fetch
}
const READ = [
  { name: 'Latkes + Vodkas: The Hebrew Hammer', date: 'Wednesday, Dec. 9', start: '7pm', end: null },
  { name: 'Second Sunday | FREE Community Day', date: 'Sunday, Dec. 13', start: null, end: null },
]

beforeEach(() => {
  vi.clearAllMocks()
  m.listCategoriesUncached.mockResolvedValue([events])
  m.readAll.mockResolvedValue({ data: [], error: null })
  m.listResourcesForAdmin.mockResolvedValue([])
})

describe('an events page of words (Dec 8)', () => {
  it('files each event the AI reads off it, with the day our code read', async () => {
    const ai = { calls: 0 }
    const out = await runEventsSource('philly', { url: URL_, label: 'The Weitzman' }, { now: NOW, fetchImpl: site(PAGE, READ, ai), apiKey: 'k', renderer: null })
    expect(ai.calls).toBe(1)
    expect(out).toMatchObject({ ok: true, filed: 2, pageHash: expect.any(String) })
    const filed = m.submitListingCreate.mock.calls.map(([, s]) => [s.name, s.details.when])
    expect(filed).toEqual([
      ['Latkes + Vodkas: The Hebrew Hammer', { date: '2026-12-09', start: '19:00' }],
      ['Second Sunday | FREE Community Day', { date: '2026-12-13' }],
    ])
    expect(m.submitListingCreate.mock.calls[0][1].source.from).toBe('The Weitzman’s events page')
  })

  it('reads it again only when its words changed', async () => {
    const hash = pageTextHash(htmlToText(PAGE))
    const ai = { calls: 0 }
    const out = await runEventsSource('philly', { url: URL_, label: 'The Weitzman' }, { now: NOW, fetchImpl: site(PAGE, READ, ai), apiKey: 'k', renderer: null, pageHash: hash })
    expect(out).toEqual({ ok: true, filed: 0, pageHash: hash })
    expect(ai.calls).toBe(0)
    // Check now reads it anyway.
    await runEventsSource('philly', { url: URL_, label: 'The Weitzman' }, { now: NOW, fetchImpl: site(PAGE, READ, ai), apiKey: 'k', renderer: null, pageHash: hash, full: true })
    expect(ai.calls).toBe(1)
  })

  it('waits for a night with an AI read left', async () => {
    const budget = { aiReads: 0 }
    const out = await runEventsSource('philly', { url: URL_, label: 'The Weitzman' }, { now: NOW, fetchImpl: site(PAGE, READ), apiKey: 'k', renderer: null, budget })
    expect(out).toEqual({ ok: true, filed: 0, skipped: true })
    expect(m.submitListingCreate).not.toHaveBeenCalled()
  })

  it('never takes an event the AI left out as gone', async () => {
    m.readAll.mockResolvedValue({
      data: [{ id: 's1', operation: 'create', status: 'approved', target_id: 'e1', payload: { event: { source: URL_, title: 'Klezmer Night', when: { date: '2026-12-10' } } } }],
      error: null,
    })
    m.listResourcesForAdmin.mockResolvedValue([{ id: 'e1', name: 'Klezmer Night', category: 'events', status: 'approved', address: '', details: { when: { date: '2026-12-10' } } }])
    await runEventsSource('philly', { url: URL_, label: 'The Weitzman' }, { now: NOW, fetchImpl: site(PAGE, READ), apiKey: 'k', renderer: null })
    expect(m.submitListingDelete).not.toHaveBeenCalled()
  })

  it('draws a page that turns the reader away, as the Weitzman’s does', async () => {
    const render = vi.fn(async (url: string) => ({ url, body: PAGE }))
    const read = await readEventsSource(URL_, { timezone: 'America/New_York', today: '2026-12-08', fetchImpl: site(null, []), render })
    expect(render).toHaveBeenCalledOnce()
    expect(read).toMatchObject({ ok: true, title: expect.stringContaining('Weitzman'), kind: null, text: expect.stringContaining('Dec. 9') })
  })

  it('draws a page whose events load after it does', async () => {
    const render = vi.fn(async (url: string) => ({ url, body: PAGE }))
    const read = await readEventsSource(URL_, { timezone: 'America/New_York', today: '2026-12-08', fetchImpl: site('<html><body><div id="root"></div></body></html>', []), render })
    expect(render).toHaveBeenCalledOnce()
    expect(read).toMatchObject({ ok: true, text: expect.stringContaining('Hebrew Hammer') })
  })

  it('asks the AI nothing about a page with no dates on it', async () => {
    const ai = { calls: 0 }
    const out = await runEventsSource('philly', { url: 'https://x.org/about', label: 'X' }, { now: NOW, fetchImpl: site('<html><body><p>About us. We are a shul.</p></body></html>', READ, ai), apiKey: 'k', renderer: null })
    expect(ai.calls).toBe(0)
    expect(out).toMatchObject({ ok: true, filed: 0 })
  })

  it('counts what it would send in Add a source', async () => {
    const read = await previewEventsSource('philly', URL_, site(PAGE, READ), NOW, { apiKey: 'k', renderer: null })
    expect(read).toEqual({ ok: true, title: expect.stringContaining('Weitzman'), kind: 'events page', found: 2, url: URL_ })
  })
})
