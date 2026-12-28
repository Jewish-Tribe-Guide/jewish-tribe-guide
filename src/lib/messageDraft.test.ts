import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CategoryConfig } from './categories'

const m = vi.hoisted(() => ({ find: vi.fn(), fill: vi.fn(), unread: vi.fn(), report: vi.fn() }))
vi.mock('./placeDraftRun', () => ({ findGiven: m.find, fillDraft: m.fill, draftReach: vi.fn() }))
vi.mock('./placeDraftParts', () => ({ fillDraftUnread: m.unread }))
vi.mock('./serverError', () => ({ reportServerError: m.report }))
vi.mock('./googlePlaces', () => ({ canAskGoogle: () => false }))

const { drafterWith, givenFor, messageDrafter } = await import('./messageDraft')

const community = { slug: 'x', name: 'Testville', timezone: 'America/New_York' } as never
const page = { id: 'grocery', label: 'Grocery', detailFields: [] } as unknown as CategoryConfig
const ask = { place: { name: 'Corner Market', address: '5 Oak St' }, category: page, categories: [page], listed: [], waiting: [] }
const found = { name: 'Corner Market', category: page }
const draft = { name: 'Corner Market', draft: { given: 'Corner Market, 5 Oak St', sources: {}, look: [] } }
const reach = {} as never

beforeEach(() => vi.resetAllMocks())

describe('what a visitor’s new place is looked up by', () => {
  it('its website when the message gave one, else its name with its street', () => {
    expect(givenFor({ name: 'Corner Market', address: '5 Oak St', website: 'cornermarket.example' })).toBe('cornermarket.example')
    expect(givenFor({ name: 'Corner Market', address: '5 Oak St' })).toBe('Corner Market, 5 Oak St')
    expect(givenFor({ name: 'Corner Market' })).toBe('Corner Market')
    // Words in the website's place aren't an address to open.
    expect(givenFor({ name: 'Corner Market', website: 'on Instagram' })).toBe('Corner Market')
  })
})

describe('drafting it', () => {
  it('finds it on the page the read put it on, as one place, and fills it in', async () => {
    m.find.mockResolvedValue({ ok: true, found })
    m.fill.mockResolvedValue(draft)
    expect(await drafterWith(community, reach)(ask)).toEqual({ draft })
    expect(m.find).toHaveBeenCalledWith('Corner Market, 5 Oak St', expect.objectContaining({ page: 'grocery', onePlace: true, listed: [], waiting: [] }), reach)
  })

  it('says where it already is, in the guide or waiting in To do', async () => {
    m.find.mockResolvedValue({ ok: false, why: 'listed', name: 'Corner Market', id: '1' })
    expect(await drafterWith(community, reach)(ask)).toEqual({ already: 'Corner Market', where: 'listed' })
    m.find.mockResolvedValue({ ok: false, why: 'waiting', name: 'Corner Market', id: '2' })
    expect(await drafterWith(community, reach)(ask)).toEqual({ already: 'Corner Market', where: 'waiting' })
    expect(m.fill).not.toHaveBeenCalled()
  })

  it('is no draft when it can’t be found, or the finding fails: the words are filed', async () => {
    m.find.mockResolvedValue({ ok: false, why: 'not-found', name: 'Corner Market' })
    expect(await drafterWith(community, reach)(ask)).toBeNull()
    m.find.mockRejectedValue(new Error('Google is down'))
    expect(await drafterWith(community, reach)(ask)).toBeNull()
    expect(m.report).toHaveBeenCalled()
  })

  it('files what Google gave alone when the reading runs past its time, or fails', async () => {
    m.find.mockResolvedValue({ ok: true, found })
    m.unread.mockResolvedValue({ ...draft, name: 'From Google alone' })
    m.fill.mockReturnValue(new Promise(() => {}))
    expect(await drafterWith(community, reach, 5)(ask)).toMatchObject({ draft: { name: 'From Google alone' } })
    m.fill.mockRejectedValue(new Error('the reader broke'))
    expect(await drafterWith(community, reach)(ask)).toMatchObject({ draft: { name: 'From Google alone' } })
  })

  it('has no drafter where the readers aren’t set up', () => {
    expect(messageDrafter(community, 'k')).toBeNull()
  })
})
