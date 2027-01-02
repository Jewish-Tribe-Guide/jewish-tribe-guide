// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { ADMIN_AREA_TAPPED } from '@/lib/adminNav'
import AdminFrame from './AdminFrame'
import { AdminBack } from './AdminUI'

const nav = vi.hoisted(() => ({ pathname: '/philly/admin', count: null as number | null }))
vi.mock('next/navigation', () => ({ usePathname: () => nav.pathname }))
vi.mock('@/lib/communityContext', () => ({ useCommunitySlug: () => 'philly' }))
vi.mock('@/lib/contentContext', () => ({ useSiteSettings: () => ({ name: 'Philly Jewish Guide' }) }))
vi.mock('@/lib/features', () => ({ features: { formsTab: false } }))
vi.mock('@/lib/useTodo', () => ({ useTodoCount: () => nav.count }))
// Next's Link, with whether it keeps Next's scroll on navigation shown.
vi.mock('next/link', () => ({
  default: ({ scroll, children, ...rest }: { scroll?: boolean; children?: React.ReactNode } & React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a data-scroll={scroll === false ? 'kept' : 'next'} {...rest}>
      {children}
    </a>
  ),
}))

afterEach(() => {
  cleanup()
  nav.count = null
})

function show(pathname: string) {
  nav.pathname = pathname
  render(
    <AdminFrame token="tok">
      <p>the screen</p>
    </AdminFrame>,
  )
  const sidebar = screen.getByRole('navigation', { name: 'Admin' })
  return {
    sidebar: within(sidebar).getAllByRole('link').map((a) => a.textContent),
    lit: within(sidebar).getAllByRole('link').filter((a) => a.getAttribute('aria-current')).map((a) => a.textContent),
    phoneBar: within(screen.getByRole('navigation', { name: 'Admin areas' })).getAllByRole('link').map((a) => a.textContent),
    heading: screen.getByRole('heading', { level: 1 }).textContent,
  }
}

// Page E (approved Jan 2): four areas, and what an area's list opens is
// headed by its own name with the way back.
describe('AdminFrame', () => {
  it('has the four areas in the sidebar and along the phone’s bottom, and View the site', () => {
    const { sidebar, lit, phoneBar, heading } = show('/philly/admin/categories')
    expect(sidebar).toEqual(['To do', 'Places', 'Categories', 'Settings', 'View the site'])
    expect(phoneBar).toEqual(['To do', 'Places', 'Categories', 'Settings'])
    expect(lit).toEqual(['Categories'])
    expect(heading).toBe('Categories')
  })

  it('has no tabs, and no account in the frame: signing out is in Settings', () => {
    show('/philly/admin/settings')
    expect(screen.getAllByRole('navigation').map((n) => n.getAttribute('aria-label'))).toEqual(['Admin', 'Admin areas'])
    expect(screen.queryByText(/Signed in as|Sign out/)).toBeNull()
  })

  it('a page opened from an area is headed by its own name, with the way back to the area', () => {
    for (const [path, title, area, href] of [
      ['/philly/admin/responses', 'Feedback', 'To do', '/philly/admin'],
      ['/philly/admin/team', 'Admins', 'Settings', '/philly/admin/settings'],
      ['/philly/admin/newsletters', 'Newsletters', 'Settings', '/philly/admin/settings'],
      ['/philly/admin/metrics', 'Reports', 'Settings', '/philly/admin/settings'],
    ]) {
      const { heading, lit } = show(path)
      expect(heading).toBe(title)
      expect(lit).toEqual([area])
      for (const back of screen.getAllByRole('link', { name: `‹ ${area}` })) expect(back).toHaveAttribute('href', href)
      cleanup()
    }
  })

  it('an area’s own list has no way back, and a path off the map a plain heading', () => {
    expect(show('/philly/admin/places').heading).toBe('Places')
    expect(screen.queryByRole('link', { name: /^‹/ })).toBeNull()
    cleanup()
    expect(show('/philly/admin/nowhere').heading).toBe('Admin')
  })

  it("counts what To do holds on To do alone, in the sidebar and the phone's bar", () => {
    nav.count = 18
    const { sidebar, phoneBar } = show('/philly/admin/team')
    expect(sidebar).toEqual(['To do18', 'Places', 'Categories', 'Settings', 'View the site'])
    expect(phoneBar).toEqual(['To do · 18', 'Places', 'Categories', 'Settings'])
    cleanup()
    nav.count = 0
    expect(show('/philly/admin').phoneBar[0]).toBe('To do')
  })

  // Dec 11: the phone's tabs float like the site's (board phone-layout,
  // take 1; the user: the admin's footer too, if it isn't hard), and a
  // bar pinned above them (Save) sits on the floating bar's top.
  it('floats its phone tabs like the site’s, the open one in a tinted pill', () => {
    show('/philly/admin/places')
    const bar = screen.getByRole('navigation', { name: 'Admin areas' })
    for (const c of ['md:hidden', 'fixed', 'inset-x-3.5', 'bottom-[var(--tab-bar-gap)]', 'h-[62px]', 'rounded-[31px]']) {
      expect(bar.className.split(' ')).toContain(c)
    }
    expect(bar.className).not.toContain('border-t')
    const pill = (name: string) => within(bar).getByRole('link', { name }).firstElementChild as HTMLElement
    expect(pill('Places').className).toContain('bg-blue-100')
    expect(pill('Places')).toHaveTextContent('Places')
    expect(pill('Categories').className).not.toContain('bg-blue-100')
    expect(document.querySelector('[data-admin-frame]')!.className).toContain('max-md:[--admin-tabs:var(--tab-bar-top)]')
  })

  // A screen with its own way back (an opened category, a watch) heads
  // itself; the frame's heading steps aside so there aren't two (board 19c).
  it('steps its heading aside for a screen that heads itself', () => {
    nav.pathname = '/philly/admin/watches/place/x'
    render(
      <AdminFrame token="tok">
        <AdminBack back={{ label: 'Watches', href: '/philly/admin/watches' }} title="Shul times" />
      </AdminFrame>,
    )
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Shul times'])
    expect(screen.getByRole('link', { name: '‹ Watches' })).toHaveAttribute('href', '/philly/admin/watches')
  })

  it('draws Settings as a gear, not a sun', () => {
    show('/philly/admin')
    const gear = within(screen.getByRole('navigation', { name: 'Admin' })).getByRole('link', { name: 'Settings' }).querySelector('svg')!
    // A toothed ring round a hole: one closed outline. A sun's rays are
    // separate strokes, each its own move.
    const outlines = [...gear.querySelectorAll('path')].map((p) => p.getAttribute('d') ?? '')
    expect(outlines).toHaveLength(1)
    expect(outlines[0].match(/M/gi)).toHaveLength(1)
    expect(outlines[0].trim()).toMatch(/z$/i)
    expect(gear.querySelectorAll('circle')).toHaveLength(1)
  })

  it('an area tapped while it’s open says so, and another area doesn’t', () => {
    show('/philly/admin')
    const heard = vi.fn()
    window.addEventListener(ADMIN_AREA_TAPPED, heard)
    const bar = within(screen.getByRole('navigation', { name: 'Admin areas' }))
    fireEvent.click(bar.getByRole('link', { name: 'Places' }))
    expect(heard).not.toHaveBeenCalled()
    fireEvent.click(bar.getByRole('link', { name: 'To do' }))
    expect(heard).toHaveBeenCalledTimes(1)
    window.removeEventListener(ADMIN_AREA_TAPPED, heard)
  })

  it('leaves the scroll alone when the open area is tapped, so To do can put its list back', () => {
    show('/philly/admin')
    for (const name of ['Admin', 'Admin areas']) {
      const links = within(screen.getByRole('navigation', { name })).getAllByRole('link')
      const scroll = Object.fromEntries(links.map((a) => [a.textContent, a.getAttribute('data-scroll')]))
      expect(scroll['To do'], name).toBe('kept')
      expect(scroll['Places'], name).toBe('next')
    }
  })

  // The user, Nov 5: on an iPhone, Site → Home page with Phone picked jumped
  // back to the top. Read off an on-screen log: the page was pulled past its
  // bottom, the browser bar's height flickered a pixel, and that resize
  // dropped the scroll to 0. The admin doesn't bounce past its ends now. The
  // swipe itself can't be automated; this holds the rule and its hook.
  it('keeps the admin from bouncing past its ends, and only the admin', () => {
    const css = readFileSync('src/app/globals.css', 'utf8')
    expect(css).toMatch(/html:has\(\[data-admin-frame\]\)\s*\{\s*overscroll-behavior-y:\s*none;?\s*\}/)
    expect(css.match(/overscroll-behavior-y/g)).toHaveLength(1)
    show('/philly/admin/home')
    expect(document.querySelectorAll('[data-admin-frame]')).toHaveLength(1)
  })
})
