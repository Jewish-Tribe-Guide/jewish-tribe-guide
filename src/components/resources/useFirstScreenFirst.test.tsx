// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { act } from 'react'
import { createRoot, hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { FIRST_SCREEN_ROWS, firstScreenSections, useFirstScreenFirst } from './useFirstScreenFirst'

// Food's 75 rows took about half a second to draw on a phone (Dec 6). A
// page opened from inside the site now draws about a screen of them, then
// the rest; a page built on the server keeps them all, from the first draw.

const ROWS = Array.from({ length: 75 }, (_, i) => i)

function List({ seen }: { seen: number[] }) {
  const drawn = useFirstScreenFirst()
  const rows = ROWS.slice(0, drawn)
  seen.push(rows.length)
  return (
    <ul>
      {rows.map((r) => (
        <li key={r}>{r}</li>
      ))}
    </ul>
  )
}

let root: Root | null = null
afterEach(() => {
  act(() => root?.unmount())
  root = null
  document.body.innerHTML = ''
})

describe('useFirstScreenFirst', () => {
  it('opened from inside the site, draws a screen of rows first, then all of them', async () => {
    const seen: number[] = []
    const el = document.createElement('div')
    document.body.append(el)
    root = createRoot(el)
    await act(async () => root!.render(<List seen={seen} />))
    expect(seen[0], 'the first draw').toBe(FIRST_SCREEN_ROWS)
    expect(seen.at(-1), 'once settled').toBe(75)
    expect(el.querySelectorAll('li')).toHaveLength(75)
  })

  it('built on the server, has every row in its HTML and never drops one on hydrating', async () => {
    const html = renderToString(<List seen={[]} />)
    expect(html.match(/<li>/g)).toHaveLength(75)

    const seen: number[] = []
    const el = document.createElement('div')
    el.innerHTML = html
    document.body.append(el)
    await act(async () => {
      root = hydrateRoot(el, <List seen={seen} />)
    })
    expect(seen.length).toBeGreaterThan(0)
    expect(seen.every((n) => n === 75), `rows drawn on each render: ${seen.join(', ')}`).toBe(true)
  })
})

describe('firstScreenSections', () => {
  const group = (key: string, n: number, hidden?: boolean) => ({ key, hidden, items: Array.from({ length: n }, (_, i) => `${key}${i}`) })

  it('counts down the page across groups, and holds back groups wholly below it', () => {
    const cut = firstScreenSections([group('a', 10), group('b', 10), group('c', 10)], 16)
    expect(cut.map((s) => s.items.length)).toEqual([10, 6, 0])
    expect(cut.map((s) => s.waits)).toEqual([false, false, true])
  })

  it('keeps a folded group’s line but holds back its rows, which take none of the count', () => {
    const cut = firstScreenSections([group('a', 4), group('b', 30, true), group('c', 20)], 16)
    expect(cut.map((s) => s.items.length)).toEqual([4, 0, 12])
    expect(cut.map((s) => s.waits)).toEqual([false, false, false])
  })

  it('draws everything, folded groups included, once the rest is in', () => {
    const sections = [group('a', 40), group('b', 30, true)]
    const cut = firstScreenSections(sections, Infinity)
    expect(cut.map((s) => s.items)).toEqual(sections.map((s) => s.items))
    expect(cut.some((s) => s.waits)).toBe(false)
  })

  it('never holds back an empty group', () => {
    expect(firstScreenSections([group('a', 20), group('b', 0)], 16)[1].waits).toBe(false)
  })
})
