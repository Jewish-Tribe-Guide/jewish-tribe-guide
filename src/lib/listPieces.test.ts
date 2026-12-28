import { describe, expect, it } from 'vitest'
import { joinPieces, listPieces, pieceIntro, readWhole, ownPeopleOnly } from './listPieces'

const lines = (n: number, from = 0) => Array.from({ length: n }, (_, i) => `Place ${from + i}, ${100 + from + i} Main St`).join('\n')

describe('listPieces', () => {
  it('keeps a short list whole, with nothing before it', () => {
    const p = listPieces(lines(5))
    expect(p).toHaveLength(1)
    expect(p[0].before).toBe('')
    expect(pieceIntro(p[0], 'Dairy')).toBe('')
  })

  it('cuts at line ends and shows each later piece the end of the one before', () => {
    const p = listPieces(lines(40), 400, 3)
    expect(p.length).toBeGreaterThan(2)
    expect(p.map((x) => x.text).join('')).toBe(lines(40) + '\n')
    for (let i = 1; i < p.length; i++) {
      const prior = p[i - 1].text.trim().split('\n')
      expect(p[i].before).toBe(prior.slice(-3).join('\n'))
    }
  })
})

describe('pieceIntro', () => {
  const [, second] = listPieces(`No longer certified\n${lines(40)}`, 400, 3)

  it('carries the heading in force across the cut', () => {
    const intro = pieceIntro(second, 'No longer certified')
    expect(intro).toContain('“No longer certified”')
    expect(intro).toContain(second.before)
    expect(intro.endsWith('— this part starts here —')).toBe(true)
  })

  it('says so when the part before ended under none', () => {
    expect(pieceIntro(second, '')).toContain('ended under no heading')
  })
})

describe('joinPieces', () => {
  it('keeps the whole reading of a place cut in two by a piece’s end', () => {
    const joined = joinPieces([
      [{ name: 'Alef Bakery', address: '1 Main St' }, { name: 'Beis Pizza', address: '' }],
      [{ name: 'Beis Pizza', address: '22 Oak Ave' }, { name: 'Gimmel Grill', address: '3 Elm St' }],
    ])
    expect(joined.map((p) => `${p.name}|${p.address}`)).toEqual(['Alef Bakery|1 Main St', 'Beis Pizza|22 Oak Ave', 'Gimmel Grill|3 Elm St'])
  })

  it('keeps two branches of one name, and a place with no address that isn’t at a cut', () => {
    const joined = joinPieces([
      [{ name: 'Four Corners', address: '600 County Line Rd' }, { name: 'Home Baker', address: '' }, { name: 'X', address: '1 A St' }, { name: 'Y', address: '2 B St' }],
      [{ name: 'Four Corners', address: '1203 River Ave' }, { name: 'Home Baker', address: '9 C St' }],
    ])
    expect(joined).toHaveLength(6)
  })

  it('lists once a place the page shows twice with its address written two ways (IKC)', () => {
    const joined = joinPieces([[
      { name: '16 Handles Fairfield', address: '1300 Post Rd, Fairfield, CT 06824, Stati Uniti' },
      { name: '16 Handles Fairfield', address: '1300 Post Road, Fairfield, CT 06824, United States' },
      { name: '16 Handles Chelsea', address: '178 8th Ave, NY, NY 10011' },
    ]])
    expect(joined.map((p) => p.name)).toEqual(['16 Handles Fairfield', '16 Handles Chelsea'])
  })

  it('lists a place read twice the same way once', () => {
    expect(joinPieces([[{ name: 'Alef', address: '1 Main St' }], [{ name: 'Alef', address: '1 Main St' }]])).toHaveLength(1)
  })
})

describe('readWhole', () => {
  it('is whole only when every piece came back and the count agrees with the page’s', () => {
    expect(readWhole({ piecesFailed: 0, places: 76, statedCount: 76 })).toEqual({ whole: true, why: null })
    expect(readWhole({ piecesFailed: 0, places: 76 })).toEqual({ whole: true, why: null })
    expect(readWhole({ piecesFailed: 1, places: 50 }).whole).toBe(false)
    expect(readWhole({ piecesFailed: 0, places: 72, statedCount: 76 })).toEqual({ whole: false, why: 'the page says 76 places, and 72 were read' })
  })
})

// Dec 22: a list's kosher supermarkets were left out as kitchens for
// their own people.
describe('ownPeopleOnly', () => {
  it('is the AI’s answer, unless the list calls the place a shop', () => {
    expect(ownPeopleOnly({ own_people_only: true, kind: 'Supermarket' })).toBe(false)
    expect(ownPeopleOnly({ own_people_only: true, kind: 'Pizza, Sushi, Mini Market' })).toBe(false)
    expect(ownPeopleOnly({ own_people_only: true, kind: 'Yeshiva' })).toBe(true)
    expect(ownPeopleOnly({ own_people_only: true, kind: 'Nursing Home' })).toBe(true)
    expect(ownPeopleOnly({ own_people_only: true, kind: '' })).toBe(true)
    expect(ownPeopleOnly({ own_people_only: null, kind: 'Yeshiva' })).toBe(false)
    expect(ownPeopleOnly({ own_people_only: false, kind: 'Kitchen' })).toBe(false)
  })
  it('a wholesale or industrial place stays out whatever else it is called', () => {
    expect(ownPeopleOnly({ own_people_only: true, kind: 'Wholesale fish market' })).toBe(true)
    expect(ownPeopleOnly({ own_people_only: true, kind: 'Industrial Bakery' })).toBe(true)
  })
})


// Washington's directory, Dec 26: "46 establishments", two of them listed
// twice, so 44 places; the reading was complete and never counted whole.
describe('a page that counts its rows, with a place listed twice', () => {
  it('is whole when its count agrees with the rows read, though the places are fewer', () => {
    expect(readWhole({ piecesFailed: 0, places: 44, rows: 46, statedCount: 46 }).whole).toBe(true)
    expect(readWhole({ piecesFailed: 0, places: 44, rows: 44, statedCount: 46 })).toEqual({ whole: false, why: 'the page says 46 places, and 44 were read' })
    expect(readWhole({ piecesFailed: 0, places: 44, statedCount: 44 }).whole).toBe(true)
  })
})
