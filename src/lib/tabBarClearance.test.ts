import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { TAB_BAR_CLEARANCE } from './tabBarClearance'

// The phone screens over the tab bar leave the bar's height plus the
// iPhone's safe area at their bottom, not a flat 96px, which left a gap
// under the footer in Safari (the user, Nov 14). The gap itself is checked
// in a real browser (e2e/phone-home.spec.ts); this keeps every screen on
// the one value.

const SCREENS = [
  'src/components/Landing.tsx',
  'src/app/[community]/[slug]/SlugScreen.tsx',
  'src/app/[community]/browse/BrowseScreen.tsx',
  'src/app/[community]/changes/ChangesScreen.tsx',
  'src/app/[community]/feedback/FeedbackScreen.tsx',
  'src/app/[community]/you/YouScreen.tsx',
  // About and Privacy ran under the bar until Nov 15 (the user: "getting cut off at the bottom").
  'src/components/pages/AboutDocument.tsx',
  'src/components/pages/PrivacyDocument.tsx',
]

describe('room for the tab bar', () => {
  // Since Dec 11 the bar floats; --tab-bar-top is its top edge, the safe
  // area included (globals.css).
  it('is the bar plus the safe area', () => {
    expect(TAB_BAR_CLEARANCE).toContain('var(--tab-bar-top)')
    const css = readFileSync('src/app/globals.css', 'utf8')
    expect(css).toMatch(/--tab-bar-gap:[^;]*env\(safe-area-inset-bottom\)/)
    expect(css).toMatch(/--tab-bar-top:\s*calc\(62px \+ var\(--tab-bar-gap\)\)/)
  })

  it.each(SCREENS)('%s leaves it, and no flat 96px', (file) => {
    const src = readFileSync(file, 'utf8')
    expect(src).toContain('${TAB_BAR_CLEARANCE}')
    expect(src).not.toMatch(/\bpb-24\b/)
  })
})
