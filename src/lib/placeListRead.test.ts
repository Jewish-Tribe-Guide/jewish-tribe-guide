import { describe, it, expect, vi } from 'vitest'
import { LIST_PROMPT, looksLikeList, readPlaceList } from './placeListRead'

// Made-up places and a made-up agency throughout.
const answer = (places: unknown[], extra: Record<string, unknown> = {}) =>
  vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ places, stated_count: null, heading_at_end: '', ...extra }) } }] }), { status: 200 })) as unknown as typeof fetch
const page = `Made-up Vaad: places under our supervision.
Restaurants
Made-up Grill, 12 Elm St, Made-up City. Meat.
Made-up Dairy Bar, 4 Oak Ave, Made-up City. Dairy.
Shul kitchens
Congregation Made-up kitchen, 9 Pine Rd.
No longer certified
Old Made-up Deli, 77 Ash Ln.`

describe('a list of places, read off its page', () => {
  it('keeps the places the page names, with Meat or Dairy only as its words say', async () => {
    const fetchImpl = answer([
      { name: 'Made-up Grill', address: '12 Elm St', city: 'Made-up City', notes: 'Meat', food_type: 'Meat' },
      // The reader's own answer against the list's words is never kept.
      { name: 'Made-up Dairy Bar', address: '4 Oak Ave', city: 'Made-up City', notes: 'Dairy', food_type: 'Meat' },
    ])
    const got = await readPlaceList('Made-up Vaad', 'https://vaad.example/list', page, { apiKey: 'k', fetchImpl })
    expect(got.places.map((p) => [p.name, p.food_type])).toEqual([['Made-up Grill', 'Meat'], ['Made-up Dairy Bar', '']])
    expect(got).toMatchObject({ whole: true, leftOut: 0, notOnPage: 0 })
  })

  it('drops a name the page’s words don’t have: the reader never supplies a place', async () => {
    const got = await readPlaceList('Made-up Vaad', 'https://vaad.example/list', page, { apiKey: 'k', fetchImpl: answer([{ name: 'Made-up Grill' }, { name: 'A Place It Knows Of' }]) })
    expect(got.places.map((p) => p.name)).toEqual(['Made-up Grill'])
    expect(got.notOnPage).toBe(1)
  })

  it('leaves out a place no longer certified, and a kitchen for its own people', async () => {
    const got = await readPlaceList('Made-up Vaad', 'https://vaad.example/list', page, {
      apiKey: 'k',
      fetchImpl: answer([{ name: 'Made-up Grill' }, { name: 'Old Made-up Deli', still_certified: false }, { name: 'Congregation Made-up kitchen', own_people_only: true }]),
    })
    expect(got.places.map((p) => p.name)).toEqual(['Made-up Grill'])
    expect(got.leftOut).toBe(2)
  })

  it('a reading that fails gives no places and says it isn’t the whole list', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}', { status: 500 })) as unknown as typeof fetch
    expect(await readPlaceList('Made-up Vaad', 'https://vaad.example/list', page, { apiKey: 'k', fetchImpl })).toMatchObject({ places: [], whole: false })
  })

  it('tells the reader never to add a place the text doesn’t name', () => {
    expect(LIST_PROMPT).toContain("Never add a place the text doesn't name")
    expect(LIST_PROMPT).toContain('"Meat", "Dairy", "Parve"')
  })
})

describe('a list or one place’s own site', () => {
  it('a page with many street addresses is a list; a place with a few branches isn’t', () => {
    const many = Array.from({ length: 9 }, (_, i) => `Made-up Place ${i}, ${10 + i} Elm Street, Made-up City`).join('\n')
    expect(looksLikeList(many)).toBe(true)
    expect(looksLikeList('Visit us at 12 Elm St, 40 Oak Avenue or 7 N Pine Rd. Call 215-555-0100. Open since 1987.')).toBe(false)
    // The same address said over and over is one address.
    expect(looksLikeList(Array.from({ length: 20 }, () => 'Find us at 12 Elm St.').join(' '))).toBe(false)
  })
})
