// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import SearchPrompts from './SearchPrompts'

// jsdom lays nothing out, so each element is given a width: a chip 8px a
// letter plus 26 for its padding, "Try asking" 56, the row 343 unless given.
function widths(rowWidth = 343) {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
    if (this.hasAttribute('data-prompt-label')) return 56
    return this.hasAttribute('data-prompt') ? (this.textContent ?? '').length * 8 + 26 : 0
  })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(rowWidth)
}
const shown = () => screen.getAllByRole('button').map((b) => b.textContent)

describe('SearchPrompts', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('on a computer, the first always, even when nothing fits beside it', () => {
    widths(300)
    render(<SearchPrompts prompts={['Where can I get chalav yisroel milk?', 'Kosher wine']} onPick={() => {}} />)
    expect(shown()).toEqual(['Where can I get chalav yisroel milk?'])
  })

  it('on a computer, three', () => {
    render(<SearchPrompts prompts={['Next Shacharis', 'Food open now', 'Kosher wine', 'Shul near me']} onPick={() => {}} />)
    expect(shown()).toEqual(['Next Shacharis', 'Food open now', 'Kosher wine'])
  })

  // The user, Oct 16: on the desktop home the third wrapped to a second
  // line. A computer keeps one line too: one that doesn't fit gives way to
  // the next that does. Friday morning's set, in the hero's 585px row.
  it('on a computer, one line: a third that doesn’t fit gives way to one that does', () => {
    widths(585)
    render(<SearchPrompts prompts={['Where can I get challah?', 'Food open now', 'Where can I get chalav yisroel milk?', 'Kosher wine']} onPick={() => {}} />)
    expect(shown()).toEqual(['Where can I get challah?', 'Food open now', 'Kosher wine'])
  })
})
