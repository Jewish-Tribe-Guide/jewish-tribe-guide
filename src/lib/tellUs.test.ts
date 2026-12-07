import { describe, expect, it } from 'vitest'
import { TELL_US_EXAMPLES, tellUsPlaceholder } from './tellUs'

// What's read off a paste says what to paste there, by what it was opened
// for, with the place's own name (Oct 10), then what the site does with it
// (Oct 16). Anything else is Tell us, which rotates its examples (board P2).
describe('tellUsPlaceholder', () => {
  it('says what to paste for times or a menu, then that it will try to read it', () => {
    expect(tellUsPlaceholder({ times: true, about: { name: 'Mekor Habracha' } })).toBe('Paste Mekor Habracha’s email or newsletter for this week, or add a photo of it. We’ll try to read the times off it, for you to check.')
    expect(tellUsPlaceholder({ times: true })).toBe('Paste a shul’s email or newsletter for this week, or add a photo of it. We’ll try to read the times off it, for you to check.')
    expect(tellUsPlaceholder({ menu: true, about: { name: 'Shtetl' } })).toBe('Paste their menu or a link to it, or add photos of it. We’ll try to read the main dishes off it, for you to check.')
  })

  it('leaves Tell us to its own examples, with or without a listing', () => {
    expect(tellUsPlaceholder()).toBeUndefined()
    expect(tellUsPlaceholder({ about: { name: 'Spruce Market' } })).toBeUndefined()
  })

  it('never says AI', () => {
    for (const p of [tellUsPlaceholder({ times: true }), tellUsPlaceholder({ menu: true }), ...TELL_US_EXAMPLES]) expect(p).not.toMatch(/\bAI\b/)
  })
})
