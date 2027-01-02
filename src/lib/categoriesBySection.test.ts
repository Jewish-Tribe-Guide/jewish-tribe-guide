import { describe, expect, it } from 'vitest'
import { makeCategory } from '@/test/providerFixtures'
import { categoriesBySection } from './categoriesBySection'

const cat = (id: string, pluralLabel: string) => makeCategory({ id, label: pluralLabel, pluralLabel })
const all = [cat('a', 'Food'), cat('b', 'Mikvahs'), cat('c', 'Networking'), cat('d', 'Gemachs')]
const section = (title: string, cardIds: string[], sortOrder: number, kind = 'section') => ({ title, cardIds, sortOrder, kind }) as never
const shape = (groups: ReturnType<typeof categoriesBySection>) => groups.map((g) => [g.title, g.categories.map((c) => c.pluralLabel)])

describe('categoriesBySection', () => {
  it('is the home page’s headings in its order, each category once, and the rest last by name', () => {
    expect(shape(categoriesBySection(all, [section('Later', ['a', 'b', 'gone'], 2), section('First', ['b'], 1), section('Empty', [], 3)]))).toEqual([
      ['First', ['Mikvahs']],
      ['Later', ['Food']],
      ['Not on the home page', ['Gemachs', 'Networking']],
    ])
  })
  it('with no headings is one list with no title', () => {
    expect(shape(categoriesBySection(all.slice(0, 2), []))).toEqual([['', ['Food', 'Mikvahs']]])
  })
})
