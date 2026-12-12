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

  it('a listing’s round buttons are grey circles', () => {
    const src = read('src/components/resources/ListingView.tsx')
    expect(src).toMatch(/h-11 w-11 items-center justify-center rounded-full bg-slate-100/)
    expect(src).not.toMatch(/gap-1 text-primary/)
  })

  it('the search boxes are grey fills, not blue outlines', () => {
    for (const p of ['src/components/home/SearchBox.tsx', 'src/components/resources/CategoryAsk.tsx']) {
      expect(read(p), p).not.toMatch(/border-\[1\.5px\] border-primary/)
      expect(read(p), p).toMatch(/rounded-xl bg-slate-100/)
    }
  })
})
