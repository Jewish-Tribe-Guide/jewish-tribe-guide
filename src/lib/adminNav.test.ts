import { describe, expect, it, vi } from 'vitest'
import { adminAreas, adminNavPosition, ownerPages, superAdminTabs, type AdminArea, type AdminTab } from './adminNav'

const features = vi.hoisted(() => ({ formsTab: false }))
vi.mock('./features', () => ({ features }))

// Page E (approved Jan 2): four areas, the same four on a phone and a
// computer, and everything else a page opened from one of them.
describe('adminAreas', () => {
  it('is To do, Places, Categories and Settings, with what each opens', () => {
    expect(adminAreas('philly').map((a) => [a.label, a.href, a.tabs.map((t) => t.label)])).toEqual([
      ['To do', '/philly/admin', ['To do', 'Feedback']],
      ['Places', '/philly/admin/places', ['Places']],
      ['Categories', '/philly/admin/categories', ['Categories']],
      [
        'Settings',
        '/philly/admin/settings',
        ['Settings', 'Name and logo', 'Admins', 'Campaigns', 'Lists', 'Newsletters', 'How it works', 'Home page', 'Category pages', 'Reports', 'Default location', 'About and Privacy', 'Communities'],
      ],
    ])
  })

  it('has each page in one area, and every address under the community’s console but the two cross-community ones', () => {
    const pages = adminAreas('ues').flatMap((a) => a.tabs)
    expect(new Set(pages.map((t) => t.tab)).size).toBe(pages.length)
    for (const t of pages) {
      if (t.tab === 'pages' || t.tab === 'communities') expect(t.href.startsWith('/admin')).toBe(true)
      else expect(t.href === '/ues/admin' || t.href.startsWith('/ues/admin/')).toBe(true)
    }
  })

  // Shown in Settings to the site owner alone (SettingsScreen.test.tsx).
  it('the site owner’s own pages are the editors, Reports and the cross-community two', () => {
    expect(ownerPages('philly').map((t) => t.href)).toEqual(['/philly/admin/home', '/philly/admin/category-pages', '/philly/admin/metrics', '/philly/admin/location', '/admin/pages', '/admin'])
  })
})

describe('adminNavPosition', () => {
  const cases: [string, AdminArea, AdminTab][] = [
    ['/philly/admin', 'todo', 'queue'],
    ['/philly/admin/setup/places', 'todo', 'queue'],
    ['/philly/admin/responses', 'todo', 'responses'],
    ['/philly/admin/places', 'places', 'places'],
    // A watch's old pages still open by address, as part of Places.
    ['/philly/admin/watches/place/x', 'places', 'places'],
    ['/philly/admin/categories', 'categories', 'categories'],
    ['/philly/admin/categories/cat:abc', 'categories', 'categories'],
    ['/philly/admin/settings', 'settings', 'settings'],
    ['/philly/admin/name', 'settings', 'name'],
    ['/philly/admin/team', 'settings', 'team'],
    ['/philly/admin/campaigns', 'settings', 'campaigns'],
    ['/philly/admin/lists', 'settings', 'lists'],
    ['/philly/admin/newsletters', 'settings', 'newsletters'],
    ['/philly/admin/current', 'settings', 'current'],
    ['/philly/admin/home', 'settings', 'home'],
    ['/philly/admin/category-pages/cat:abc', 'settings', 'categoryPages'],
    // No row of its own while it's held back; its page still has a place.
    ['/philly/admin/forms/form:abc', 'settings', 'categoryPages'],
    ['/philly/admin/metrics', 'settings', 'metrics'],
    // Opened from Reports.
    ['/philly/admin/history/approved', 'settings', 'metrics'],
    ['/philly/admin/searches', 'settings', 'metrics'],
    ['/philly/admin/changes', 'settings', 'metrics'],
    ['/philly/admin/location', 'settings', 'location'],
  ]
  it.each(cases)('%s opens %s, with %s lit', (path, area, tab) => {
    expect(adminNavPosition(path, 'philly')).toEqual({ area, tab })
  })

  // A tab's path only covers itself and what's under it, not every path
  // that happens to start with the same letters.
  it('does not light a tab for a sibling path that only shares its prefix', () => {
    expect(adminNavPosition('/philly/admin/sitemap', 'philly')).toBeNull()
    expect(adminNavPosition('/philly/admin/teams', 'philly')).toBeNull()
  })

  it("opens no area on another community's console", () => {
    expect(adminNavPosition('/ues/admin/categories', 'philly')).toBeNull()
  })
})

describe('superAdminTabs', () => {
  it('lists Communities and Pages, both under /admin', () => {
    expect(superAdminTabs()).toEqual([
      { tab: 'communities', href: '/admin', label: 'Communities' },
      { tab: 'pages', href: '/admin/pages', label: 'Pages' },
    ])
  })
})
