import { describe, expect, it } from 'vitest'
import { makeCategory } from '@/test/providerFixtures'
import { finderRows, foundGroups, foundRow, isFoundForSetup, listsToTry, newFinding, toDo, townOf } from './citySetup'

const shuls = makeCategory({
  id: 'shul',
  pluralLabel: 'Synagogues',
  detailFields: [
    { key: 'denomination', label: 'Denomination', type: 'select', options: [{ value: 'Orthodox', label: 'Orthodox' }] },
    { key: 'minyanim', label: 'Minyanim', type: 'minyanim' },
  ],
})
const food = makeCategory({
  id: 'food',
  pluralLabel: 'Food',
  detailFields: [
    { key: 't', label: 'Food Type', type: 'select', options: [{ value: 'dairy', label: 'Dairy' }] },
    { key: 'kosherCert', label: 'Kosher Certification', type: 'select', options: [{ value: 'Vaad', label: 'Vaad' }] },
  ],
})
const place = (id: string, category: string, over: Record<string, unknown> = {}) => ({ id, payload: { name: id, category, address: '1 Main St, Memphis, TN 38117, USA', details: {}, setup: {}, ...over } })
const doubt = { given: 'a', look: [{ key: 'address', label: 'Address', kind: 'doubt', why: 'Two addresses' }], sources: {} }

describe('the mark', () => {
  it('is what keeps a found place out of To do; a visitor’s suggestion has none', () => {
    expect(isFoundForSetup(place('a', 'shul'))).toBe(true)
    expect(isFoundForSetup({ payload: { name: 'a', category: 'shul' } })).toBe(false)
    expect(isFoundForSetup({ payload: null })).toBe(false)
  })
})

describe('foundRow', () => {
  it('a town and what the place is, and no times said as such', () => {
    expect(foundRow(place('a', 'shul', { details: { denomination: ['Orthodox'] } }), shuls)).toMatchObject({ line: 'Memphis · Orthodox · No times found', times: false, ask: false })
    expect(foundRow(place('a', 'shul', { details: { minyanim: [{ tefillah: 'shacharis' }] } }), shuls)).toMatchObject({ line: 'Memphis', times: true })
  })

  it('this week’s times are times, with no usual schedule', () => {
    expect(foundRow(place('a', 'shul', { details: { minyanim: [], minyanim_schedules: [{ minyanim: [{}] }] } }), shuls)).toMatchObject({ line: 'Memphis', times: true })
  })

  it('a place to eat says what it is and whether it is dairy', () => {
    const eat = { ...food, detailFields: [{ key: 's', label: 'Short', type: 'text' as const }, ...food.detailFields] }
    expect(foundRow(place('a', 'food', { details: { s: 'Bakery', t: ['dairy'] } }), eat)?.line).toBe('Memphis · Bakery · Dairy')
  })

  it('says no times of a shul only: a food page can have a times field too', () => {
    const withTimes = { ...food, detailFields: [...food.detailFields, { key: 'm', label: 'Minyanim', type: 'minyanim' as const }] }
    expect(foundRow(place('a', 'food'), withTimes)?.line).toBe('Memphis')
  })

  it('asks about one with a doubt in its draft, or the finder’s own question, and nothing else', () => {
    expect(foundRow(place('a', 'shul', { draft: doubt }), shuls)?.ask).toBe(true)
    expect(foundRow(place('a', 'shul', { setup: { ask: true } }), shuls)?.ask).toBe(true)
    expect(foundRow(place('a', 'shul'), shuls)?.ask).toBe(false)
  })
})

describe('foundGroups', () => {
  const rows = [
    foundRow(place('f', 'food', { setup: { from: 'Vaad of Memphis', list: 'https://vaad.example/' } }), food)!,
    foundRow(place('s1', 'shul', { details: { minyanim: [{}] } }), shuls)!,
    foundRow(place('s2', 'shul'), shuls)!,
  ]
  it('shuls first, each saying honestly where it comes from', () => {
    expect(foundGroups(rows, [food, shuls]).map((g) => [g.label, g.count, g.line])).toEqual([
      ['Synagogues', 2, '1 with times on their own website'],
      ['Food', 1, 'From Vaad of Memphis'],
    ])
    expect(foundGroups(rows.slice(0, 2), [shuls])[0].line).toBe('Each with times on its own website')
  })
  it('a category switched off has none', () => {
    expect(foundGroups(rows, [{ ...food, active: false }, shuls]).map((g) => g.category)).toEqual(['shul'])
  })
})

describe('finderRows: each kind, and where it is up to', () => {
  const mikvahs = makeCategory({ id: 'mikvah', pluralLabel: 'Mikvahs', detailFields: [{ key: 'h', label: 'Women', type: 'hours', audienceKey: 'women' }] })
  const rows = [foundRow(place('s1', 'shul'), shuls)!, foundRow(place('f', 'food', { setup: { from: 'Vaad' } }), food)!]
  const cats = [food, mikvahs, shuls]
  const shown = (step: string, over: object = {}, r = rows) => finderRows(r, cats, { ...newFinding(), step, ...over } as never, step === 'done').map((g) => [g.label, g.count, g.line])
  it('finished, looking now, and next', () => {
    expect(shown('lists')).toEqual([['Synagogues', 1, 'Finished'], ['Food', 1, 'Looking now'], ['Mikvahs', 0, 'Next'], ['Hospitals', 0, 'Next']])
    expect(shown('leads', {}, [])[0]).toEqual(['Synagogues', 0, 'Looking now'])
  })
  it('once it has finished, where they come from, and a kind it found none of says so', () => {
    expect(shown('done', { hospitals: 0 })).toEqual([['Synagogues', 1, 'None with times yet'], ['Food', 1, 'From Vaad'], ['Mikvahs', 0, 'None found'], ['Hospitals', 0, 'None found']])
  })
  it('a kind whose places were all added has no row, and isn’t called none found', () => {
    const done = { shuls: [{ ended: 'drafted' }], lists: [{ ended: 'drafted' }], mikvahs: [{ ended: 'drafted' }], hospitals: 2 }
    expect(shown('done', done, [])).toEqual([])
  })
  it('a category switched off isn’t looked for', () => {
    expect(finderRows([], [{ ...food, active: false }, shuls], { ...newFinding(), step: 'shuls' }, false).map((g) => g.label)).toEqual(['Synagogues', 'Hospitals'])
  })
  it('with no finder, only what waits', () => {
    expect(finderRows(rows, cats, null, false).map((g) => g.label)).toEqual(['Synagogues', 'Food'])
  })
})

describe('townOf', () => {
  it('reads the town before the state', () => {
    expect(townOf('1 Main St, Memphis, TN 38117, USA')).toBe('Memphis')
    expect(townOf('1 Main St, Suite 4, Germantown, TN')).toBe('Germantown')
    expect(townOf('1 Main St')).toBe('')
  })
})

describe('what the finder still has to do', () => {
  it('leaves what it was cut off on twice', () => {
    expect(toDo([{ ended: 'drafted' as const }, { tries: 2 }, { tries: 1 }, {}])).toEqual([{ tries: 1 }, {}])
  })
  it('a certifier’s own site first, then the kosher pages most shuls link, each once', () => {
    const shul = (name: string, kosher: string[]) => ({ name, address: '', website: '', kosher })
    const got = listsToTry([shul('A', ['https://a.example/kosher']), shul('B', ['https://both.example/list/', 'http://www.vaad.example']), shul('C', ['https://www.both.example/list'])], [{ name: 'Vaad', urls: ['https://vaad.example/'] }])
    expect(got.map((l) => l.url)).toEqual(['https://vaad.example/', 'https://both.example/list/', 'https://a.example/kosher'])
  })
})
