import { describe, expect, it } from 'vitest'
import { oneOf, quoteOn, saysNo } from './quoteCheck'

const page = 'Welcome to Mekor.\nWe are a vibrant, inclusive “Modern Orthodox” community — in Center City.\nבשר בית יוסף'

describe('quoteOn', () => {
  it('finds the page’s words whatever the quote marks, dashes and spacing', () => {
    expect(quoteOn('a vibrant, inclusive "Modern Orthodox" community - in  Center City', [page])).toBe('on')
    expect(quoteOn('בשר בית יוסף', ['other', page])).toBe('on')
  })

  it('refuses words that aren’t on any page, and a quote too short to mean anything', () => {
    expect(quoteOn('affiliated with the Orthodox Union', [page])).toBe('not')
    expect(quoteOn('', [page])).toBe('not')
    expect(quoteOn('a', [page])).toBe('not')
    expect(quoteOn(null, [page])).toBe('not')
  })

  it('says a quote read off a picture can’t be checked, and never calls it found', () => {
    expect(quoteOn('Kosher Dairy Catering', [], { pictures: true })).toBe('unseen')
    expect(quoteOn('Kosher Dairy Catering', [page], { pictures: true })).toBe('unseen')
    expect(quoteOn('Modern Orthodox', [page], { pictures: true })).toBe('on')
  })
})

describe('saysNo', () => {
  it('needs words that say no', () => {
    expect(saysNo('The Cojab Mikvah operates exclusively as a women’s mikvah.')).toBe(true)
    expect(saysNo('We do not allow Toiveling in our Mikveh.')).toBe(true)
    expect(saysNo('A warm and inviting space for women in Cherry Hill')).toBe(false)
    expect(saysNo('Notes for women')).toBe(false)
  })
})

describe('oneOf', () => {
  const choices = ['Orthodox', 'Conservative', 'Sephardi (Edot HaMizrach)']
  it('gives the choice as the field writes it, or nothing', () => {
    expect(oneOf('orthodox ', choices)).toBe('Orthodox')
    // The choice inside a few more words is that choice (Dec 22: B'nai
    // Abraham's "an Orthodox congregation" was thrown out).
    expect(oneOf('an Orthodox congregation', choices)).toBe('Orthodox')
    expect(oneOf('Modern Orthodox', choices)).toBe('Orthodox')
    expect(oneOf('Modern Orthodox', [...choices, 'Modern Orthodox'])).toBe('Modern Orthodox')
    // Not one it says no to, not two at once, not part of another word.
    expect(oneOf('non-Orthodox', choices)).toBeNull()
    expect(oneOf('not Orthodox', choices)).toBeNull()
    expect(oneOf('Orthodox and Conservative', [...choices, 'Conservative'])).toBeNull()
    expect(oneOf('Unorthodox', choices)).toBeNull()
    expect(oneOf('Traditional', choices)).toBeNull()
    expect(oneOf('', choices)).toBeNull()
    expect(oneOf(undefined, choices)).toBeNull()
  })
})
