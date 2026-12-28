import { describe, expect, it, vi } from 'vitest'
import { findOwnSite } from './webFind'

// No real search here: the answer is made up, in the shape OpenAI's
// Responses API gave on a real try (Dec 24).
const answer = (text: string, ok = true) =>
  vi.fn(async () => new Response(JSON.stringify({ output: [{ type: 'web_search_call' }, { type: 'message', content: [{ text }] }] }), { status: ok ? 200 : 500 })) as unknown as typeof fetch

describe('a place’s own website, from a web search', () => {
  it('asks with the name and where, and takes the address it answers', async () => {
    const fetchImpl = answer('https://www.madeupshul.example/mikvah.html ')
    expect(await findOwnSite('Ohr Madeup Mikvah', 'Elmtown, PA', { apiKey: 'k', fetchImpl })).toBe('https://www.madeupshul.example/mikvah.html')
    const sent = JSON.parse((fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].body)
    expect(sent.tools).toEqual([{ type: 'web_search' }])
    expect(sent.input).toContain('Ohr Madeup Mikvah, Elmtown, PA')
  })

  it('an answer with no site in it is asked again once; NONE is not', async () => {
    const twice = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ output: [{ type: 'message', content: [{ text: '## [Madeup](https://www.google.com/maps/search/Madeup) is at 200 Broadway.' }] }] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ output: [{ type: 'message', content: [{ text: 'https://madeup.example/' }] }] }))) as unknown as typeof fetch
    expect(await findOwnSite('Madeup', 'Elmtown', { apiKey: 'k', fetchImpl: twice })).toBe('https://madeup.example/')
    expect(twice).toHaveBeenCalledTimes(2)
    const none = answer('NONE')
    expect(await findOwnSite('Madeup', 'Elmtown', { apiKey: 'k', fetchImpl: none })).toBeNull()
    expect(none).toHaveBeenCalledTimes(1)
  })

  it('none, a directory, a failed search or no name: null, and it never throws', async () => {
    expect(await findOwnSite('Madeup', 'Elmtown', { apiKey: 'k', fetchImpl: answer('NONE') })).toBeNull()
    expect(await findOwnSite('Madeup', 'Elmtown', { apiKey: 'k', fetchImpl: answer('https://www.yelp.com/biz/madeup') })).toBeNull()
    expect(await findOwnSite('Madeup', 'Elmtown', { apiKey: 'k', fetchImpl: answer('x', false) })).toBeNull()
    expect(await findOwnSite('Madeup', 'Elmtown', { apiKey: 'k', fetchImpl: vi.fn(async () => { throw new Error('down') }) as unknown as typeof fetch })).toBeNull()
    expect(await findOwnSite('  ', 'Elmtown', { apiKey: 'k', fetchImpl: answer('https://a.example/') })).toBeNull()
  })
})
