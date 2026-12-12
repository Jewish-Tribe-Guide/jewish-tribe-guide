import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Too much blue (the user, Dec 12: "Too much blue", then "build labels and
// the blue"). Blue stays on the active tab, a chosen filter, the search
// glass and the button that sends; a listing's links, its round buttons,
// the search box's outline and the header's Tell us are ink and grey.
const read = (p: string) => readFileSync(p, 'utf-8')

describe('less blue', () => {
  it('a listing’s links are underlined ink, not blue', () => {
    for (const p of ['src/components/resources/ListingView.tsx', 'src/components/resources/FieldsBox.tsx']) {
      expect(read(p), p).not.toMatch(/text-primary hover:underline/)
      expect(read(p), p).toMatch(/text-ink underline decoration-slate-300/)
    }
  })

  // Grey tiles since the WhatsApp-style top (Dec 12), not round circles.
  it('a listing’s buttons are grey tiles', () => {
    const src = read('src/components/resources/ListingView.tsx')
    expect(src).toMatch(/rounded-xl bg-slate-100/)
    expect(src).not.toMatch(/gap-1 text-primary/)
  })

  it('the search boxes are grey fills, not blue outlines', () => {
    for (const p of ['src/components/home/SearchBox.tsx', 'src/components/resources/CategoryAsk.tsx']) {
      expect(read(p), p).not.toMatch(/border-\[1\.5px\] border-primary/)
      expect(read(p), p).toMatch(/rounded-xl bg-slate-100/)
    }
  })
})

// The user, Dec 12: Share my live location, Show N listings, All N items and
// Ask in a WhatsApp group were "still blue". Greying them all was drawn
// beside the blue (board accent-blue): the user kept the blue on the
// buttons ("I actually mostly like what we have today"), with All N items
// and the Add under Ask in plain words.
describe('blue buttons, plain words, Dec 12', () => {
  it('Share my live location stays blue', () => {
    const src = read('src/components/home/LocationControl.tsx')
    expect(src).toMatch(/border-primary\/30 bg-primary\/5 py-2\.5 text-sm font-semibold text-primary/)
  })

  it('the Filters sheet’s Show button is blue, and All N items and Clear all are ink', () => {
    const src = read('src/components/resources/FiltersSheet.tsx')
    expect(src).toMatch(/rounded-xl bg-primary text-\[0\.96875rem\] font-bold text-white/)
    expect(src).not.toMatch(/font-bold text-primary hover:underline/)
  })

  it('Ask in a WhatsApp group is blue, and the Add under it ink', () => {
    const ask = read('src/components/home/AskTheGroup.tsx')
    expect(ask).toMatch(/bg-primary text-\[0\.9375rem\] font-bold text-white/)
    expect(ask).not.toMatch(/text-primary-dark/)
    expect(read('src/components/TellUsSheet.tsx')).toMatch(/border-\[1\.5px\] border-primary text-\[0\.9375rem\] font-bold text-primary/)
  })

  it('a set location’s pin cuts its dot out rather than painting it white', () => {
    const src = read('src/components/icons.tsx')
    expect(src).not.toMatch(/fill: 'white', stroke: 'none'/)
    expect(src).toMatch(/fillRule="evenodd"/)
  })
})
