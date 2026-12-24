import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DirectoryResource } from '@/types'
import type { CategoryConfig } from './categories'
import type { Proposal } from './messageReader'

const m = vi.hoisted(() => ({
  claim: vi.fn(),
  finish: vi.fn(),
  read: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  notify: vi.fn(),
  left: vi.fn(),
  listings: vi.fn(),
  categories: vi.fn(),
  time: vi.fn(),
  withdraw: vi.fn(),
  pending: vi.fn(),
}))
vi.mock('./sentMessageStore', () => ({ claimRead: m.claim, finishRead: m.finish }))
vi.mock('./submissionStore', () => ({ listPendingSubmissions: m.pending, submitListingCreate: m.create, submitListingUpdate: m.update, submitListingDelete: m.remove, withdrawSubmissions: m.withdraw }))
vi.mock('./email', () => ({ sendSubmissionNotification: m.notify, sendPostLeftNotification: m.left }))
vi.mock('./resourceStore', () => ({ listApprovedResources: m.listings }))
vi.mock('./categoryStore', () => ({ listCategories: m.categories }))
vi.mock('./messageReadTime', () => ({ saveMessageReadTime: m.time }))
vi.mock('./serverError', () => ({ reportServerError: vi.fn() }))
vi.mock('./messageReader', async (orig) => ({ ...(await orig<typeof import('./messageReader')>()), readMessage: m.read }))

const { planFiling, readAndFile, BACKGROUND_EFFORT, MAX_ATTEMPTS } = await import('./messageFiling')

const ACME = '33333333-aaaa-4aaa-8aaa-000000000003'
const TJ = '22222222-aaaa-4aaa-8aaa-000000000002'
const grocery = { id: 'grocery', label: 'Grocery', detailFields: [{ key: 'm', label: 'Kosher items', type: 'tags' }] } as unknown as CategoryConfig
const food = { id: 'restaurant', label: 'Food', detailFields: [{ key: 'phone2', label: 'Other phone', type: 'text' }] } as unknown as CategoryConfig
const listing = (id: string, name: string, category: string, extra: Record<string, unknown> = {}) => ({ id, name, category, address: '1 Main St', anchorId: 'all', distance: 0, ...extra }) as DirectoryResource
const acme = listing(ACME, 'ACME Markets', 'grocery', { m: ['Chicken'] })
const tj = listing(TJ, 'Trader Joe’s', 'grocery', { m: [] })
const ctx = { byId: new Map([[ACME, acme], [TJ, tj]]), catById: new Map([['grocery', grocery], ['restaurant', food]]), canAdd: true, canEdit: true }
const q = { quote: 'x', checked: true }
const items = (listingId: string | null, extra: Partial<Extract<Proposal, { kind: 'items' }>> = {}): Proposal => ({
  kind: 'items',
  listingId,
  asWritten: 'Trader Joes',
  chain: false,
  ask: null,
  items: [{ name: 'Challah', availability: 'always', doubt: null }],
  note: null,
  ...q,
  ...extra,
})

describe('planFiling', () => {
  it('files a store’s new items as an edit to it, worked out from the listing', () => {
    const plan = planFiling([items(ACME)], ctx)
    expect(plan.left).toEqual([])
    expect(plan.filings).toHaveLength(1)
    expect(plan.filings[0]).toMatchObject({ op: 'update', listingId: ACME })
    expect(plan.filings[0].note).toContain('read by AI')
    expect(plan.filings[0].note).toContain('Challah')
  })

  it('never guesses which of several places a post means: that’s left for the admin', () => {
    const plan = planFiling([items(null, { ask: { question: 'Which one?', choices: [{ label: 'Arch St', listingId: ACME }, { label: 'Market St', listingId: TJ }] } })], ctx)
    expect(plan.filings).toEqual([])
    expect(plan.left).toEqual(['Which place? Arch St or Market St: “Trader Joes”'])
  })

  it('files nothing for items the store already has, and says nothing was read', () => {
    const plan = planFiling([items(ACME, { items: [{ name: 'Chicken', availability: 'always', doubt: null }] })], ctx)
    expect(plan.filings).toEqual([])
    expect(plan.left).toEqual(['Nothing to change was read from it.'])
  })

  it('files a new place in its category, saying what in the guide it may be', () => {
    const plan = planFiling(
      [{ kind: 'new_place', category: 'grocery', place: { name: 'Giant', kind: null, address: 'Columbus Blvd', phone: null, website: null, kosherCert: null, meatDairy: null, notes: null }, items: [], note: null, maybe: [ACME], ...q }],
      ctx,
    )
    expect(plan.filings[0]).toMatchObject({ op: 'create' })
    expect((plan.filings[0] as Extract<(typeof plan.filings)[0], { op: 'create' }>).submission.name).toBe('Giant')
    expect(plan.filings[0].note).toContain('It may already be in the guide as ACME Markets.')
  })

  it('leaves a new place when adding is off', () => {
    const plan = planFiling([{ kind: 'new_place', category: 'grocery', place: { name: 'Giant', kind: null, address: null, phone: null, website: null, kosherCert: null, meatDairy: null, notes: null }, items: [], note: null, maybe: [], ...q }], { ...ctx, canAdd: false })
    expect(plan.filings).toEqual([])
    expect(plan.left).toEqual(['A new place, not filed: “Giant”'])
  })

  it('hands a shul’s times to the week reader, and leaves a menu, a doubt and a non-update for the admin', () => {
    const plan = planFiling(
      [
        { kind: 'times', listingId: ACME, ...q },
        { kind: 'menu', listingId: ACME, asWritten: 'ACME', ask: null, url: 'https://acme.example/menu', ...q },
        { kind: 'ask_others', listingId: null, question: 'Is the bakery still under the Keystone-K?', ...q },
        { kind: 'not_update', note: 'A question about Shabbos' },
      ],
      ctx,
    )
    expect(plan.times).toEqual([ACME])
    expect(plan.left).toEqual([
      'A menu for ACME Markets: https://acme.example/menu. Read it from its Main dishes.',
      'Not sure: Is the bakery still under the Keystone-K?',
      'Not an update: A question about Shabbos',
    ])
  })
})

describe('planFiling: a removal (tracker 115)', () => {
  const remove = (listingId: string | null, extra: Partial<Extract<Proposal, { kind: 'remove' }>> = {}): Proposal => ({ kind: 'remove', listingId, asWritten: 'ACME', ask: null, note: 'Closed for good', quote: 'ACME closed for good', checked: true, ...extra })

  it('files a place the message says is gone as a removal, for an admin to approve', () => {
    const plan = planFiling([remove(ACME)], ctx)
    expect(plan.left).toEqual([])
    expect(plan.filings).toEqual([{ op: 'delete', listingId: ACME, note: expect.stringContaining('Closed for good') }])
    expect(plan.filings[0].note).toContain('“ACME closed for good”')
  })

  it('files a removal even where editing is off, as Ask to remove it does', () => {
    expect(planFiling([remove(ACME)], { ...ctx, canEdit: false }).filings).toHaveLength(1)
  })

  it('never guesses which place: left for the admin', () => {
    const plan = planFiling([remove(null, { ask: { question: 'Which?', choices: [{ label: 'Arch St', listingId: ACME }, { label: 'Market St', listingId: TJ }] } })], ctx)
    expect(plan.filings).toEqual([])
    expect(plan.left).toEqual(['Asks to remove: Which place? Arch St or Market St: “ACME”'])
  })

  it('files one removal for a place named twice', () => {
    expect(planFiling([remove(ACME), remove(ACME)], ctx).filings).toHaveLength(1)
  })
})

describe('readAndFile', () => {
  const community = { slug: 'philly', name: 'Philadelphia', timezone: 'America/New_York', ui: {} } as never
  const sent = { id: 'm1', community: 'philly', listingId: null as string | null, text: 'ACME has challah now', photoUrls: [], email: 'me@x.co', status: 'reading' as const, submissionIds: [], left: [], attempts: 0, createdAt: '', readAt: null, source: 'box' as const, sender: null }

  beforeEach(() => {
    vi.resetAllMocks()
    m.claim.mockResolvedValue(sent)
    m.listings.mockResolvedValue([acme, tj])
    m.categories.mockResolvedValue([grocery, food])
    m.update.mockResolvedValue({ id: 's1' })
    m.create.mockResolvedValue({ id: 's2' })
    m.notify.mockResolvedValue(undefined)
    m.left.mockResolvedValue(undefined)
    m.finish.mockResolvedValue(true)
    m.withdraw.mockResolvedValue([])
    m.pending.mockResolvedValue([])
    m.read.mockResolvedValue({ proposals: [items(ACME)], model: 'm', effort: BACKGROUND_EFFORT, ms: 1, usage: { input: 1, cachedInput: 0, output: 1 } })
  })

  it('reads at the higher thinking level, files with the post and the sender’s email, and records it', async () => {
    expect(await readAndFile(community, sent, { apiKey: 'k' })).toBe('filed')
    expect(m.read.mock.calls[0][2]).toMatchObject({ effort: 'high' })
    expect(m.update).toHaveBeenCalledWith('philly', ACME, expect.objectContaining({ source: { readBy: 'ai', from: 'a message', original: 'ACME has challah now' } }), expect.any(String), { email: 'me@x.co' })
    expect(m.finish).toHaveBeenCalledWith('m1', ['s1'], [])
    expect(m.notify).toHaveBeenCalledTimes(1)
    expect(m.left).not.toHaveBeenCalled()
  })

  it('withdraws what it filed and emails nobody when the post was taken back mid-read', async () => {
    m.finish.mockResolvedValue(false)
    expect(await readAndFile(community, sent, { apiKey: 'k' })).toBe('taken')
    expect(m.withdraw).toHaveBeenCalledWith('philly', ['s1'])
    expect(m.notify).not.toHaveBeenCalled()
    expect(m.left).not.toHaveBeenCalled()
  })

  // The user, Dec 24: "will anyone ever want to add a place themselves
  // rather than submit in their own words and we/the site does the rest?"
  describe('a new place fills itself in, as the admin’s does', () => {
    const giant = (extra: Record<string, unknown> = {}): Proposal =>
      ({ kind: 'new_place', category: 'grocery', place: { name: 'Giant', kind: null, address: 'Columbus Blvd', phone: null, website: null, kosherCert: null, meatDairy: null, notes: null, ...extra }, items: [{ name: 'Challah', availability: 'always', doubt: null }], note: null, maybe: [], ...q }) as Proposal
    const found = {
      name: 'Giant Food Stores',
      category: 'grocery',
      address: '1403 S Columbus Blvd, Philadelphia, PA',
      phone: '',
      details: { website: 'https://giant.example', placeId: 'g1' },
      source: { readBy: 'automatic', from: 'a name you gave' },
      draft: { given: 'Giant, Columbus Blvd', sources: { address: { from: 'google' }, website: { from: 'google' } }, look: [{ key: 'phone', label: 'Phone', why: 'Google has none', kind: 'blank' }, { key: 'm', label: 'Kosher items', why: 'Its site lists none', kind: 'blank' }] },
    }
    const drafter = (answer: unknown) => ({ draft: vi.fn(async () => answer), close: vi.fn(async () => {}) }) as never as NonNullable<Parameters<typeof readAndFile>[2]['drafter']> & { draft: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn> }

    it('files the draft: Google’s and its site’s facts, what the visitor said where the draft found none, and the visitor’s words as where it came from', async () => {
      m.read.mockResolvedValue({ proposals: [giant()], model: 'm', effort: BACKGROUND_EFFORT, ms: 1, usage: { input: 1, cachedInput: 0, output: 1 } })
      const d = drafter({ draft: found })
      expect(await readAndFile(community, sent, { apiKey: 'k', drafter: d })).toBe('filed')
      expect(d.draft).toHaveBeenCalledWith(expect.objectContaining({ place: { name: 'Giant', address: 'Columbus Blvd', website: undefined }, category: grocery, listed: expect.arrayContaining([expect.objectContaining({ id: ACME })]) }))
      const [, filed, note] = m.create.mock.calls[0]
      expect(filed).toMatchObject({ name: 'Giant Food Stores', address: '1403 S Columbus Blvd, Philadelphia, PA', submittedBy: { email: 'me@x.co' } })
      // The visitor's words, not the admin box's "a name you gave".
      expect(filed.source).toEqual({ readBy: 'ai', from: 'a message', original: 'ACME has challah now' })
      // What they said and the draft didn't find: kept, marked as theirs, and no longer a blank to look at.
      expect(filed.details).toMatchObject({ website: 'https://giant.example', m: ['Challah'] })
      expect(filed.draft.sources).toMatchObject({ address: { from: 'google' }, m: { from: 'sender' } })
      expect(filed.draft.look.map((l: { key: string }) => l.key)).toEqual(['phone'])
      expect(note).toContain('A new place')
      expect(d.close).toHaveBeenCalledTimes(1)
    })

    it('files the words as they were when the place can’t be found, or the readers aren’t set up', async () => {
      m.read.mockResolvedValue({ proposals: [giant()], model: 'm', effort: BACKGROUND_EFFORT, ms: 1, usage: { input: 1, cachedInput: 0, output: 1 } })
      for (const d of [drafter(null), null]) {
        m.create.mockClear()
        expect(await readAndFile(community, sent, { apiKey: 'k', drafter: d })).toBe('filed')
        const [, filed] = m.create.mock.calls[0]
        expect(filed).toMatchObject({ name: 'Giant', address: 'Columbus Blvd' })
        expect(filed.draft).toBeUndefined()
      }
    })

    it('says so when it’s in the guide or To do already, and still files what was sent', async () => {
      m.read.mockResolvedValue({ proposals: [giant()], model: 'm', effort: BACKGROUND_EFFORT, ms: 1, usage: { input: 1, cachedInput: 0, output: 1 } })
      expect(await readAndFile(community, sent, { apiKey: 'k', drafter: drafter({ already: 'Giant Food Stores', where: 'listed' }) })).toBe('filed')
      expect(m.create.mock.calls[0][2]).toContain('It looks to be in the guide already, as Giant Food Stores.')
    })

    it('drafts one new place a message, and asks for none when it names no new place', async () => {
      m.read.mockResolvedValue({ proposals: [giant(), giant({ name: 'Wegmans' })], model: 'm', effort: BACKGROUND_EFFORT, ms: 1, usage: { input: 1, cachedInput: 0, output: 1 } })
      const d = drafter({ draft: found })
      await readAndFile(community, sent, { apiKey: 'k', drafter: d })
      expect(d.draft).toHaveBeenCalledTimes(1)
      expect(m.create).toHaveBeenCalledTimes(2)
      expect(m.create.mock.calls[1][1]).toMatchObject({ name: 'Wegmans' })
      const none = drafter({ draft: found })
      m.read.mockResolvedValue({ proposals: [items(ACME)], model: 'm', effort: BACKGROUND_EFFORT, ms: 1, usage: { input: 1, cachedInput: 0, output: 1 } })
      await readAndFile(community, sent, { apiKey: 'k', drafter: none })
      expect(none.draft).not.toHaveBeenCalled()
      expect(m.pending).toHaveBeenCalledTimes(1)
    })
  })

  it('tells the reader which listing the box was opened from', async () => {
    m.claim.mockResolvedValue({ ...sent, listingId: ACME })
    await readAndFile(community, sent, { apiKey: 'k' })
    expect(m.read.mock.calls[0][2]).toMatchObject({ about: ACME })
  })

  it('reads nothing a second time once another read has taken it', async () => {
    m.claim.mockResolvedValue(null)
    expect(await readAndFile(community, sent, { apiKey: 'k' })).toBe('taken')
    expect(m.read).not.toHaveBeenCalled()
  })

  it('keeps a failed read for another try, then leaves it for the admin', async () => {
    m.read.mockRejectedValue(new Error('down'))
    expect(await readAndFile(community, sent, { apiKey: 'k' })).toBe('retry')
    expect(m.finish).not.toHaveBeenCalled()
    m.claim.mockResolvedValue({ ...sent, attempts: MAX_ATTEMPTS })
    expect(await readAndFile(community, { ...sent, attempts: MAX_ATTEMPTS - 1 }, { apiKey: 'k' })).toBe('left')
    expect(m.finish).toHaveBeenCalledWith('m1', [], ['The AI couldn’t read it.'])
    expect(m.left).toHaveBeenCalledWith('philly', { id: 'm1', text: 'ACME has challah now', photos: 0, left: ['The AI couldn’t read it.'] })
  })

  it('says what it left, beside what it filed', async () => {
    m.read.mockResolvedValue({ proposals: [items(ACME), { kind: 'ask_others', listingId: null, question: 'Which bakery?', ...q }], model: 'm', effort: 'high', ms: 1, usage: null })
    expect(await readAndFile(community, sent, { apiKey: 'k' })).toBe('left')
    expect(m.finish).toHaveBeenCalledWith('m1', ['s1'], ['Not sure: Which bakery?'])
  })

  it('files a removal with the sender and where it came from', async () => {
    m.remove.mockResolvedValue({ id: 's3' })
    m.read.mockResolvedValue({ proposals: [{ kind: 'remove', listingId: ACME, asWritten: 'ACME', ask: null, note: 'Closed for good', quote: 'photo', checked: false }], model: 'm', effort: 'high', ms: 1, usage: null })
    expect(await readAndFile(community, sent, { apiKey: 'k' })).toBe('filed')
    expect(m.remove).toHaveBeenCalledWith('philly', ACME, expect.stringContaining('Closed for good'), { email: 'me@x.co' }, { source: expect.objectContaining({ readBy: 'ai' }) })
    expect(m.finish).toHaveBeenCalledWith('m1', ['s3'], [])
  })

  // Tracker 103: a post left on To do used to reach it with no email.
  it('emails the admins about what it left, once, and the read stands if that email fails', async () => {
    m.read.mockResolvedValue({ proposals: [{ kind: 'ask_others', listingId: null, question: 'Which bakery?', ...q }], model: 'm', effort: 'high', ms: 1, usage: null })
    m.left.mockRejectedValue(new Error('Resend down'))
    expect(await readAndFile(community, sent, { apiKey: 'k' })).toBe('left')
    expect(m.left).toHaveBeenCalledTimes(1)
    expect(m.left).toHaveBeenCalledWith('philly', { id: 'm1', text: 'ACME has challah now', photos: 0, left: ['Not sure: Which bakery?'] })
  })
})

// Dec 7: an event a post announces goes to To do as a new event.
describe('planFiling: new events', () => {
  const page = { id: 'events', label: 'Events', hasAddress: true, capabilities: { add: true }, detailFields: [{ key: 'when', label: 'When', type: 'when' }, { key: 'host', label: 'Hosted by', type: 'host' }] } as unknown as CategoryConfig
  const events = { page, byId: ctx.byId, sentOn: '2026-12-07', today: '2026-12-07', onPage: [], pending: [], hostId: ACME, source: 'post:1' }
  const party = (name = 'Chanukah Party'): Proposal => ({ kind: 'new_event', listingId: null, event: { name, date: 'Sunday, December 13', start: null, end: null, address: null, about: null }, quote: 'Chanukah Party Sunday', checked: true })

  it('files it as a new event, hosted by the place the post was sent from', () => {
    const plan = planFiling([party()], { ...ctx, events })
    expect(plan.left).toEqual([])
    expect(plan.filings).toMatchObject([{ op: 'create', submission: { category: 'events', name: 'Chanukah Party', details: { when: { date: '2026-12-13' }, host: { id: ACME } } } }])
    expect(plan.filings[0].note).toContain('A new event')
    expect(plan.filings[0].note).toContain('“Chanukah Party Sunday”')
  })

  it('files one named twice once, beside the post’s other changes', () => {
    const plan = planFiling([party(), items(ACME), party('Chanukah party')], { ...ctx, events })
    expect(plan.filings.map((f) => f.op)).toEqual(['update', 'create'])
  })

  it('leaves it for the admin when the post can’t add, or there’s no events page', () => {
    expect(planFiling([party()], { ...ctx, canAdd: false, events }).left).toEqual(['An event, not filed: “Chanukah Party”'])
    expect(planFiling([party()], { ...ctx, events: null }).left).toEqual(['An event, not filed: “Chanukah Party”'])
    expect(planFiling([party()], { ...ctx, events: { ...events, page: { ...page, capabilities: { add: false } } as unknown as CategoryConfig } }).filings).toEqual([])
  })
})
