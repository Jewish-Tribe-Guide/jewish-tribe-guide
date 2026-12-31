import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeCategory } from '@/test/providerFixtures'

const m = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn(), update: vi.fn(), sections: vi.fn(), createSection: vi.fn(), updateSection: vi.fn() }))
vi.mock('./categoryStore', () => ({ listCategoriesUncached: m.list, createCategory: m.create, updateCategory: m.update }))
vi.mock('./communityStore', () => ({ getDefaultCommunity: async () => ({ slug: 'first' }) }))
vi.mock('./homeSectionStore', () => ({ listHomeSectionsUncached: m.sections, createHomeSection: m.createSection, updateHomeSection: m.updateSection }))
const { choosePage, listPageChoices } = await import('./communityPages')

const page = (id: string, over = {}) => makeCategory({ id, label: id, pluralLabel: id, ...over })
const cert = { key: 'kosherCert', label: 'Kosher Certification', type: 'select' as const, options: [{ value: 'Their Vaad', label: 'Their Vaad' }] }

beforeEach(() => {
  vi.resetAllMocks()
  m.list.mockImplementation(async (c: string) =>
    c === 'first' ? [page('Synagogues'), page('Hotels'), page('Food', { detailFields: [cert], externalLink: { label: 'x', url: 'https://x.example' } }), page('Draft', { active: false })] : [page('Synagogues'), page('Eruv', { active: false })],
  )
  m.create.mockImplementation(async (_c: string, i: { id: string }) => page(i.id))
  m.sections.mockImplementation(async (c: string) => [{ id: 's', kind: 'section', title: 'Visiting', cardIds: c === 'first' ? ['Hotels'] : ['Synagogues'] }])
})

describe('choosing categories', () => {
  it('its own first when on, then the ready-made ones it hasn’t got, each once', async () => {
    expect((await listPageChoices('new')).map((c) => [c.id, c.on])).toEqual([['Synagogues', true], ['Eruv', false], ['Food', false], ['Hotels', false]])
  })
  it('one it hasn’t got is copied, with a tile where the first community has it', async () => {
    expect(await choosePage('new', 'Hotels', true)).toBe(true)
    expect(m.create).toHaveBeenCalledWith('new', expect.objectContaining({ id: 'Hotels', active: true }))
    expect(m.updateSection).toHaveBeenCalledWith('new', 's', { cardIds: ['Synagogues', 'Hotels'] })
  })
  it('another city’s certifiers don’t come with it', async () => {
    await choosePage('new', 'Food', true)
    expect(m.create.mock.calls[0][1].fields[0].options).toEqual([])
  })
  it('its own is only shown or hidden, never copied or deleted', async () => {
    await choosePage('new', 'Synagogues', false)
    expect(m.update).toHaveBeenCalledWith('new', 'Synagogues', { active: false })
    expect(m.create).not.toHaveBeenCalled()
  })
  it('there is no such category', async () => {
    expect(await choosePage('new', 'Draft', true)).toBe(false)
  })
})
