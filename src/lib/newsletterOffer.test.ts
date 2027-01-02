import { describe, expect, it } from 'vitest'
import { needNewsletter, newsletterOffers } from './newsletterOffer'
import type { LookRow } from './lookAgain'
import type { Watch } from './watches'

const TODAY = '2027-01-02'
// Named nothing like a shul's: it goes by the field.
const cats = [{ id: 'davening', detailFields: [{ key: 'times', type: 'minyanim' }] }, { id: 'food', detailFields: [] }] as never
const shul = (id: string, over = {}) => ({ id, name: id, category: 'davening', website: `https://${id}.example/`, ...over })
const watch = (over: Partial<Watch>) => ({ id: 'w', url: 'https://x.example', active: true, resourceId: null, createdBy: null, label: null, lastCheck: null, ...over }) as Watch
const need = (places: ReturnType<typeof shul>[], watches: Watch[] = []) => needNewsletter(places, cats, watches, TODAY).map((p) => p.id)
const SENDER = 'shul newsletters'

describe('needNewsletter', () => {
  it('a place with minyan times and a website, and nothing giving its week', () => {
    expect(need([shul('a'), shul('b', { website: null }), shul('c', { category: 'food' })])).toEqual(['a'])
  })
  it('not one whose email comes, linked or still waiting to be said whose it is', () => {
    const email = { subject: '', from: 'Office <office@b.example>', at: '', receivedId: null, count: 1, since: '' }
    const watches = [
      watch({ url: 'mailto:x@a.example', resourceId: 'a', createdBy: SENDER }),
      watch({ url: 'mailto:office@b.example', createdBy: SENDER, active: false, lastCheck: { email } as never }),
    ]
    expect(need([shul('a'), shul('b'), shul('c')], watches)).toEqual(['c'])
  })
  it('not one whose calendar gives a week, or that gets week posts', () => {
    const week = (id: string, from: string, to: string) => ({ id, kind: 'week', name: 'This week', mode: 'replace', from, to, minyanim: [] })
    const posted = shul('b', { times_schedules: [week('1', '2026-12-20', '2026-12-26'), week('2', '2026-12-27', '2027-01-02')] })
    expect(need([shul('a'), posted, shul('c')], [watch({ resourceId: 'a', lastCheck: { parts: [{ part: 'week', size: 3 }] } as never })])).toEqual(['c'])
  })
  it('usual times alone don’t count as weekly', () => {
    expect(need([shul('a')], [watch({ resourceId: 'a', lastCheck: { parts: [{ part: 'weekday', size: 3 }] } as never })])).toEqual(['a'])
  })
})

describe('newsletterOffers', () => {
  const row = (over: Partial<LookRow>): LookRow => ({ kind: 'newsletter', targetId: 'a', triedAt: null, found: { form: 'https://f.example', at: '2027-01-02T09:00:00Z' }, notThese: [], stoppedAt: null, ...over })
  const a = { id: 'a', name: 'Shul A', category: 'davening' }
  it('offers what was found, until it’s answered either way', () => {
    expect(newsletterOffers([a], [row({})])).toEqual([{ ...a, form: 'https://f.example', at: '2027-01-02T09:00:00Z' }])
    expect(newsletterOffers([a], [row({ found: { form: 'https://f.example', at: '', signedUp: '2027-01-02' } })])).toEqual([])
    expect(newsletterOffers([a], [row({ found: null, stoppedAt: '2027-01-02' })])).toEqual([])
    expect(newsletterOffers([], [row({})])).toEqual([])
  })
})
