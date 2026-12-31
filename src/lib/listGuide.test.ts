import { describe, expect, it, vi } from 'vitest'
import { markUnsaid } from './listGuide'
import { readPlaceListTwice } from './placeListRead'

// Made-up places and a made-up certifier throughout.
const text = 'Shopping\nThe bakery on Elm St is under Other Vaad.\nThese stores are NOT certified.\nNear Elmtown\nMade-up Bagels\nMade-up Market'
const read = { places: [{ name: 'Elm Bakery', agency: 'Other Vaad' }, { name: 'Made-up Bagels' }, { name: 'Made-up Market' }], whole: true, leftOut: 0, notOnPage: 0 }
const answers = (...said: (object | 'down')[]) => vi.fn(async (_u: unknown, _init?: RequestInit) => { const a = said.shift()!; return a === 'down' ? new Response('{}', { status: 500 }) : Response.json({ choices: [{ message: { content: JSON.stringify(a) } }] }) })
const ask = (f: ReturnType<typeof answers>) => markUnsaid(read, 'Made-up Vaad', 'https://vaad.example/list', text, { apiKey: 'k', fetchImpl: f as never })
const marked = (r: Awaited<ReturnType<typeof ask>>) => r.places.filter((p) => p.unsaid).map((p) => p.name)
const guide = { guide_quote: 'These stores are not certified', unsaid: [1, 2] }

describe('whose word a certifier’s page is', () => {
  it('a guide’s places it doesn’t say its owner certifies are marked; one it names a certifier for isn’t asked about', async () => {
    const f = answers(guide, guide)
    expect(marked(await ask(f))).toEqual(['Made-up Bagels', 'Made-up Market'])
    const sent = JSON.parse(String(f.mock.calls[0][1]?.body)).messages[1].content as string
    expect(sent).toContain('1. Made-up Bagels')
    expect(sent).not.toMatch(/\d\. Elm Bakery/)
  })
  it('two readings must agree, place by place', async () => {
    expect(marked(await ask(answers(guide, { guide_quote: '', unsaid: [] })))).toEqual([])
    expect(marked(await ask(answers(guide, { ...guide, unsaid: [2] })))).toEqual(['Made-up Market'])
  })
  it('words the page doesn’t have make it no guide', async () => {
    const made = { guide_quote: 'We certify none of these', unsaid: [1, 2] }
    expect(marked(await ask(answers(made, made)))).toEqual([])
  })
  it('one answer failing leaves the other’s; with neither, the list isn’t read whole', async () => {
    expect(marked(await ask(answers('down', guide)))).toEqual(['Made-up Bagels', 'Made-up Market'])
    const none = await ask(answers('down', 'down'))
    expect([marked(none), none.whole]).toEqual([[], false])
  })
  it('a list read twice is asked it', async () => {
    const f = vi.fn(async (_u: unknown, init?: RequestInit) => Response.json({ choices: [{ message: { content: JSON.stringify(String(init?.body).includes('guide_quote') ? guide : { places: [{ name: 'Made-up Bagels' }, { name: 'Made-up Market' }] }) } }] }))
    const got = await readPlaceListTwice('Made-up Vaad', 'https://vaad.example/list', text, { apiKey: 'k', fetchImpl: f as never })
    expect(got.places.map((p) => p.unsaid)).toEqual([true, true])
  })
})
