import { describe, expect, it, vi } from 'vitest'
import { checkListOwner, checkPageIs, pageLinks, readPageIs } from './pageIsList'

// Made-up pages throughout.
const list = 'Made-up Vaad\nPlaces we certify\nMade-up Grill\nElm Street Bagels\nCafé Olé\nThe Made-up Bakery'
const home = 'Made-up Vaad of Elmtown\nWe certify establishments across Elmtown.\nSee Complete Listing'
const links = [{ url: 'https://vaad.example/about', says: 'About' }, { url: 'https://vaad.example/files/Establishments-2027.pdf', says: 'See Complete Listing' }, { url: 'https://vaad.example/places', says: 'Certified Establishments' }]

describe('a page’s links', () => {
  it('each once, with what it says; a picture’s link says its file’s name', () => {
    const html = '<a href="/places">Certified <b>Establishments</b></a> <a href="/places#top">again</a> <a href="/files/List%202027.pdf"><img src="x.png"></a> <a href="mailto:a@b.co">Write</a> <a href="#x">Skip</a>'
    expect(pageLinks(html, 'https://vaad.example/')).toEqual([{ url: 'https://vaad.example/places', says: 'Certified Establishments' }, { url: 'https://vaad.example/files/List%202027.pdf', says: 'List 2027.pdf' }])
  })
})

describe('what a page is, the reader’s answer checked', () => {
  it('a list, when it names different places that are on the page in those words', () => {
    expect(checkPageIs({ is: 'list', names: ['Made-up Grill', 'Elm Street Bagels', 'Cafe Ole'] }, list, [])).toEqual({ kind: 'list' })
    // More than one thing listed is a list.
    expect(checkPageIs({ is: 'list', names: ['Made-up Grill', 'Elm Street Bagels'] }, list, [])).toEqual({ kind: 'list' })
  })

  it('not a list on the reader’s word alone: names that aren’t on the page, or one place named twice', () => {
    expect(checkPageIs({ is: 'list', names: ['Invented Diner', 'Another Invention', 'A Third'] }, list, [])).toEqual({ kind: 'place' })
    expect(checkPageIs({ is: 'list', names: ['Made-up Grill', 'made-up grill', 'Invented Diner'] }, list, [])).toEqual({ kind: 'place' })
    expect(checkPageIs({ is: 'list' }, list, [])).toEqual({ kind: 'place' })
  })

  it('a page that links to its list, only by one of its own links; a file is said to be one', () => {
    expect(checkPageIs({ is: 'links', link: 3 }, home, links)).toEqual({ kind: 'links', url: 'https://vaad.example/places', file: false })
    expect(checkPageIs({ is: 'links', link: 2 }, home, links)).toEqual({ kind: 'links', url: 'https://vaad.example/files/Establishments-2027.pdf', file: true })
    expect(checkPageIs({ is: 'links', link: 9 }, home, links)).toEqual({ kind: 'place' })
    expect(checkPageIs({ is: 'links', link: 'https://elsewhere.example/list' }, home, links)).toEqual({ kind: 'place' })
  })

  it('anything else is one place, as before', () => {
    for (const raw of [{ is: 'neither' }, {}, null, 'list', { is: 'directory' }]) expect(checkPageIs(raw, list, links)).toEqual({ kind: 'place' })
  })
})

describe('asking the reader', () => {
  const answer = (content: unknown, ok = true) => vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }] }), { status: ok ? 200 : 500 })) as unknown as typeof fetch

  it('gives it the page’s words and numbered links, and checks what comes back', async () => {
    const fetchImpl = answer({ is: 'links', link: 2 })
    expect(await readPageIs(home, links, { apiKey: 'k', fetchImpl })).toEqual({ kind: 'links', url: links[1].url, file: true })
    const sent = JSON.parse((fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].body)
    expect(sent.messages[1].content).toContain('2. See Complete Listing (https://vaad.example/files/Establishments-2027.pdf)')
  })

  it('a reader that fails or answers nonsense leaves the page one place', async () => {
    expect(await readPageIs(list, [], { apiKey: 'k', fetchImpl: answer({}, false) })).toEqual({ kind: 'place' })
    expect(await readPageIs(list, [], { apiKey: 'k', fetchImpl: answer('not json') })).toEqual({ kind: 'place' })
  })
})

// Washington's Vaad's list, Dec 26: on a page titled "Kashrus", every place
// was given "Kashrus" as its certifier.
describe('whose list it is, the reader’s answer checked', () => {
  const page = 'Kashrus\nThe Vaad Harabanim of Greater Elmtown certifies the establishments below.\nBrowse all establishments'
  it('is kept when the page says it in those words', () => {
    expect(checkListOwner({ who: 'Vaad Harabanim of Greater Elmtown' }, page)).toBe('Vaad Harabanim of Greater Elmtown')
    expect(checkListOwner({ who: 'vaad harabanim  of greater elmtown' }, page)).toBe('vaad harabanim of greater elmtown')
  })
  it('is nobody when the page doesn’t say it, or it is one word, or no answer', () => {
    expect(checkListOwner({ who: 'Elmtown Kosher Council' }, page)).toBeNull()
    expect(checkListOwner({ who: 'Kashrus' }, page)).toBeNull()
    for (const raw of [{ who: null }, {}, null, 'Vaad']) expect(checkListOwner(raw, page)).toBeNull()
  })
})
