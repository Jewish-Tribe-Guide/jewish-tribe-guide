import { describe, expect, it } from 'vitest'
import { fitTitleSize, headerTitleSize, SITE_NAME_STEPS, siteNameSize } from './headerTitleSize'

describe('headerTitleSize', () => {
  it('guesses big for a short title and smaller for a long one', () => {
    expect(headerTitleSize('Food')).toBe(22)
    expect(headerTitleSize('Philly Jewish Guide')).toBe(17)
    expect(headerTitleSize('Hospitality & Lodging Near Hospitals')).toBe(15)
  })
})

describe('fitTitleSize', () => {
  it('takes the biggest size that fits, and the smallest when none does', () => {
    // A title 8px wide per point of size, in 140px.
    expect(fitTitleSize((px) => px * 8 <= 140)).toBe(17)
    expect(fitTitleSize(() => true)).toBe(22)
    expect(fitTitleSize(() => false)).toBe(15)
  })
})

// The site's name beside the logo (the user, Dec 11: too small next to the
// big buttons and logo). 20 first, and the server's guess is 20 too, so a
// phone doesn't draw it at 17 and then grow it.
describe('the site’s name', () => {
  it('starts at 20, stepping to 17 and 15', () => {
    expect(SITE_NAME_STEPS).toEqual([20, 17, 15])
  })
  it('is guessed at 20 for a name like Philly Jewish Guide, smaller when long', () => {
    expect(siteNameSize('Philly Jewish Guide')).toBe(20)
    expect(siteNameSize('Upper West Side Jewish Guide')).toBe(15)
  })
})
