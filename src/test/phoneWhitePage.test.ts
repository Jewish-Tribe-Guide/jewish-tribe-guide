import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { LISTING_GROUP_CLASS } from '@/components/resources/listingParts'

// Board flat-lists (the user, Dec 11): on a phone the public site is white,
// as WhatsApp's chat list is: the page, the header, the listing's sheet. A
// computer keeps its grey, and so does the admin on a phone. The page
// colour is one token (--color-surface), turned white by a rule that only
// matches while the public layout's marker is on the page.
const css = readFileSync('src/app/globals.css', 'utf-8')
const layout = readFileSync('src/app/[community]/layout.tsx', 'utf-8')

describe('a phone’s public pages are white', () => {
  it('the surface token turns white on a phone, only under the public layout', () => {
    const rule = css.match(/@media \(max-width: 639px\), \(max-height: 639px\) \{\s*:root:has\(\[data-public-site\]\) \{\s*--color-surface: #fff;/)
    expect(rule).not.toBeNull()
    expect(layout).toMatch(/className="contents"\s+data-public-site/)
  })

  it('the admin layout carries no marker, so it stays grey', () => {
    expect(readFileSync('src/app/admin/[community]/layout.tsx', 'utf-8')).not.toContain('data-public-site')
  })

  it('a listing’s groups are flat with a line under them on a phone, boxes on a computer', () => {
    const classes = LISTING_GROUP_CLASS.split(' ')
    // The line runs edge to edge (the user, Dec 11: "let's try full width
    // line"), drawn past the sheet's padding, not an inset border.
    expect(classes).toContain('phone-edge-line')
    expect(classes).not.toContain('border-b')
    expect(css).toMatch(/@utility phone-edge-line \{\s*@media \(max-width: 639px\), \(max-height: 639px\) \{[\s\S]*?left: calc\(50% - 50cqw\);\s*right: calc\(50% - 50cqw\);/)
    expect(classes).not.toContain('border')
    expect(classes).not.toContain('rounded-2xl')
    expect(classes).toEqual(expect.arrayContaining(['desktop:border', 'desktop:rounded-2xl', 'desktop:px-4']))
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
  it('are 32px white chips with a hairline and blue words, a tap still landing across 44px (Dec 11)', async () => {
    const { headingButton } = await import('@/components/resources/SortMenu')
    const off = headingButton().split(' ')
    expect(off).toEqual(expect.arrayContaining(['h-8', 'tap-44', 'bg-white', 'text-primary', 'shadow-[0_0_0_1px_rgba(15,23,42,0.12)]']))
    expect(off.filter((c) => c === 'border' || c.startsWith('border-') || c === 'h-10')).toEqual([])
    expect(headingButton(true).split(' ')).toEqual(expect.arrayContaining(['h-8', 'bg-primary', 'text-white']))
    const src = readFileSync('src/components/resources/MinyanSwitch.tsx', 'utf8')
    expect(src).toMatch(/tap-44 h-8 /)
    expect(src).not.toMatch(/h-\[38px\]|border-slate-300|bg-slate-100/)
    expect(src).toMatch(/bg-white \$\{CHIP_LINE\}/)
    expect(src).toMatch(/'text-primary hover:bg-slate-50'/)
  })
})
