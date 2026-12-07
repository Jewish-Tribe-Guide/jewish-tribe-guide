// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/renderWithProviders'
import { mockRouter } from '@/test/nextNavigationMock'
import { SITE_SETTINGS_DEFAULTS } from '@/lib/siteSettings'
import SiteFooter from './SiteFooter'
import userEvent from '@testing-library/user-event'
import { OPEN_ADD } from '@/lib/addHere'

vi.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/test-community',
  useSearchParams: () => new URLSearchParams(),
}))

afterEach(() => cleanup())

// Board D4b (tracker 115): under "Know something we don't?", one link,
// Tell us, opening the same box as the header's. The line naming Edit
// listing and "+ Add" and the bottom-right "Send a note" are gone.
describe('SiteFooter — Tell us', () => {
  it('invites what people know, with one Tell us that opens the box', async () => {
    const opened = vi.fn()
    document.addEventListener(OPEN_ADD, opened)
    try {
      renderWithProviders(<SiteFooter year={2026} />, {
        content: { settings: { ...SITE_SETTINGS_DEFAULTS, feedbackEnabled: true } },
      })
      expect(screen.getByText('Know something we don’t?')).toBeInTheDocument()
      expect(screen.queryByText(/wrong or missing/i)).not.toBeInTheDocument()
      expect(screen.queryByText(/A person checks each one/)).not.toBeInTheDocument()
      expect(screen.queryByRole('link', { name: /Send a note/ })).not.toBeInTheDocument()
      await userEvent.setup().click(screen.getByRole('button', { name: 'Tell us →' }))
      expect(opened).toHaveBeenCalledTimes(1)
    } finally {
      document.removeEventListener(OPEN_ADD, opened)
    }
  })
})
