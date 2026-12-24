// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/philly',
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({ community: 'philly' }),
}))

vi.mock('@/lib/communityContext', async (real) => ({ ...(await real<object>()), useCommunitySlug: () => 'philly' }))

import { BrowseFoot } from '@/components/home/BrowseAll'
import PrivacyNote from '@/components/PrivacyNote'
import { readFileSync } from 'node:fs'

// Read from the source rather than imported: the list and the card pull in
// half the site, which outlives a jsdom test's teardown.
function constant(file: string, name: string): string {
  const m = readFileSync(`src/components/resources/${file}`, 'utf8').match(new RegExp(`export const ${name} =\\s*'([^']*)'`))
  if (!m) throw new Error(`${name} not found in ${file}`)
  return m[1]
}
const FLAT_LIST_CLASS = constant('DirectoryList.tsx', 'FLAT_LIST_CLASS')

afterEach(cleanup)

// Taken from WhatsApp (the user, Dec 12): links at a page's foot are quiet
// grey, not bold blue, and a phone's list sits on the page with no band
// behind it ("whatsapp has the same background black on its rows").
describe('quiet links and rows on the page', () => {
  it('draws About and Privacy at the home foot in grey', () => {
    render(<BrowseFoot communitySlug="philly" />)
    const nav = screen.getByRole('navigation', { name: 'About the guide' })
    expect(nav.className.split(' ')).toContain('text-slate-600')
    expect(nav.className).not.toMatch(/primary|blue|font-bold/)
  })

  it('draws the Privacy link under a form in grey', () => {
    render(<PrivacyNote short />)
    const link = screen.getByRole('link', { name: 'Privacy' })
    expect(link.className.split(' ')).toContain('text-slate-600')
    expect(link.className).not.toMatch(/primary|blue/)
  })

  it('gives the phone’s list no card colour behind it; the computer’s box keeps one', () => {
    const classes = FLAT_LIST_CLASS.split(' ')
    expect(classes).not.toContain('bg-white')
    expect(classes).toContain('desktop:bg-white')
  })

  it('gives each list row the page colour on a phone, card colour on a computer', () => {
    expect(constant('GenericListingCard.tsx', 'LIST_ROW_BG').split(' ')).toEqual(['bg-surface', 'desktop:bg-white'])
  })

  // Decoration is grey; blue is for what you press (Dec 12: "Grey icons,
  // keep Send"). About's and Privacy's icon circles, and You's + and Add pill.
  it('draws the icon circles and You’s add in grey with ink', () => {
    expect(readFileSync('src/components/pages/PageGlyph.tsx', 'utf8')).toMatch(/GLYPH_DOT_COLOURS = 'bg-slate-100 text-ink'/)
    expect(readFileSync('src/components/pages/PageGlyph.tsx', 'utf8')).not.toMatch(/bg-blue-50 text-blue-600/)
    expect(readFileSync('src/app/[community]/you/YouScreen.tsx', 'utf8')).toMatch(/ADD_TINT = 'cursor-pointer bg-slate-100 text-ink /)
  })
})
