// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import SearchBox from './SearchBox'

// The search glass is grey, as WhatsApp's is (the user, Dec 12: "magnifying
// glass in search not being blue"): the box is a place to type, not a
// button. A category page's glass is grey already (GenericDirectory.test).
describe('the home search box', () => {
  it.each([false, true])('draws its glass grey, not blue (on a photo: %s)', (onPhoto) => {
    const { container } = render(<SearchBox look="box" onPhoto={onPhoto} query="" onQueryChange={() => {}} onSubmit={() => {}} placeholder="Ask" />)
    const glass = container.querySelector('svg')!.getAttribute('class')!
    expect(glass).toContain('text-slate-600')
    expect(glass).not.toMatch(/primary|blue/)
  })

  // Dec 12: focused, the box is a slightly darker grey outline, not a blue
  // ring; blue is for links and the one main button.
  it('outlines itself grey, not blue, while you type', () => {
    const { container } = render(<SearchBox look="box" query="" onQueryChange={() => {}} onSubmit={() => {}} placeholder="Ask" />)
    const box = (container.firstElementChild as HTMLElement).className
    expect(box).toMatch(/focus-within:ring-slate-400/)
    expect(box).not.toMatch(/primary/)
  })
})
