// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import SheetWhenOpened from './SheetWhenOpened'

// The sheet's library stays out of the page's first download: nothing of
// it is asked for until a sheet opens, and once opened it stays, so it's
// there to slide away.
afterEach(cleanup)

describe('SheetWhenOpened', () => {
  const view = (open: boolean) => (
    <SheetWhenOpened isOpen={open} onClose={vi.fn()} title="Go to">
      <p>times</p>
    </SheetWhenOpened>
  )

  it('draws the sheet once it opens', async () => {
    const { rerender } = render(view(false))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    rerender(view(true))
    expect(await screen.findByRole('dialog', { name: 'Go to' })).toBeInTheDocument()
  })

  it('keeps it once opened, so closing has a sheet to close', async () => {
    const { rerender } = render(view(true))
    const dialog = await screen.findByRole('dialog', { name: 'Go to' })
    rerender(view(false))
    // Leaving or gone by its own doing, never dropped mid-slide by ours.
    expect(!dialog.isConnected || dialog.hasAttribute('data-ending-style') || dialog.hasAttribute('data-closed')).toBe(true)
    rerender(view(true))
    expect(await screen.findByRole('dialog', { name: 'Go to' })).toBeInTheDocument()
  })

  it('isn’t in the page’s first download: the sheet is imported only through here, lazily', async () => {
    const { readFileSync } = await import('node:fs')
    const { globSync } = await import('node:fs')
    const direct = globSync('src/**/*.{ts,tsx}').filter((f) => !/\.test\./.test(f) && f !== 'src/components/SheetWhenOpened.tsx' && /^import (?!type )[^\n]*from ['"](@\/components|\.)\/Sheet['"]/m.test(readFileSync(f, 'utf8')))
    expect(direct, 'import SheetWhenOpened, not Sheet, so the library loads when a sheet opens').toEqual([])
    expect(readFileSync('src/components/SheetWhenOpened.tsx', 'utf8')).toMatch(/preloadable<[^>]+>+\(\(\) => import\('\.\/Sheet'\)\)/)
  })
})
