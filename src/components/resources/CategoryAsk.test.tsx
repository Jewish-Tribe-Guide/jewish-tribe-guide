// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeCategory } from '@/test/providerFixtures'
import CategoryAsk from './CategoryAsk'
// The page-wide rule every search box goes by, as the root layout loads it.
import '@/lib/letGoOnDrag'

afterEach(() => cleanup())

const food = makeCategory({ id: 'food', label: 'Food', pluralLabel: 'Food' })

function drag(on: Element, from: number, to: number) {
  fireEvent.touchStart(on, { touches: [{ clientY: from }] })
  fireEvent.touchMove(on, { touches: [{ clientY: to }] })
}

// As home's search screen does (Dec 15): a finger dragging the page lets go
// of the box, so the keyboard goes down and more of the list shows.
describe('a category page’s search box', () => {
  it('lets go when the page is dragged; the words stay', () => {
    renderWithProviders(
      <div>
        <CategoryAsk category={food} search="pizza" onSearch={() => {}} />
        <ul data-testid="list"><li>A place</li></ul>
      </div>,
    )
    const box = screen.getByRole('searchbox')
    act(() => box.focus())
    drag(screen.getByTestId('list'), 300, 260)
    expect(box).not.toHaveFocus()
    expect(box).toHaveValue('pizza')
  })

  it('keeps the keyboard for a tap, and for a drag on the box itself', () => {
    renderWithProviders(
      <div>
        <CategoryAsk category={food} search="pizza" onSearch={() => {}} />
        <ul data-testid="list"><li>A place</li></ul>
      </div>,
    )
    const box = screen.getByRole('searchbox')
    act(() => box.focus())
    drag(screen.getByTestId('list'), 300, 296)
    expect(box).toHaveFocus()
    drag(box, 300, 200)
    expect(box).toHaveFocus()
  })
})
