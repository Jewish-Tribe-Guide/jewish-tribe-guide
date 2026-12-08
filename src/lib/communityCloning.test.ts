import { afterEach, describe, expect, it, vi } from 'vitest'

const mockFrom = vi.hoisted(() => vi.fn())
vi.mock('./supabase/admin', () => ({
  getAdminClient: () => ({ from: mockFrom }),
}))

const mockList = vi.hoisted(() => vi.fn())
const mockCreate = vi.hoisted(() => vi.fn())
vi.mock('./categoryStore', () => ({ listCategoriesUncached: mockList, createCategory: mockCreate }))

const { addMissingSiteScreens } = await import('./communityCloning')

afterEach(() => {
  mockFrom.mockReset()
})

describe('addMissingSiteScreens', () => {
  afterEach(() => {
    mockList.mockReset()
    mockCreate.mockReset()
  })

  // Since Nov 30 Candle Lighting is the one page of its own: the Map is the
  // site's screen with no row, and an Eruv is a page of places an admin adds.
  // Since Dec 5 every community also has an Events page, hidden.
  it('starts an empty community with Candle Lighting on and Events hidden, and nothing else', async () => {
    mockList.mockResolvedValue([])
    await addMissingSiteScreens('baltimore')
    expect(mockCreate.mock.calls.map(([c, input]) => [c, input.kind, input.id, input.active])).toEqual([
      ['baltimore', 'zmanim', undefined, undefined],
      ['baltimore', undefined, 'events', false],
    ])
    const events = mockCreate.mock.calls[1][1]
    expect(events.fields.map((f: { type: string }) => f.type)).toEqual(['when', 'host', 'textarea', 'url'])
    expect(events.icon).toBe('calendar')
  })

  it('adds no Events page where a page already has a When field', async () => {
    mockList.mockResolvedValue([{ kind: 'zmanim' }, { id: 'shiurim', kind: 'listing', detailFields: [{ type: 'when' }] }])
    await addMissingSiteScreens('baltimore')
    expect(mockCreate.mock.calls).toEqual([])
  })

  it('leaves a page already called "events" its address', async () => {
    mockList.mockResolvedValue([{ kind: 'zmanim' }, { id: 'events', kind: 'listing', detailFields: [] }])
    await addMissingSiteScreens('baltimore')
    expect(mockCreate.mock.calls).toHaveLength(1)
    expect(mockCreate.mock.calls[0][1].id).toBeUndefined()
    expect(mockCreate.mock.calls[0][1].label).toBe('Event')
  })

  // A singleton's second row is refused by the database, which would fail
  // creating a community cloned from one that has them.
  it('adds only what a clone didn’t bring, leaving a hidden one hidden', async () => {
    mockList.mockResolvedValue([{ kind: 'zmanim', active: false }, { kind: 'listing', active: false, detailFields: [{ type: 'when' }] }])
    await addMissingSiteScreens('baltimore')
    expect(mockCreate.mock.calls).toEqual([])
  })
})
