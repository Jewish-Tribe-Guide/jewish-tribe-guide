import { describe, expect, it, vi } from 'vitest'
import type { CategoryConfig } from './categories'
import { listPageChoices, readListOf, readListPages } from './listOf'
import { LIST_PROMPT, listPrompt, readPlaceList } from './placeListRead'

// Made-up places and pages throughout.
const says = (...answers: unknown[]) => {
  const asked: string[] = []
  const fetchImpl = vi.fn(async (_u: unknown, init?: RequestInit) => {
    asked.push(String(init?.body))
    return Response.json({ choices: [{ message: { content: JSON.stringify(answers[Math.min(asked.length, answers.length) - 1]) } }] })
  }) as unknown as typeof fetch
  return { opts: { apiKey: 'k', fetchImpl }, asked }
}

describe('what a list is of', () => {
  it('is one of the two, or not known', async () => {
    expect(await readListOf('words', says({ is: 'kosher' }).opts)).toBe('kosher')
    expect(await readListOf('words', says({ is: 'places' }).opts)).toBe('places')
    expect(await readListOf('words', says({ is: 'a menu' }).opts)).toBeNull()
  })
})

describe('the page each place is for', () => {
  const pages = [{ id: 'shuls', label: 'Shul', pluralLabel: 'Shuls' }, { id: 'baths', label: 'Mikvah', pluralLabel: 'Mikvahs' }]
  it('is one of the guide’s own, or none', async () => {
    const places = [{ name: 'Beth Elm' }, { name: 'Elm Mikvah' }, { name: 'Elm Council office' }, { name: 'Unanswered' }, { name: 'Made up' }]
    expect(await readListPages('Elmtown', places, pages, says({ pages: { 1: 1, 2: 2, 3: 0, 5: 9 } }).opts)).toEqual(['shuls', 'baths', null, null, null])
  })
  it('keeps each place’s answer when a long list is asked about in parts', async () => {
    const places = Array.from({ length: 51 }, (_, i) => ({ name: `Place ${i}` }))
    const got = await readListPages('Elmtown', places, pages, says({ pages: { 1: 1 } }, { pages: { 1: 2 } }).opts)
    expect([got.length, got[0], got[50]]).toEqual([51, 'shuls', 'baths'])
  })
  it('is never a hidden page, the page of events or the zmanim', () => {
    const c = (id: string, over: object = {}) => ({ id, kind: 'listing', detailFields: [], ...over }) as unknown as CategoryConfig
    expect(listPageChoices([c('shuls'), c('hidden', { active: false }), c('zmanim', { kind: 'zmanim' }), c('events', { detailFields: [{ key: 'w', type: 'when', label: 'When' }] }), c('cemetery', { hasAddress: false })]).map((x) => x.id)).toEqual(['shuls', 'cemetery'])
  })
})

describe('the one reader, told what the list is', () => {
  it('is asked the same of both but for that', () => {
    expect(listPrompt('kosher')).toBe(LIST_PROMPT)
    expect(listPrompt('places')).not.toBe(LIST_PROMPT)
    expect(listPrompt('places').split('\n').slice(1)).toEqual(LIST_PROMPT.split('\n').slice(1))
  })
  it('keeps a school a certifier’s list would leave out as not somewhere to eat', async () => {
    const row = { name: 'Elm Day School', own_people_only: true }
    const read = (of: 'kosher' | 'places') => readPlaceList('Elm', 'https://elm.example', 'Elm Day School', { ...says({ places: [row] }).opts, of })
    expect((await read('kosher')).places).toEqual([])
    expect((await read('places')).places.map((p) => p.name)).toEqual(['Elm Day School'])
  })
})
