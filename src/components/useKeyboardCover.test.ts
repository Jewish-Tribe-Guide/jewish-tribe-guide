import { describe, expect, it } from 'vitest'
import { keyboardCover } from './useKeyboardCover'

const view = (height: number, offsetTop = 0) => ({ height, offsetTop }) as VisualViewport

describe('keyboardCover', () => {
  it('is what the keyboard hides of the page’s foot', () => {
    expect(keyboardCover({ innerHeight: 812, visualViewport: view(472) })).toBe(340)
  })

  it('counts a page the keyboard pushed up', () => {
    // The part in view starts 100px down the page and is 400 tall: the last 312 are covered.
    expect(keyboardCover({ innerHeight: 812, visualViewport: view(400, 100) })).toBe(312)
  })

  it('is nothing with no keyboard, where the page itself shrinks, or for the browser’s own bars', () => {
    expect(keyboardCover({ innerHeight: 812, visualViewport: view(812) })).toBe(0)
    expect(keyboardCover({ innerHeight: 472, visualViewport: view(472) })).toBe(0)
    expect(keyboardCover({ innerHeight: 812, visualViewport: view(770) })).toBe(0)
    expect(keyboardCover({ innerHeight: 812, visualViewport: null })).toBe(0)
  })
})
