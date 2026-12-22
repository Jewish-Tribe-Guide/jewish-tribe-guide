import { describe, expect, it } from 'vitest'
import { tidyElsewhere, tidySections } from './sectionsOffered'

const SECTIONS = [
  { section: 'womenTevillah', label: 'Women’s' },
  { section: 'menTevillah', label: 'Men’s' },
  { section: 'keilim', label: 'Keilim' },
]
const PAGES = [
  { url: 'https://a.org/', text: 'Women’s mikvah: Sun–Thu 7:30pm–9:30pm.\nWe do not allow  toiveling of keilim.' },
  { url: 'https://a.org/men', text: 'The men’s mikvah opens at 5:00am.' },
]

describe('tidySections', () => {
  it('keeps an answer whose words are on the page, and says which page', () => {
    const got = tidySections(
      {
        sections: [
          { section: 'womenTevillah', answer: 'yes', quote: 'Women’s mikvah: Sun–Thu', url: 'https://a.org/' },
          { section: 'menTevillah', answer: 'yes', quote: "The men's mikvah opens", url: 'https://a.org/' },
          { section: 'keilim', answer: 'no', quote: 'We do not allow toiveling of keilim', url: 'https://a.org/' },
        ],
      },
      SECTIONS,
      PAGES,
    )
    expect(got.map((g) => [g.section, g.offered, g.url])).toEqual([
      ['womenTevillah', true, 'https://a.org/'],
      // Named the wrong page: found on the page that has the words.
      ['menTevillah', true, 'https://a.org/men'],
      ['keilim', false, 'https://a.org/'],
    ])
  })

  it('drops an answer whose words are on no page, or that has none', () => {
    const got = tidySections(
      {
        sections: [
          { section: 'womenTevillah', answer: 'yes', quote: 'Open daily for women', url: 'https://a.org/' },
          { section: 'menTevillah', answer: 'yes', quote: '' },
          { section: 'keilim', answer: 'maybe', quote: 'We do not allow toiveling' },
        ],
      },
      SECTIONS,
      PAGES,
    )
    expect(got.map((g) => g.offered)).toEqual([null, null, null])
  })

  it('answers every section asked, unsaid when the reply is broken', () => {
    expect(tidySections('nonsense', SECTIONS, PAGES).map((g) => [g.section, g.offered])).toEqual([
      ['womenTevillah', null],
      ['menTevillah', null],
      ['keilim', null],
    ])
  })
})

describe('a "not offered" answer', () => {
  it('is kept only when its words say no (Ohel Leah, Dec 22)', () => {
    const sections = [{ section: 'menTevillah', label: "Men's" }]
    const pages = [{ url: 'https://m.example/', text: 'A warm and inviting space for women in Cherry Hill. The mikvah operates exclusively as a women’s mikvah.' }]
    const soft = tidySections({ sections: [{ section: 'menTevillah', answer: 'no', quote: 'A warm and inviting space for women in Cherry Hill', url: 'https://m.example/' }] }, sections, pages)
    expect(soft[0].offered).toBeNull()
    const said = tidySections({ sections: [{ section: 'menTevillah', answer: 'no', quote: 'operates exclusively as a women’s mikvah', url: 'https://m.example/' }] }, sections, pages)
    expect(said[0].offered).toBe(false)
  })
})

describe('tidyElsewhere', () => {
  const OTHER = [{ url: 'https://shul.org/community', text: 'Community Mikvah, 3778 Park Blvd: personal immersion for men, toveling keilim 1-5 items.' }]
  it('keeps a section at another address, with the address only when the page has it', () => {
    const got = tidyElsewhere(
      {
        elsewhere: [
          { section: 'menTevillah', place: 'Community Mikvah', address: '3778 Park Blvd', quote: 'personal immersion for men', url: 'https://shul.org/community' },
          { section: 'keilim', place: 'Community Mikvah', address: '12 Elm St', quote: 'toveling keilim 1-5 items', url: '' },
        ],
      },
      SECTIONS,
      OTHER,
    )
    expect(got.map((g) => [g.section, g.place, g.address])).toEqual([
      ['menTevillah', 'Community Mikvah', '3778 Park Blvd'],
      ['keilim', 'Community Mikvah', null],
    ])
  })
  it('drops one with no place, an unknown section, or words not on a page', () => {
    const got = tidyElsewhere(
      {
        elsewhere: [
          { section: 'menTevillah', place: '', quote: 'personal immersion for men' },
          { section: 'sauna', place: 'Spa', quote: 'personal immersion for men' },
          { section: 'keilim', place: 'Other', quote: 'a keilim mikvah downtown' },
        ],
      },
      SECTIONS,
      OTHER,
    )
    expect(got).toEqual([])
  })
})
