import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { LISTING_GROUP_CLASS } from '@/components/resources/listingParts'

// Board flat-lists (the user, Dec 11): the public site is white, as
// WhatsApp's chat list is: the page, the header, the listing's sheet; on a
// computer too since board desktop-white-2 (Dec 11). The admin's phone pages
// are white, a computer's admin grey. The page colour is one token
// (--color-surface), turned white by a rule that only matches while the
// layout's marker is on the page.
const css = readFileSync('src/app/globals.css', 'utf-8')
const layout = readFileSync('src/app/[community]/layout.tsx', 'utf-8')

describe('a phone’s public pages are white', () => {
  it('the surface token turns white under the public layout, on a computer as on a phone (Dec 11)', () => {
    // At the top level, outside any @media: the rule holds at every width.
    const top = css.replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '')
    expect(top).toMatch(/:root:has\(\[data-public-site\]\) \{\s*--color-surface: #fff;/)
    expect(layout).toMatch(/className="contents"\s+data-public-site/)
  })

  it('the admin’s phone pages are white too, a computer’s grey (the user, Dec 11)', () => {
    const admin = readFileSync('src/app/admin/[community]/layout.tsx', 'utf-8')
    expect(admin).toMatch(/className="contents"\s+data-admin-site/)
    expect(admin).not.toContain('data-public-site')
    expect(css).toMatch(/@media \(max-width: 639px\), \(max-height: 639px\) \{\s*:root:has\(\[data-admin-site\]\) \{\s*--color-surface: #fff;/)
    const top = css.replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '')
    expect(top).not.toMatch(/:root:has\(\[data-admin-site\]\)/)
  })

  it('the admin’s chips are the list’s chips, its boxes the listing’s cards (Dec 11)', async () => {
    const ui = readFileSync('src/components/admin/AdminUI.tsx', 'utf-8')
    const filters = readFileSync('src/components/admin/PlacesFilters.tsx', 'utf-8')
    for (const src of [ui, filters]) {
      expect(src).toMatch(/headingButton\(/)
      expect(src).not.toMatch(/h-11[^']*rounded-\[10px\] border/)
    }
    expect(ui).toMatch(/export const ADMIN_CARD = /)
    const { ADMIN_CARD } = await import('@/components/admin/AdminUI')
    expect(ADMIN_CARD.split(' ')).toEqual(expect.arrayContaining(['rounded-2xl', 'border', 'border-slate-200', 'bg-white', 'shadow-[0_1px_3px_rgba(15,23,42,0.06)]', 'desktop:shadow-none']))
  })

  it('a listing’s groups are white cards on the white sheet, as the Cards view’s (Dec 11)', () => {
    const classes = LISTING_GROUP_CLASS.split(' ')
    // board listing-cards: the Cards view's outline and corners on every
    // screen, a soft shadow on a phone only; no line from edge to edge.
    expect(classes).toEqual(expect.arrayContaining(['rounded-2xl', 'border', 'border-slate-200', 'bg-white', 'px-3.5', 'shadow-[0_1px_3px_rgba(15,23,42,0.06)]']))
    expect(classes.filter((c) => c.startsWith('desktop:'))).toEqual(['desktop:px-4', 'desktop:shadow-none'])
    expect(classes).not.toContain('phone-edge-line')
    expect(css).not.toContain('phone-edge-line')
  })
})

describe('a category page on a phone', () => {
  it('starts 16px under the header, now the distance line is gone (Dec 11)', () => {
    const src = readFileSync('src/app/[community]/[slug]/SlugScreen.tsx', 'utf8')
    expect(src).toMatch(/export const SLUG_MAIN_TOP = 'pt-4 desktop:pt-8'/)
    expect(src).toMatch(/<main key=\{slug\} className=\{`[^`]*\$\{SLUG_MAIN_TOP\}/)
  })
})

describe('Filters, Map and Sort above a list', () => {
  it('are 32px white chips with a hairline and ink words (Dec 12: too much blue), a tap still landing across 44px (Dec 11)', async () => {
    const { headingButton } = await import('@/components/resources/SortMenu')
    const off = headingButton().split(' ')
    expect(off).toEqual(expect.arrayContaining(['h-8', 'tap-44', 'bg-white', 'text-ink', 'shadow-[0_0_0_1px_rgba(15,23,42,0.12)]']))
    expect(off.filter((c) => c === 'border' || c.startsWith('border-') || c === 'h-10')).toEqual([])
    expect(headingButton(true).split(' ')).toEqual(expect.arrayContaining(['h-8', 'bg-ink', 'text-(--color-white)']))
    const src = readFileSync('src/components/resources/MinyanSwitch.tsx', 'utf8')
    expect(src).toMatch(/tap-44 h-8 /)
    expect(src).not.toMatch(/h-\[38px\]|border-slate-300|bg-slate-100/)
    expect(src).toMatch(/bg-white \$\{CHIP_LINE\}/)
    expect(src).toMatch(/text-ink hover:bg-slate-50/)
    expect(headingButton()).not.toMatch(/text-primary/)
  })
})
