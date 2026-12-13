// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { DEFAULT_MOBILE_TABS, type MobileTabConfig } from '@/lib/siteSettings'
import MobileTabBar from './MobileTabBar'

// The tabs the Today home is meant to go with: Today · Map · Browse, set in
// the admin's tab editor (the home tab keeps its 'categories' target).
const todayTabs: MobileTabConfig[] = [
  { id: 'categories', label: 'Today', target: 'categories' },
  { id: 'map', label: 'Map', target: 'map' },
  { id: 'browse', label: 'Browse', target: 'browse' },
]

afterEach(() => cleanup())

/** The tab's icon, as the outline of its first shape. */
const iconOf = (name: string) => screen.getByRole('button', { name }).querySelector('svg')?.firstElementChild?.outerHTML

// Dec 11 (board phone-layout, take 1): the bar floats, rounded, 14px in
// from the edges and lifted off the bottom, nearly solid white with a
// shadow so it still stands out (BarNew15, Nov 1: the old light,
// see-through one went unnoticed). The current tab's icon sits in a
// tinted pill. A class check, as jsdom has no layout or colours.
describe('the bar’s look', () => {
  it('floats: rounded, in from the edges, off the bottom, with a shadow', () => {
    render(<MobileTabBar mode="browse" tabs={todayTabs} onSelect={vi.fn()} />)
    const nav = screen.getByRole('navigation', { name: 'Primary' })
    for (const c of ['fixed', 'inset-x-3.5', 'bottom-[var(--tab-bar-gap)]', 'h-[62px]', 'rounded-[31px]', 'bg-white/[0.86]']) {
      expect(nav.className.split(' ')).toContain(c)
    }
    // A short, faint shadow and a hairline (board bar-shadow, Dec 11): the
    // old 0_10px_30px at 0.18 greyed the Map's strip under the bar.
    expect(nav.className.split(' ')).toContain('shadow-[0_2px_8px_rgba(15,23,42,0.08),0_0_0_1px_rgba(15,23,42,0.08)]')
    expect(nav.className).not.toContain('inset-x-0')
    expect(nav.className).not.toContain('border-t')
  })

  it('puts the current tab’s icon and word in one grey pill, in ink, at WhatsApp’s size (Dec 11, 12)', () => {
    render(<MobileTabBar mode="browse" tabs={todayTabs} onSelect={vi.fn()} />)
    const pill = (name: string) => screen.getByRole('button', { name }).firstElementChild as HTMLElement
    // Grey and ink, as WhatsApp's bar is (the user, Dec 12: "Tab highlight
    // not being blue"). The admin's bar keeps its blue (AdminFrame.test).
    expect(pill('Browse').className.split(' ')).toContain('bg-slate-100')
    expect(pill('Browse').className).not.toMatch(/blue|primary/)
    expect(pill('Browse').lastElementChild?.className).toContain('font-bold')
    expect(pill('Browse').className).toContain('rounded-[25px]')
    expect(pill('Browse').className.split(' ')).toContain('w-full')
    expect(pill('Browse')).toHaveTextContent('Browse')
    expect(screen.getByRole('button', { name: 'Browse' }).childElementCount).toBe(1)
    expect(pill('Map').className).not.toContain('bg-slate-100')
    const other = screen.getByRole('button', { name: 'Map' })
    expect(other.className).toContain('text-slate-600')
    expect(pill('Map').lastElementChild?.className).toContain('text-[0.6875rem] leading-[14px] font-semibold')
    // WhatsApp's proportions (Dec 11): 24px icons, not 28.
    expect(pill('Map').querySelector('svg')?.getAttribute('class')).toContain('h-6 w-6')
    expect(screen.getByRole('button', { name: 'Browse' }).className.split(' ')).toContain('text-ink')
    expect(screen.getByRole('button', { name: 'Browse' }).className).not.toMatch(/blue|primary/)
  })
})

describe('the current tab’s icon', () => {
  // Filled on the tab you're on, outlined on the others, as WhatsApp's are
  // (board listing-pictures-dec13; the user, Dec 13). Still ink, not blue.
  const filled = (name: string) => {
    const svg = screen.getByRole('button', { name }).querySelector('svg')!
    return [svg, ...Array.from(svg.querySelectorAll('*'))].some((e) => e.getAttribute('fill') === 'currentColor')
  }
  it('is filled on Home, Map and You, and only there', () => {
    const tabs: MobileTabConfig[] = [
      { id: 'categories', label: 'Home', target: 'categories' },
      { id: 'map', label: 'Map', target: 'map' },
      { id: 'you', label: 'You', target: 'you' },
      { id: 'changes', label: 'Activity', target: 'changes' },
    ]
    for (const [mode, name] of [['home', 'Home'], ['map', 'Map'], ['you', 'You']] as const) {
      render(<MobileTabBar mode={mode} tabs={tabs} onSelect={vi.fn()} />)
      for (const other of ['Home', 'Map', 'You', 'Activity']) expect(filled(other), `${other} on ${mode}`).toBe(other === name)
      cleanup()
    }
  })
  it('a house when Browse has the grid, filled too', () => {
    render(<MobileTabBar mode="home" tabs={[{ id: 'categories', label: 'Home', target: 'categories' }, ...todayTabs.slice(1)]} onSelect={vi.fn()} />)
    expect(filled('Home')).toBe(true)
    expect(filled('Browse')).toBe(false)
  })
  it('Activity, a line, is drawn heavier on its own tab', () => {
    const tabs: MobileTabConfig[] = [{ id: 'categories', label: 'Home', target: 'categories' }, { id: 'changes', label: 'Activity', target: 'changes' }]
    render(<MobileTabBar mode="changes" tabs={tabs} onSelect={vi.fn()} />)
    const width = (name: string) => Number(screen.getByRole('button', { name }).querySelector('svg')!.getAttribute('stroke-width'))
    expect(width('Activity')).toBeGreaterThan(width('Home'))
  })
})

describe('the phone tabs with Browse', () => {
  it('Browse is lit on the Browse page, and the home tab isn’t', () => {
    render(<MobileTabBar mode="browse" tabs={todayTabs} onSelect={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Browse' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: 'Today' })).not.toHaveAttribute('aria-current')
  })

  it('tapping Browse asks for the Browse screen', () => {
    const onSelect = vi.fn()
    render(<MobileTabBar mode="home" tabs={todayTabs} onSelect={onSelect} />)
    fireEvent.click(screen.getByRole('button', { name: 'Browse' }))
    expect(onSelect).toHaveBeenCalledWith(todayTabs[2])
  })

  it('the grid is Browse’s; the home tab is a house', () => {
    render(<MobileTabBar mode="home" tabs={todayTabs} onSelect={vi.fn()} />)
    const grid = iconOf('Browse')
    expect(grid).toMatch(/^<rect/)
    expect(iconOf('Today')).not.toBe(grid)
  })

  it('without a Browse tab, the home tab keeps its grid', () => {
    render(<MobileTabBar mode="home" tabs={DEFAULT_MOBILE_TABS} onSelect={vi.fn()} />)
    expect(iconOf('Categories')).toMatch(/^<rect/)
  })
})

// You (Oct 14): the third tab, its icon the Save mark (a bookmark, as
// Google Maps does), lit on the You page.
describe('the You tab', () => {
  const tabs: MobileTabConfig[] = [
    { id: 'categories', label: 'Home', target: 'categories' },
    { id: 'map', label: 'Map', target: 'map' },
    { id: 'you', label: 'You', target: 'you' },
  ]

  it('is lit on You, and the home tab isn’t', () => {
    render(<MobileTabBar mode="you" tabs={tabs} onSelect={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'You' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: 'Home' })).not.toHaveAttribute('aria-current')
  })

  it('wears the bookmark', () => {
    render(<MobileTabBar mode="home" tabs={tabs} onSelect={vi.fn()} />)
    expect(iconOf('You')).toContain('m19 21-7-4-7 4V5')
  })

  it('is on the bar by default, after Map', () => {
    expect(DEFAULT_MOBILE_TABS.map((t) => t.target).slice(0, 3)).toEqual(['categories', 'map', 'you'])
  })
})

// The user, Nov 4 (note 32): on a category page no tab was lit, so the bar
// stopped saying where you were. Like Spotify, the tab you came from stays
// lit on the screens you reach from it.
describe('on a page reached from a tab', () => {
  const tabs: MobileTabConfig[] = [
    { id: 'categories', label: 'Home', target: 'categories' },
    { id: 'map', label: 'Map', target: 'map' },
    { id: 'you', label: 'You', target: 'you' },
  ]
  const lit = () => screen.getAllByRole('button').filter((b) => b.getAttribute('aria-current') === 'page').map((b) => b.querySelector('.truncate')?.textContent)

  it('keeps Home lit on a category opened from Home', () => {
    const { rerender } = render(<MobileTabBar mode="home" tabs={tabs} onSelect={vi.fn()} />)
    rerender(<MobileTabBar mode="find" activeCardId="food" tabs={tabs} onSelect={vi.fn()} />)
    expect(lit()).toEqual(['Home'])
  })

  it('keeps You lit on a place opened from You', () => {
    const { rerender } = render(<MobileTabBar mode="you" tabs={tabs} onSelect={vi.fn()} />)
    rerender(<MobileTabBar mode="find" activeCardId="food" tabs={tabs} onSelect={vi.fn()} />)
    expect(lit()).toEqual(['You'])
  })

  it('lights Home when a category is the first page opened', () => {
    render(<MobileTabBar mode="find" activeCardId="food" tabs={tabs} onSelect={vi.fn()} />)
    expect(lit()).toEqual(['Home'])
  })

  // The user, Nov 16: back from the Map tab to Food (‹ or the browser's
  // Back), Home again, not Map. Food opened anew from Map still lights Map.
  it('lights the tab a category was opened from when it’s come back to', () => {
    const { rerender } = render(<MobileTabBar mode="home" tabs={tabs} onSelect={vi.fn()} />)
    rerender(<MobileTabBar mode="find" activeCardId="food" tabs={tabs} onSelect={vi.fn()} />)
    rerender(<MobileTabBar mode="map" tabs={tabs} onSelect={vi.fn()} />)
    window.dispatchEvent(new PopStateEvent('popstate'))
    rerender(<MobileTabBar mode="find" activeCardId="food" tabs={tabs} onSelect={vi.fn()} />)
    expect(lit()).toEqual(['Home'])
  })

  it('lights the tab just left when a category is opened anew from it', () => {
    const { rerender } = render(<MobileTabBar mode="home" tabs={tabs} onSelect={vi.fn()} />)
    rerender(<MobileTabBar mode="find" activeCardId="food" tabs={tabs} onSelect={vi.fn()} />)
    rerender(<MobileTabBar mode="map" tabs={tabs} onSelect={vi.fn()} />)
    // A Back that closed a sheet on the Map tab, then a tap that opens Food.
    window.dispatchEvent(new PopStateEvent('popstate'))
    window.dispatchEvent(new Event('pointerdown'))
    rerender(<MobileTabBar mode="find" activeCardId="food" tabs={tabs} onSelect={vi.fn()} />)
    expect(lit()).toEqual(['Map'])
  })

  it('a category with its own tab lights that tab only', () => {
    const withShuls = [...tabs, { id: 'shuls', label: 'Shuls', target: 'shuls' }]
    const { rerender } = render(<MobileTabBar mode="you" tabs={withShuls} onSelect={vi.fn()} />)
    rerender(<MobileTabBar mode="find" activeCardId="shuls" tabs={withShuls} onSelect={vi.fn()} />)
    expect(lit()).toEqual(['Shuls'])
  })
})

// What changed as a tab an admin can add while it's held back (Nov 15).
describe('a What changed tab', () => {
  const tabs: MobileTabConfig[] = [
    { id: 'categories', label: 'Home', target: 'categories' },
    { id: 'changes', label: 'What changed', target: 'changes' },
  ]
  it('has its own line icon and is lit on its page', () => {
    render(<MobileTabBar mode="changes" tabs={tabs} onSelect={vi.fn()} />)
    const tab = screen.getByRole('button', { name: 'What changed' })
    expect(tab).toHaveAttribute('aria-current', 'page')
    expect(tab.querySelector('svg')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Home' })).not.toHaveAttribute('aria-current')
  })
})
