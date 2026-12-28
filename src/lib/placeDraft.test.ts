import { describe, it, expect } from 'vitest'
import { draftCategory, draftFieldsOf, draftHeadline, draftLook, hechsherPage, isShopPage, kindOfPage, readDraft } from './placeDraft'
import type { CategoryConfig } from './categories'

const page = (id: string, detailFields: Record<string, unknown>[]) => ({ id, label: id, pluralLabel: id, active: true, detailFields }) as unknown as CategoryConfig
const shuls = page('synagogue', [{ key: 'minyanim', type: 'minyanim' }, { key: 'denomination', type: 'select' }, { key: 'nusach', type: 'select' }])
const food = page('restaurant', [{ key: 'cert', type: 'select', holds: 'hechsher' }, { key: 's', type: 'text' }, { key: 't', type: 'select' }, { key: 'hours', type: 'hours' }, { key: 'minyanim', type: 'minyanim' }])
const childcare = page('childcare', [{ key: 's', type: 'select' }])
const grocery = page('grocery', [{ key: 'cert', type: 'select', holds: 'hechsher' }])
const mikvahs = page('mikvah', [{ key: 'women', type: 'boolean' }, { key: 'womenHours', type: 'hours', audienceKey: 'women' }])
const hotels = page('hotel', [{ key: 'hours', type: 'hours' }])
// Food first, and it has a minyanim field of its own (a restaurant's Mincha), as Philly's does.
const all = [hotels, food, shuls, grocery, mikvahs]

describe('a draft listing', () => {
  it('knows which fields a page’s draft tries to fill, by what each holds', () => {
    expect(draftFieldsOf(shuls)).toMatchObject({ minyanim: { key: 'minyanim' }, denomination: { key: 'denomination' }, nusach: { key: 'nusach' }, hechsher: null })
    expect(draftFieldsOf(food)).toMatchObject({ hechsher: { key: 'cert' }, short: { key: 's' }, foodType: { key: 't' }, namedHours: [] })
    // A select keyed 's' is another page's own field, not a short description.
    expect(draftFieldsOf(childcare).short).toBeNull()
    expect(draftFieldsOf(mikvahs).namedHours.map((f) => f.key)).toEqual(['womenHours'])
  })

  it('puts a place on its page by what Google calls it and its name, and guesses nothing', () => {
    expect(draftCategory({ name: 'Made-up Shul', types: ['synagogue', 'place_of_worship'] }, all)).toMatchObject({ kind: 'shul', category: { id: 'synagogue' } })
    // Two pages with a hechsher: the first in the admin's order.
    expect(draftCategory({ name: 'Made-up Grill', types: ['restaurant', 'food'] }, all)).toMatchObject({ kind: 'food', category: { id: 'restaurant' } })
    expect(draftCategory({ name: 'Made-up Community Mikvah', types: ['place_of_worship'] }, all)).toMatchObject({ kind: 'mikvah', category: { id: 'mikvah' } })
    expect([food, shuls, mikvahs, hotels].map(kindOfPage)).toEqual(['food', 'shul', 'mikvah', null])
    expect(draftCategory({ name: 'Made-up Books', types: ['book_store', 'store'] }, all)).toBeNull()
    // A page that's switched off takes no place.
    expect(draftCategory({ name: 'Made-up Shul', types: ['synagogue'] }, [{ ...shuls, active: false } as CategoryConfig])).toBeNull()
  })

  it('what to look at: the doubts first, then what it tried for and didn’t find; the rest counted', () => {
    const tried = [{ key: 'minyanim', label: 'Minyanim', blankWhy: 'No times on its site' }, { key: 'denomination', label: 'Denomination', blankWhy: 'Not on its site' }, { key: 'nusach', label: 'Nusach', blankWhy: 'Not on its site' }]
    const details = { minyanim: [{ id: 'm' }], denomination: 'Orthodox', nusach: '', website: 'https://shul.example/', parking: '' }
    const doubt = { key: 'minyanim', label: 'Mincha · Sunday', why: 'One reading of two saw it', kind: 'doubt' as const }
    const got = draftLook(tried, details, [doubt])
    expect(got.look).toEqual([doubt, { key: 'nusach', label: 'Nusach', why: 'Not on its site', kind: 'blank' }])
    // Denomination and website; the times are being looked at, the empty Parking was never tried for.
    expect(got.fine).toBe(2)
  })

  it('says at the top whether there is anything to look at', () => {
    expect(draftHeadline([], 9)).toEqual({ text: 'Nothing to look at', sub: '9 facts · from its site and Google', clear: true })
    expect(draftHeadline([{ key: 'nusach', label: 'Nusach', why: 'Not on its site', kind: 'blank' }], 1)).toEqual({ text: '1 to look at', sub: 'The other 1 is from its site and Google', clear: false })
    expect(draftHeadline([{ key: 'a', label: 'A', why: 'x', kind: 'blank' }, { key: 'b', label: 'B', why: 'y', kind: 'doubt' }], 0).sub).toBe('Nothing else was found')
  })

  it('reads a draft back off a submission, and nothing off a place that came another way', () => {
    const draft = { given: 'shul.example', sources: { address: { from: 'google' } }, look: [{ key: 'nusach', label: 'Nusach', why: 'Not on its site', kind: 'blank' }, { bad: true }], logo: 'https://shul.example/logo.png' }
    expect(readDraft(draft)).toEqual({ given: 'shul.example', sources: { address: { from: 'google' } }, look: [{ key: 'nusach', label: 'Nusach', why: 'Not on its site', kind: 'blank' }], logo: 'https://shul.example/logo.png' })
    // What the admin wrote beside it comes back; blank words don't.
    expect(readDraft({ given: 'x', sources: {}, look: [], said: 'They moved in June' })?.said).toBe('They moved in June')
    // The pages its times were read from: kept, and only what is a page of a job.
    expect(readDraft({ given: 'x', sources: {}, look: [], pages: [{ url: 'https://shul.example/davening', job: 'times' }, { url: 'javascript:1', job: 'times' }, { url: 'https://shul.example/x', job: 'other' }, 'nope'] })?.pages).toEqual([{ url: 'https://shul.example/davening', job: 'times' }])
    expect(readDraft({ given: 'x', sources: {}, look: [] })?.pages).toBeUndefined()
    // And what the reader made of the page, for the watch's memory: an object of answers, not anything else, and no more than a page's worth.
    const kept = readDraft({ given: 'x', sources: {}, look: [], pages: [{ url: 'https://shul.example/a', job: 'times', readings: { k1: { times: [] } } }, { url: 'https://shul.example/b', job: 'times', readings: ['no'] }, { url: 'https://shul.example/c', job: 'times', readings: { big: 'x'.repeat(500_000) } }] })?.pages
    expect(kept).toEqual([{ url: 'https://shul.example/a', job: 'times', readings: { k1: { times: [] } } }, { url: 'https://shul.example/b', job: 'times' }, { url: 'https://shul.example/c', job: 'times' }])
    // And a page's fingerprint, when it is one.
    expect(readDraft({ given: 'x', sources: {}, look: [], pages: [{ url: 'https://shul.example/a', job: 'times', hash: 'ab12cd34ef56ab12cd34' }, { url: 'https://shul.example/b', job: 'times', hash: 'not a hash' }] })?.pages).toEqual([{ url: 'https://shul.example/a', job: 'times', hash: 'ab12cd34ef56ab12cd34' }, { url: 'https://shul.example/b', job: 'times' }])
    expect(readDraft({ given: 'x', sources: {}, look: [], said: '  ' })).toEqual({ given: 'x', sources: {}, look: [] })
    expect(readDraft(undefined)).toBeNull()
    expect(readDraft({ given: 'x' })).toBeNull()
  })
})

// Two pages with a certification field (Dec 24): the page of shops, which
// stands first in a guide, and the page of places to eat.
describe('the page a certified place goes on', () => {
  const cert = { key: 'kosherCert', type: 'select', label: 'Kosher Certification', holds: 'hechsher', options: [] }
  const shops = { id: 'shops', label: 'Shop', active: true, detailFields: [cert, { key: 'm', type: 'tags', label: 'Items', countLabel: 'kosher item', showCountInHeader: true }] } as never
  const eats = { id: 'eats', label: 'Eats', active: true, detailFields: [cert, { key: 'dishes', type: 'tags', label: 'Dishes', countLabel: 'dish', showCountInHeader: true }] } as never
  const bare = { id: 'bare', label: 'Bare', active: true, detailFields: [cert] } as never

  it('a page is one of shops by its list of goods, not by its name', () => {
    expect([isShopPage(shops), isShopPage(eats), isShopPage(bare)]).toEqual([true, false, false])
  })

  it('a shop goes on the page of shops, anything else on the other, whichever stands first', () => {
    expect(hechsherPage([shops, eats], true)?.id).toBe('shops')
    expect(hechsherPage([shops, eats], false)?.id).toBe('eats')
    // One page with the field: everything goes on it.
    expect(hechsherPage([eats], true)?.id).toBe('eats')
    expect(hechsherPage([shops], false)?.id).toBe('shops')
    expect(hechsherPage([], true)).toBeNull()
  })

  it('a supermarket given by name goes on the page of shops; a restaurant doesn’t, though shops stand first', () => {
    expect(draftCategory({ name: 'Made-up Market', types: ['supermarket', 'food'] }, [shops, eats])?.category.id).toBe('shops')
    expect(draftCategory({ name: 'Made-up Grill', types: ['restaurant', 'food'] }, [shops, eats])?.category.id).toBe('eats')
    // A supermarket is a shop whatever counters it has (Google calls one a
    // supermarket, a bakery and a restaurant); a takeout with shelves is
    // somewhere to eat.
    expect(draftCategory({ name: 'Made-up Glatt', types: ['bakery', 'food', 'grocery_or_supermarket', 'restaurant', 'store', 'supermarket'] }, [shops, eats])?.category.id).toBe('shops')
    expect(draftCategory({ name: 'Made-up Express', types: ['food', 'grocery_or_supermarket', 'meal_takeaway', 'restaurant', 'store'] }, [shops, eats])?.category.id).toBe('eats')
    expect(draftCategory({ name: 'Made-up Grocery', types: ['food', 'grocery_or_supermarket', 'store'] }, [shops, eats])?.category.id).toBe('shops')
  })
})
