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
  it('starts an empty community with Candle Lighting on, and nothing else', async () => {
    mockList.mockResolvedValue([])
    await addMissingSiteScreens('baltimore')
    expect(mockCreate.mock.calls.map(([c, input]) => [c, input.kind, input.active])).toEqual([
      ['baltimore', 'zmanim', undefined],
    ])
  })

  // A singleton's second row is refused by the database, which would fail
  // creating a community cloned from one that has them.
  it('adds only what a clone didn’t bring, leaving a hidden one hidden', async () => {
    mockList.mockResolvedValue([{ kind: 'zmanim', active: false }, { kind: 'listing' }])
    await addMissingSiteScreens('baltimore')
    expect(mockCreate.mock.calls).toEqual([])
  })
})
