// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { fireEvent } from '@testing-library/react'
import { letGoOnDrag } from './letGoOnDrag'

let off: () => void = () => {}
beforeAll(() => {
  off = letGoOnDrag(document)
  return () => off()
})
afterEach(() => {
  document.body.innerHTML = ''
})

function drag(on: Element, from: number, to: number) {
  fireEvent.touchStart(on, { touches: [{ clientY: from }] })
  fireEvent.touchMove(on, { touches: [{ clientY: to }] })
}

/** A page with one box and a list under it. */
function page(box: string) {
  document.body.innerHTML = `${box}<ul data-testid="list"><li>A place</li></ul>`
  const input = document.querySelector('input')!
  input.focus()
  return { input, list: document.querySelector('[data-testid="list"]')! }
}

// Dec 15: "that go off of search whenever you scroll stuff should be
// everywhere". Every search box lets go on a drag, whichever screen it's on.
describe('every search box lets go when the page is dragged', () => {
  it.each([
    ['a search box', '<input type="search" value="pizza">'],
    ['a box whose keyboard says Search', '<input type="text" enterkeyhint="search" value="pizza">'],
  ])('%s: the keyboard goes down, the words stay', (_, html) => {
    const { input, list } = page(html)
    drag(list, 300, 260)
    expect(document.activeElement).not.toBe(input)
    expect(input.value).toBe('pizza')
  })

  it('in a dialog, the focus stays in the dialog', () => {
    document.body.innerHTML = '<div role="dialog"><input type="search"><ul data-testid="list"><li>A</li></ul></div>'
    const input = document.querySelector('input')!
    input.focus()
    drag(document.querySelector('[data-testid="list"]')!, 300, 200)
    expect(document.activeElement).toBe(document.querySelector('[role="dialog"]'))
  })

  it('keeps the keyboard for a tap, and for a drag on the box itself', () => {
    const { input, list } = page('<input type="search">')
    drag(list, 300, 296)
    expect(document.activeElement).toBe(input)
    drag(input, 300, 200)
    expect(document.activeElement).toBe(input)
  })

  it('leaves a form’s own fields alone', () => {
    const { input, list } = page('<input type="text" aria-label="Name">')
    drag(list, 300, 200)
    expect(document.activeElement).toBe(input)
  })
})
