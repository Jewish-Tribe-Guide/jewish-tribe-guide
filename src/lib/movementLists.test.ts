import { describe, expect, it, vi } from 'vitest'
import { fetchOuShuls, hostOf, listedAt, onOuList, ouShulsOf, stateOf } from './movementLists'

const row = (over: Record<string, unknown> = {}) => ({ type: 'synagogue', is_active: true, name: 'Kesher Israel', Street: '1 Oak St', City: 'Harrisburg', State: 'PA', website: 'https://www.kesherisrael.example/', movement: 'orthodox', rabbi: 'A person', phone: '555-0100', email: 'office@kesherisrael.example', ...over })

describe('the OU’s list, as we keep it', () => {
  it('keeps a shul’s name, street, town, state and website, and never the people it names', () => {
    const [shul] = ouShulsOf([row()])
    expect(shul).toEqual({ name: 'Kesher Israel', street: '1 Oak St', city: 'Harrisburg', state: 'PA', website: 'https://www.kesherisrael.example/' })
    expect(JSON.stringify(shul)).not.toMatch(/person|555|office@/)
  })

  it('leaves out what isn’t an active synagogue', () => {
    expect(ouShulsOf([row({ type: 'school' }), row({ is_active: false }), row({ name: '' }), null])).toEqual([])
  })

  it('reads a state a page at a time, and fails when the list can’t be read', async () => {
    const pages = [Array.from({ length: 100 }, (_, i) => row({ name: `Shul ${i}` })), [row({ name: 'Last' })]]
    const fetchImpl = vi.fn(async (url: string) => ({ ok: true, json: async () => ({ results: pages[Number(new URL(url).searchParams.get('page')) - 1] }) })) as unknown as typeof fetch
    const got = await fetchOuShuls('PA', { fetchImpl, pause: 0 })
    expect(got).toHaveLength(101)
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    await expect(fetchOuShuls('PA', { fetchImpl: (async () => ({ ok: false, status: 403 })) as unknown as typeof fetch, pause: 0 })).rejects.toThrow(/403/)
  })
})

describe('a shul matched to the list', () => {
  const list = ouShulsOf([row(), row({ name: 'Young Israel of Elsewhere', City: 'Elsewhere', website: 'http://yie.example' }), row({ name: 'A Page Shul', website: 'https://www.facebook.com/apageshul' }), row({ name: 'No Site', website: '' })])

  it('is the shul at the same website, however the address is written', () => {
    expect(listedAt('http://kesherisrael.example/minyanim?x=1', list)?.name).toBe('Kesher Israel')
    expect(listedAt('https://WWW.YIE.example', list)?.name).toBe('Young Israel of Elsewhere')
    expect(hostOf('https://www.Example.org:443/a')).toBe('example.org')
  })

  it('is never matched by name: another town’s shul of the same name is another shul', () => {
    expect(listedAt('https://kesherisraelphilly.example', list)).toBeNull()
  })

  it('nor by a host many places share, or no website at all', () => {
    expect(listedAt('https://www.facebook.com/anothershul', list)).toBeNull()
    expect(listedAt('', list)).toBeNull()
    expect(listedAt(null, list)).toBeNull()
  })

  it('says the movement, the list and the shul it was matched to', () => {
    expect(onOuList('https://kesherisrael.example', list)).toEqual({ movement: 'orthodox', list: 'the Orthodox Union’s synagogue list', as: 'Kesher Israel, Harrisburg' })
  })

  it('reads the state from an address', () => {
    expect(stateOf('412 Spruce St, Philadelphia, PA 19106')).toBe('PA')
    expect(stateOf('Skokie, IL 60076-1234, USA')).toBe('IL')
    expect(stateOf('412 Spruce St')).toBe('')
  })
})
