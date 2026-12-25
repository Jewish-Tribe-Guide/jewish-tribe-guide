import { describe, expect, it } from 'vitest'
import type { CategoryConfig } from './categories'
import type { DirectoryResource } from '@/types'
import { nearShulLines } from './youAddPicks'

// Made-up places only.
const page = { id: 'shuls', label: 'Synagogue' } as unknown as CategoryConfig
const from = { lat: 40, lng: -75 }
const place = (id: string, name: string, lat: number | null, category = 'shuls') => ({ id, name, category, ...(lat === null ? {} : { geo: { lat, lng: -75 } }) }) as unknown as DirectoryResource
const where = (saved: string[] = [], davens: (l: DirectoryResource) => boolean = () => true) => ({ from, slug: 'made-up', saved: new Set(saved), davens })

describe('Add to You’s picks, before anything is typed', () => {
  const all = [place('far', 'Made-up Far Shul', 40.2), place('near', 'Made-up Near Shul', 40.001), place('mid', 'Made-up Mid Shul', 40.05), place('deli', 'Made-up Deli', 40.0001, 'food'), place('lost', 'Made-up Lost Shul', null)]

  it('the shuls’ page’s places, nearest first, each saying its page and how far', () => {
    const lines = nearShulLines(page, all, where())
    expect(lines.map((l) => l.title)).toEqual(['Made-up Near Shul', 'Made-up Mid Shul', 'Made-up Far Shul'])
    expect(lines[0]).toMatchObject({ kind: 'listing', categoryId: 'shuls', sub: 'Synagogue · 0.1 mi', key: 'listing:near' })
    expect(lines[0].href).toContain('/made-up/shuls/')
  })

  it('leaves out what was saved, what holds no minyanim, and stops at five', () => {
    expect(nearShulLines(page, all, where(['near'])).map((l) => l.listing?.id)).toEqual(['mid', 'far'])
    expect(nearShulLines(page, all, where([], (l) => l.id !== 'mid')).map((l) => l.listing?.id)).toEqual(['near', 'far'])
    const many = Array.from({ length: 9 }, (_, i) => place(`s${i}`, `Made-up Shul ${i}`, 40 + i / 100))
    expect(nearShulLines(page, many, where())).toHaveLength(5)
  })

  it('no page of shuls: nothing to pick', () => {
    expect(nearShulLines(null, all, where())).toEqual([])
  })
})
