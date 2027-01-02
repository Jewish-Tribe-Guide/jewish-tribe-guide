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
  const ask = (needing: (typeof a)[], rows: LookRow[], now = '2027-01-10T09:00:00Z', watches: Watch[] = []) => newsletterOffers(needing, rows, { now, watches, places: [{ id: 'a', website: 'https://a.example' }, { id: 'b', website: 'https://b.example' }] })
  it('offers what was found, until it’s answered either way', () => {
    expect(ask([a], [row({})])).toEqual([{ ...a, form: 'https://f.example', at: '2027-01-02T09:00:00Z' }])
    expect(ask([a], [row({ found: { form: 'https://f.example', at: '', signedUp: '2027-01-02' } })])).toEqual([])
    expect(ask([a], [row({ found: null, stoppedAt: '2027-01-02' })])).toEqual([])
    expect(ask([], [row({})])).toEqual([])
  })

  // Jan 2, the owner: a reminder when one signed up for never arrives.
  describe('signed up for and never come', () => {
    const signed = [row({ found: { form: 'https://f.example', at: '2027-01-02T09:00:00Z', signedUp: '2027-01-02T10:00:00Z' } })]
    const LATE = '2027-01-16T10:00:00Z'
    const late = (watches: Watch[] = []) => ask([a], signed, LATE, watches).map((o) => o.signedUp)
    const sender = (url: string, since: string | null, over: Partial<Watch> = {}) =>
      watch({ url: `mailto:${url}`, createdBy: SENDER, active: false, lastCheck: since ? ({ email: { subject: '', from: url, at: since, receivedId: null, count: 1, since } } as never) : null, ...over })
    it('is said two weeks after, not before', () => {
      expect(ask([a], signed, '2027-01-16T09:59:00Z')).toEqual([])
      expect(late()).toEqual(['2027-01-02T10:00:00Z'])
    })
    it('not once its email comes: the place no longer needs one', () => {
      expect(ask([], signed, LATE)).toEqual([])
    })
    it('not while it may have come from an address that names no place', () => {
      expect(late([sender('x@mail.mailchimpapp.com', '2027-01-09T09:00:00Z')])).toEqual([])
      // One that was waiting before they signed up isn't it, nor is another place's.
      expect(late([sender('x@mail.mailchimpapp.com', '2026-12-20T09:00:00Z'), sender('o@b.example', '2027-01-09T09:00:00Z')])).toHaveLength(1)
    })
    it('not when its own sender was skipped', () => {
      expect(late([sender('office@a.example', null, { createdBy: 'shul newsletters: not a shul' })])).toEqual([])
    })
    it('waits again from when they say it’s done, and never after Stop asking', () => {
      expect(ask([a], [row({ found: { form: 'https://f.example', at: '', signedUp: '2027-01-16T09:00:00Z' } })], '2027-01-20T09:00:00Z')).toEqual([])
      expect(ask([a], [{ ...signed[0], stoppedAt: LATE }], '2027-02-20T09:00:00Z')).toEqual([])
    })
  })
})
