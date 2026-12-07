// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '@/test/renderWithProviders'
import { makeCategory } from '@/test/providerFixtures'
import { mockRouter } from '@/test/nextNavigationMock'
import SuggestListingCard from './SuggestListingCard'
import { LIFT_ON_HOVER } from './AnswerCard'
import { OPEN_ADD } from '@/lib/addHere'

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/test-community',
  useSearchParams: () => new URLSearchParams(),
}))

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

// Board G5b (Nov 11): on its own after the map, a heading, one line and one
// button that opens Tell us (tracker 115). No photo.
describe('SuggestListingCard', () => {
  // Board D5 A (the user, Dec 6): a Tell us card, and its line names all
  // three things Tell us takes: adding, fixing and what you think of the
  // site, so it reads as "tell us anything".
  it('is a Tell us card: adding, fixing or what you think, in words and no photo', () => {
    renderWithProviders(<SuggestListingCard />, { content: { categories: [makeCategory()] } })

    expect(screen.getByRole('heading', { name: 'Know something we don’t?' })).toBeInTheDocument()
    expect(screen.getByText('Add a place, fix one that’s wrong, or tell us what you think of the site. A person reads every one.')).toBeInTheDocument()
    expect(screen.getByTestId('home-suggest').querySelector('img')).toBeNull()
  })

  // The computer home's trust band already says "Kept up by the community";
  // the card said it again. Its label is now its job, as Stay in the Loop's
  // beside it is "Email updates" (the user, Nov 16).
  it('is labelled “Tell us”, not “Kept up by the community”', () => {
    renderWithProviders(<SuggestListingCard />, { content: { categories: [makeCategory()] } })
    expect(screen.getByText('Tell us', { selector: 'p' })).toBeInTheDocument()
    expect(screen.queryByText('Kept up by the community')).not.toBeInTheDocument()
  })

  // Tracker 115: Tell us is the one way in, so the card opens it (the
  // screen's own box, else the site's), once, from the button or anywhere
  // on the card. ContributePicker, its own kind list, is gone.
  it('opens Tell us, once, from the button or anywhere on the card', async () => {
    const user = userEvent.setup()
    const opened = vi.fn()
    document.addEventListener(OPEN_ADD, opened)
    try {
      renderWithProviders(<SuggestListingCard />, { content: { categories: [makeCategory()] } })
      expect(screen.getByTestId('home-suggest')).toHaveClass(...LIFT_ON_HOVER.split(' '))

      await user.click(screen.getByRole('button', { name: 'Tell us' }))
      expect(opened).toHaveBeenCalledTimes(1)
      await user.click(screen.getByRole('heading', { name: 'Know something we don’t?' }))
      expect(opened).toHaveBeenCalledTimes(2)
      expect(screen.queryByRole('dialog', { name: 'Add a listing' })).not.toBeInTheDocument()
    } finally {
      document.removeEventListener(OPEN_ADD, opened)
    }
  })

  // Board W7l (Nov 15): the page's quiet sign-off, so the map above stays
  // the bigger thing: a small heading and a small button, beside the words
  // once the card is 540px wide, stacked under that (jsdom has no layout;
  // the widths themselves are e2e/desktop-home-widths.spec.ts).
  it('is a quiet card: a small heading, side by side from 540px, stacked in a narrow box', () => {
    renderWithProviders(<SuggestListingCard />, { content: { categories: [makeCategory()] } })
    const box = screen.getByTestId('home-suggest')
    expect(box).toHaveClass('flex-col', '@[540px]:flex-row')
    expect(box).not.toHaveClass('@[920px]:min-h-[240px]')
    expect(box.parentElement).toHaveClass('@container')
    expect(screen.getByRole('heading', { name: 'Know something we don’t?' })).toHaveClass('text-[1.3125rem]')
    expect(screen.getByRole('button', { name: 'Tell us' })).toHaveClass('h-10')
  })
})
