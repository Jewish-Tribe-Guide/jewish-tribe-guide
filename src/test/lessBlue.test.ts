import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Too much blue (the user, Dec 12: "Too much blue", then "build labels and
// the blue"). Blue stays on the active tab, a chosen filter, the search
// glass and the button that sends; a listing's links, its round buttons,
// the search box's outline and the header's Tell us are ink and grey.
const read = (p: string) => readFileSync(p, 'utf-8')

describe('less blue', () => {
  // No underline either (the user, Dec 13, board contacts-underline-dec13:
  // "Off everywhere"): the icon beside each says it's a phone or a site.
  it('a listing’s links are ink with no underline, not blue', () => {
    for (const p of ['src/components/resources/ListingView.tsx', 'src/components/resources/FieldsBox.tsx']) {
      expect(read(p), p).not.toMatch(/text-primary hover:underline/)
      expect(read(p), p).not.toMatch(/\bunderline decoration-slate-300/)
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
      // A grey fill; the search screen's band rounds it into a pill (S8c).
      expect(read(p), p).toMatch(/rounded-xl bg-slate-100|bg-slate-100 pl-3/)
    }
  })
})

// The user, Dec 12: Share my live location, Show N listings, All N items and
// Ask in a WhatsApp group were "still blue". Greying them all was drawn
// beside the blue (board accent-blue): the user kept the blue on the
// buttons ("I actually mostly like what we have today"), with All N items
// and the Add under Ask in plain words.
describe('blue buttons, plain words, Dec 12', () => {
  // Share my live location was the first of them, a blue button in the
  // location box. Since Dec 24 it's "Use current location", a row of Set
  // location's list (boards T1 to T3, which the user said to build): in
  // ink, and the place in use on grey, as what's chosen never is blue.
  it('Set location’s rows are ink, the one in use on grey', () => {
    const src = read('src/components/home/LocationControl.tsx')
    expect(src).not.toMatch(/Share my live location/)
    expect(src).not.toMatch(/text-primary|bg-primary/)
    expect(src).toMatch(/on \? 'bg-slate-100' : ''/)
  })

  it('the Filters sheet’s Show button is blue, and All N items and Clear all are ink', () => {
    const src = read('src/components/resources/FiltersSheet.tsx')
    expect(src).toMatch(/rounded-xl bg-primary text-\[0\.96875rem\] font-bold text-white/)
    expect(src).not.toMatch(/font-bold text-primary hover:underline/)
  })

  // Ask went ink on Dec 15 with board S5's look, and back to blue the same
  // day (the user: "I think blue is better"); the Add under it stays ink.
  it('Ask in a WhatsApp group is blue, and the Add under it ink', () => {
    const ask = read('src/components/home/AskTheGroup.tsx')
    expect(ask).toMatch(/rounded-full bg-primary px-4 text-\[0\.875rem\] font-semibold text-white/)
    expect(ask).not.toMatch(/bg-ink|text-primary/)
    expect(read('src/components/TellUsSheet.tsx')).toMatch(/border-\[1\.5px\] border-primary text-\[0\.9375rem\] font-bold text-primary/)
  })

  it('a set location’s pin cuts its dot out rather than painting it white', () => {
    const src = read('src/components/icons.tsx')
    expect(src).not.toMatch(/fill: 'white', stroke: 'none'/)
    expect(src).toMatch(/fillRule="evenodd"/)
  })
})

// The colour rule everywhere (the user, Dec 13: "Earlier today" on
// Minyanim and the number on Filters were blue; "Yes" to making them black
// and going through the rest). Blue is for Send, each main button (filled
// or outlined in blue) and a link in a sentence (src/lib/chosen.ts). A
// button that is only words, or that shows more, is ink; what's chosen or
// open is ink (CHOSEN), never blue.
describe('the colour rule on the public site', () => {
  const files = execSync('git ls-files src/components src/app', { encoding: 'utf-8' })
    .split('\n')
    .filter((f) => f.endsWith('.tsx') && !f.includes('.test.') && !f.includes('/admin') && !f.startsWith('src/app/inbox/'))
  // A link in a sentence: the words around it say what it does.
  const IN_A_SENTENCE = [
    'src/components/TurnstileWidget.tsx: Try again',
    'src/components/ZmanimBody.tsx: open-location',
    'src/components/resources/DistanceNote.tsx: ',
    'src/components/resources/QuestionCard.tsx: api.undo',
    'src/components/TellUsItems.tsx: ml-1 cursor-pointer',
    'src/components/changes/ChangeRow.tsx: and {more',
    // "Started by two friends · how it works" (the user, Dec 13:
    // "Blue words are the link").
    'src/components/home/HomeTitle.tsx: how-we-keep-it-current',
  ]
  // The tag up to the end of the class string that has the blue in it.
  const classes = (text: string) => {
    const at = text.indexOf('text-primary')
    const end = text.slice(at).search(/["`]/)
    return text.slice(0, end < 0 ? undefined : at + end)
  }
  const blue = (f: string) => {
    const src = readFileSync(f, 'utf-8')
    const out: { tag: string; text: string }[] = []
    for (const m of src.matchAll(/(?<![\w:-])text-primary\b(?![-/])/g)) {
      const start = src.lastIndexOf('<', m.index)
      out.push({ tag: /^<([A-Za-z.]+)/.exec(src.slice(start))?.[1] ?? '', text: src.slice(start, m.index + 400) })
    }
    return out
  }

  it('a button of words alone, or that shows more, is ink, not blue', () => {
    const wrong = files.flatMap((f) =>
      blue(f)
        .filter(({ tag, text }) => tag === 'button' && !/border-primary\b|bg-primary(?![\w/-])/.test(classes(text)))
        .filter(({ text }) => !IN_A_SENTENCE.some((k) => k.startsWith(`${f}: `) && text.includes(k.slice(f.length + 2))))
        .map(({ text }) => `${f}: ${text.slice(0, 90).replace(/\s+/g, ' ')}`),
    )
    expect(wrong).toEqual([])
  })

  it('what is chosen or open is never blue', () => {
    const wrong = files.flatMap((f) =>
      [...readFileSync(f, 'utf-8').matchAll(/\?\s*['`][^'`]*((?<![\w:-])text-primary\b(?![-/])|bg-primary text-white)[^'`]*['`]\s*:/g)]
        // WhatsApp's Join is a group's one main button, not a choice.
        .filter((m) => !readFileSync(f, 'utf-8').slice(Math.max(0, m.index - 40), m.index).includes('isWhatsApp'))
        .map((m) => `${f}: ${m[0].replace(/\s+/g, ' ')}`),
    )
    expect(wrong).toEqual([])
  })

  it('the number on Filters is the button’s own colours, not blue', () => {
    for (const p of ['src/components/resources/ListHeading.tsx', 'src/components/map/mapChips.tsx']) {
      expect(read(p), p).not.toMatch(/rounded-full bg-white px-1 text-\[0\.6875rem\][^"]*text-primary/)
    }
  })
})
