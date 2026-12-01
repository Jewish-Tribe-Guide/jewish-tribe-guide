import { describe, expect, it } from 'vitest'
import type { CategoryConfig, CategoryField } from './categories'
import { sourceOfWatch } from './watchGroups'
import { linksToCheck } from './linkCheck'
import { leaveOutSwitchedOff, switchedOff } from './kosherListRun'
import { googleKeepsHours, googleWebsiteKey } from './syncListing'
import { LISTING_PAGE_WATCH_CREATOR } from './listingPageWatch'
import { NEWSLETTER_WATCH_CREATOR } from './newsletter'
import { MENU_WATCH_CREATOR, type Watch } from './watches'

// A page's switches (board J1) reach the nightly runs: each run leaves
// out a page's places for a source switched off there.

const watch = (over: Partial<Watch>) => ({ id: 'w', communityId: 'c', kind: 'website', url: 'https://shul.org/times', resourceId: 'r1', label: '', active: true, createdBy: 'admin', ...over }) as Watch

describe('sourceOfWatch: which of a field’s sources a place’s watch is', () => {
  it('names each source a page can switch off', () => {
    expect(sourceOfWatch(watch({ createdBy: LISTING_PAGE_WATCH_CREATOR }))).toBe('site')
    expect(sourceOfWatch(watch({ createdBy: MENU_WATCH_CREATOR }))).toBe('menus')
    expect(sourceOfWatch(watch({ createdBy: NEWSLETTER_WATCH_CREATOR, url: 'mailto:office@shul.org' }))).toBe('emails')
    expect(sourceOfWatch(watch({ url: 'https://refuah.com/hospitals/abcdefghijklmnopqrstuvwx' }))).toBe('hospitals')
  })
  it('a watch added by hand is no field’s', () => {
    expect(sourceOfWatch(watch({}))).toBeNull()
  })
})

const field = (over: Partial<CategoryField>): CategoryField => ({ key: 'k', label: 'K', type: 'text', ...over }) as CategoryField

describe('the Sunday link check', () => {
  const menu = field({ key: 'menu', label: 'Menu', type: 'url' })
  const place = { id: 'p', details: { menu: 'https://menu.example/' } }
  it('checks a link field', () => {
    expect(linksToCheck(place, { detailFields: [menu] }, [])).toHaveLength(1)
  })
  it('leaves out a field its page switched the check off for', () => {
    expect(linksToCheck(place, { detailFields: [{ ...menu, watchOff: ['links'] }] }, [])).toEqual([])
  })
})

describe('the kosher lists', () => {
  const hechsher = field({ key: 'kosherCert', label: 'Hechsher', type: 'select' })
  const pages: Pick<CategoryConfig, 'id' | 'detailFields'>[] = [
    { id: 'restaurant', detailFields: [hechsher] },
    { id: 'bakery', detailFields: [{ ...hechsher, watchOff: ['kosher:keystone'] }] },
  ]
  it('knows the pages that switched a list off', () => {
    expect([...switchedOff(pages, 'keystone')]).toEqual(['bakery'])
    expect([...switchedOff(pages, 'mekor')]).toEqual([])
  })
  it('leaves out that list’s findings for those pages’ places, new places too', () => {
    const findings = [
      { kind: 'changed', listing: { category: 'restaurant' } },
      { kind: 'changed', listing: { category: 'bakery' } },
      { kind: 'new', category: 'bakery' },
    ]
    expect(leaveOutSwitchedOff(findings, pages, 'keystone')).toEqual([findings[0]])
    expect(leaveOutSwitchedOff(findings, pages, 'mekor')).toEqual(findings)
  })
})

describe('Google', () => {
  const website = field({ key: 'website', label: 'Website', type: 'url' })
  const hours = field({ key: 'hours', label: 'Hours', type: 'hours' })
  it('writes the website and hours while the page keeps Google on', () => {
    expect(googleWebsiteKey({ detailFields: [website] })).toBe('website')
    expect(googleKeepsHours({ detailFields: [hours] })).toBe(true)
  })
  it('leaves them alone on a page that switched Google off for them', () => {
    expect(googleWebsiteKey({ detailFields: [{ ...website, watchOff: ['google'] }] })).toBeUndefined()
    expect(googleKeepsHours({ detailFields: [{ ...hours, watchOff: ['google'] }] })).toBe(false)
  })
})
