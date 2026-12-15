import { describe, expect, it } from 'vitest'
import { canGoBackOnSite } from './backOnSite'

const origin = 'https://example.org'
const base = { historyLength: 3, lengthAtLoad: 3, referrer: '', origin }

describe('canGoBackOnSite', () => {
  it('goes by the Navigation API where there is one', () => {
    expect(canGoBackOnSite({ ...base, navigation: { canGoBack: true } })).toBe(true)
    // Another site behind this page: history has entries, the API says no.
    expect(canGoBackOnSite({ ...base, historyLength: 5, lengthAtLoad: 2, navigation: { canGoBack: false } })).toBe(false)
  })

  describe('without it (Safari before 26)', () => {
    it('has nothing behind a page opened on its own', () => {
      expect(canGoBackOnSite({ ...base, historyLength: 1, lengthAtLoad: 1 })).toBe(false)
    })
    it('has one of ours behind once the page has moved since it loaded', () => {
      expect(canGoBackOnSite({ ...base, historyLength: 4, lengthAtLoad: 3 })).toBe(true)
    })
    it('has one of ours behind a page opened from one of ours', () => {
      expect(canGoBackOnSite({ ...base, referrer: `${origin}/philly?sheet=search` })).toBe(true)
    })
    it('has another site behind a page opened from it, or from nowhere', () => {
      expect(canGoBackOnSite({ ...base, referrer: 'https://www.google.com/' })).toBe(false)
      expect(canGoBackOnSite(base)).toBe(false)
      expect(canGoBackOnSite({ ...base, referrer: 'not a url' })).toBe(false)
    })
  })
})
