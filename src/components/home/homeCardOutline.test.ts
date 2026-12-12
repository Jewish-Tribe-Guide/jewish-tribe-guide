import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { HOME_CARD_OUTLINE, LIFT_ON_GROUP_HOVER, LIFT_ON_HOVER } from './AnswerCard'

// Board J1b (Nov 11): every white card on the computer home carries a quiet
// grey outline all the time; under the pointer it lifts and the outline
// turns blue. One constant, so the cards can't drift apart.
const dir = __dirname
const read = (f: string) => readFileSync(join(dir, f), 'utf8')

describe('computer home card outline', () => {
  it('is a visible grey ring, and hover turns it blue and lifts the card', () => {
    expect(HOME_CARD_OUTLINE).toMatch(/\bring-1\b/)
    expect(HOME_CARD_OUTLINE).toMatch(/ring-slate-300/)
    expect(LIFT_ON_HOVER).toMatch(/hover:ring-primary/)
    expect(LIFT_ON_HOVER).toMatch(/hover:-translate-y/)
  })

  it('the group-hover lift is the same lift, for a picture inside a tile', () => {
    expect(LIFT_ON_GROUP_HOVER).toBe(LIFT_ON_HOVER.replaceAll('hover:', 'group-hover:'))
  })

  it.each([
    ['AnswerCard.tsx'],
    ['TrustBand.tsx'],
    ['SuggestListingCard.tsx'],
    // Not Landing.tsx or MapCard.tsx: Explore and the map are bands from
    // edge to edge since board W7l (Nov 15), with a line above and below
    // instead; Landing.test and MapCard.test check that. Explore's pictures
    // have the outline each (W2c, sections.tsx); Landing.test checks that.
  ])('%s uses the shared outline, not the old faint ring', (f) => {
    const src = read(f)
    expect(src).toContain('HOME_CARD_OUTLINE')
    expect(src).not.toContain('ring-slate-900/5')
  })
})

// Board K2 (Nov 11): the computer's footer is a white band, so the page
// ends; the phone keeps the page's grey (the user: "I'm ok with how it is
// for mobile").
describe('the footer', () => {
  // Dec 12: a shade off the page on the computer (--color-footer), the
  // page's own colour on a phone.
  it('is its own shade on the computer only', () => {
    const src = read('../SiteFooter.tsx')
    const footer = src.match(/<footer className="([^"]+)"/)![1]!.split(/\s+/)
    expect(footer).toContain('desktop:bg-footer')
    expect(footer).toContain('bg-surface')
  })
})
