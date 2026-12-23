// The hours reader's notes come from the page's own lines (sectionNotes.ts),
// not from the sentences the any-field reading happened to write (Dec 22).
import { describe, expect, it } from 'vitest'
import { readPageFor } from './listingPageRun'
import { pageReadsFor } from './listingPageWatch'
import type { CategoryConfig } from './categories'
import type { DirectoryResource } from '@/types'

const category = {
  id: 'mikvah',
  label: 'Mikvah',
  detailFields: [
    { key: 'menTevillah', type: 'boolean', label: "Men's Tevillah", filterLabel: "Men's" },
    { key: 'menHours', type: 'hours', label: "Men's Hours", audienceKey: 'menTevillah' },
    { key: 'menNotes', type: 'textarea', label: "Men's Notes", audienceKey: 'menTevillah' },
    { key: 'womenTevillah', type: 'boolean', label: "Women's Tevillah", filterLabel: "Women's" },
    { key: 'womenHours', type: 'hours', label: "Women's Hours", audienceKey: 'womenTevillah' },
    { key: 'womenApptNotes', type: 'textarea', label: 'Appointment Notes (Women)', audienceKey: 'womenTevillah' },
  ],
} as unknown as CategoryConfig

const page = ['Men’s Mikveh', 'Friday/Eve of Holidays: 6:00 am until 1 hour before Shabbat begins', 'To Access the Mikveh, scan the QR code or go to https://guest.example', 'Keep the front door closed at all times'].join('\n')

/** The any-field reading writes a note of its own choosing; the notes
 *  reading, asked twice, chooses lines. */
function reader(written: string, chosen: number[][]) {
  const left = [...chosen]
  return (async (_url: RequestInfo | URL, init?: RequestInit) => {
    const system = JSON.parse(String(init?.body)).messages[0].content as string
    // The hours reading (sectionHours.ts) finds no weekly hours here.
    if (system.includes('when that section is open')) return new Response(JSON.stringify({ choices: [{ message: { content: '{"menHours":[],"womenHours":[]}' } }] }))
    const content = system.includes('numbered lines')
      ? { notes: [{ section: 'menNotes', lines: left.shift() ?? [] }] }
      : { proposals: [{ kind: 'fields', store: { listing_id: 'm1', listing_name: 'Mikveh', as_written: 'Mikveh', scope: 'branch', ask_sender: null }, changes: [{ field: 'menNotes', value: written }], quote: 'q', note: null }] }
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }] }))
  }) as unknown as typeof fetch
}

const listing = { id: 'm1', category: 'mikvah', name: 'Mikveh', address: '1 Main St', anchorId: 'all', distance: 0, menTevillah: true } as unknown as DirectoryResource
const opts = { apiKey: 'k', communityName: 'Town', where: { timezone: 'America/New_York', mapCenter: { lat: 0, lng: 0 } } as never }

describe('a mikvah page’s notes', () => {
  const reads = pageReadsFor(category)!
  const whole = 'Friday/Eve of Holidays: 6:00 am until 1 hour before Shabbat begins To Access the Mikveh, scan the QR code or go to https://guest.example Keep the front door closed at all times'

  it('are the same whichever sentences each reading chose', async () => {
    const one = await readPageFor(listing, category, reads, { text: page, url: 'https://m.example/' } as never, { ...opts, fetchImpl: reader('Friday only.', [[2], [2, 3, 4], [3, 4], [2, 3], [2, 4]]) })
    const two = await readPageFor(listing, category, reads, { text: page, url: 'https://m.example/' } as never, { ...opts, fetchImpl: reader('Scan the QR code.', [[3, 4], [2], [2, 3, 4], [4, 2], [3, 2]]) })
    expect(one.read).toEqual([`Men's Notes: ${whole.length > 120 ? `${whole.slice(0, 119)}…` : whole}`])
    expect(two.read).toEqual(one.read)
    expect(one.proposal?.submission).toEqual(two.proposal?.submission)
  })

  it('keep the reading’s own note when the notes reading fails', async () => {
    const failing = (async (_u: RequestInfo | URL, init?: RequestInit) => {
      const system = JSON.parse(String(init?.body)).messages[0].content as string
      if (system.includes('numbered lines')) return new Response('nope', { status: 500 })
      return reader('By appointment.', [])(_u, init)
    }) as unknown as typeof fetch
    const r = await readPageFor(listing, category, reads, { text: page, url: 'https://m.example/' } as never, { ...opts, fetchImpl: failing })
    expect(r.read).toEqual(["Men's Notes: By appointment."])
  })

  // Dec 22: weekly hours are read from the page's lines (sectionHours.ts).
  describe('and its hours', () => {
    const hoursPage = ['Men’s Mikveh', 'Weekdays 5:30 am – 10:00 am', 'Friday: 6:00 am until 1 hour before Shabbat begins'].join('\n')
    const entries = { menHours: [{ line: 2, days: ['mon', 'tue', 'wed', 'thu', 'fri'], open: '05:30', close: '10:00' }, { line: 3, days: ['fri'], open: null, close: null }], womenHours: [] }
    const asked: string[] = []
    const ai = (async (_u: RequestInfo | URL, init?: RequestInit) => {
      const system = JSON.parse(String(init?.body)).messages[0].content as string
      const which = system.includes('when that section is open') ? 'hours' : system.includes('numbered lines') ? 'notes' : 'any-field'
      asked.push(which)
      const content = which === 'hours' ? entries : which === 'notes' ? { notes: [] } : { proposals: [{ kind: 'fields', store: { listing_id: 'm1', listing_name: 'Mikveh', as_written: 'Mikveh', scope: 'branch', ask_sender: null }, changes: [{ field: 'menHours', days: ['mon', 'tue', 'wed', 'thu', 'fri'], open: '05:30', close: '10:00', closed: false, when: 'every_week' }], quote: 'q', note: null }] }
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }] }))
    }) as unknown as typeof fetch

    it('come from the page’s own lines, a day keeping its own line’s hours, and the any-field reader isn’t asked', async () => {
      asked.length = 0
      const r = await readPageFor(listing, category, reads, { text: hoursPage, url: 'https://m.example/' } as never, { ...opts, fetchImpl: ai })
      expect(r.read).toEqual(["Men's Hours, Mon–Thu: 5:30 AM–10:00 AM"])
      expect(asked).not.toContain('any-field')
    })

    it('are read the old way for a page with no words (a PDF)', async () => {
      asked.length = 0
      const r = await readPageFor(listing, category, reads, { text: null, pdf: 'JVBERi0=', url: 'https://m.example/hours.pdf' } as never, { ...opts, fetchImpl: ai })
      expect(asked).toEqual(['any-field'])
      expect(r.read).toEqual(["Men's Hours, Mon–Fri: 5:30 AM–10:00 AM"])
    })
  })
})
