'use client'

import { useCallback, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ADMIN_AREA_TAPPED, adminAreas, adminBase, adminNavPosition, type AdminArea } from '@/lib/adminNav'
import { useCommunitySlug } from '@/lib/communityContext'
import { useSiteSettings } from '@/lib/contentContext'
import { useTodoCount } from '@/lib/useTodo'
import { AdminFullPane, AdminHead, AdminOwnHead } from './AdminUI'
import { TAB_BAR_CLASS, tabPillClass } from '../MobileTabBar'

// The console's frame (the admin redesign's step 1, boards 1, 2, 5, 10 and
// 11): on a computer a sidebar with the four areas, then Settings and View
// the site at the bottom; on a phone a bar at the top with the screen's name
// and a gear, and the four areas along the bottom. Every screen gets the
// open area's name as its heading, and the area's pages as tabs under it.
// To do is one list (step 2): no tabs, and the nav's one count is how much
// it holds.
//
// On a phone (boards 19 to 21c, Oct 29) the four areas' own screens have the
// gear; anything with a way back has the chevron in the bar instead, and no
// gear: To do's other pages, each of Site's screens (Site is a list of them
// on a phone), and any screen that brings its own heading (AdminBack), when
// the frame's heading steps aside. On a computer the sidebar shows where you
// are, so To do's pages have no "‹ To do". Settings, opened by the gear from
// anywhere, goes back to To do.

const ICONS: Record<AdminArea | 'view', React.ReactNode> = {
  todo: <path d="M3 8.5l3 3 7-7" />,
  places: (
    <>
      <path d="M8 14.5s5-4.5 5-8.5A5 5 0 0 0 3 6c0 4 5 8.5 5 8.5z" />
      <circle cx="8" cy="6" r="1.8" />
    </>
  ),
  // An eye: what's watched (board L1's tab bar).
  watches: (
    <>
      <path d="M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" />
      <circle cx="8" cy="8" r="2" />
    </>
  ),
  site: (
    <>
      <rect x="2" y="3" width="12" height="10" rx="1.5" />
      <path d="M2 6.5h12" />
    </>
  ),
  reports: <path d="M3 13.5V8.5M8 13.5V3M13 13.5V6" />,
  // A gear: the rays it had read as brightness (the user, Oct 29).
  settings: (
    <g transform="scale(0.6667)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </g>
  ),
  view: <path d="M9 3h4v4M13 3L7 9M11 9.5V13H3V5h3.5" />,
}

function Icon({ name, size = 16 }: { name: AdminArea | 'view'; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" className="shrink-0">
      {ICONS[name]}
    </svg>
  )
}

const sideLink = (current: boolean) =>
  `flex items-center gap-2.5 p-2.5 rounded-lg min-h-11 text-[0.90625rem] ${
    current ? 'bg-primary/10 text-primary font-bold' : 'text-slate-700 font-semibold hover:bg-slate-50'
  }`

export default function AdminFrame({
  children,
  isSuperAdmin,
  email,
  token,
  onSignOut,
}: {
  children: React.ReactNode
  isSuperAdmin: boolean
  email: string | undefined
  token: string
  onSignOut: () => void
}) {
  const pathname = usePathname()
  const community = useCommunitySlug()
  const siteName = useSiteSettings().name
  const areas = adminAreas(community, isSuperAdmin)
  const position = adminNavPosition(pathname, community, isSuperAdmin)
  const open = areas.find((a) => a.area === position?.area)
  const main = areas.filter((a) => a.area !== 'settings')
  const settings = areas.find((a) => a.area === 'settings')!
  const siteHref = `/${community}`
  // A row of one tab is no choice (Settings' lone Team, the user, Nov 5).
  const showTabs = open && open.area !== 'todo' && open.area !== 'places' && open.tabs.length > 1
  // One of To do's other pages: headed by its own name, with the way back.
  const todoPage = open?.area === 'todo' && position?.tab !== 'queue' ? open.tabs.find((t) => t.tab === position?.tab) : undefined
  const count = useTodoCount(token, community)
  // Site's tabs come first and the heading is the open tab's name (boards 6
  // to 8); a screen opened from one (a category, a form) brings its own
  // heading and way back, so the frame's is the phone's alone there.
  const siteTab = open?.area === 'site' ? open.tabs.find((t) => t.tab === position?.tab) : undefined
  // Site on a phone: a list of its screens, each opening with a way back.
  const siteList = `${adminBase(community)}/site`
  const atSiteList = pathname === siteList
  // A screen with its own heading and way back (AdminBack).
  const [ownHeads, setOwnHeads] = useState(0)
  const ownHead = useCallback((by: number) => setOwnHeads((n) => n + by), [])
  // A screen with the whole pane on a computer (To do with a place open).
  const [fullPanes, setFullPanes] = useState(0)
  const fullPane = useCallback((by: number) => setFullPanes((n) => n + by), [])
  // The open area tapped is the screen's own business (ADMIN_AREA_TAPPED:
  // To do closes its place and puts the list back where you left it), so
  // its link leaves the scroll alone. With Next's default, the navigation
  // landing after the list was put back scrolled to the page's top
  // whenever that was off screen, a race todo-scroll.spec.ts lost in CI
  // (Nov 20, 562px off).
  const tapped = (area: AdminArea) => () => {
    if (area === open?.area) window.dispatchEvent(new Event(ADMIN_AREA_TAPPED))
  }

  const tabsNav = open && (
    <nav aria-label={open.label} className={`${siteTab && !atSiteList ? 'hidden md:flex' : atSiteList ? 'hidden' : 'flex'} gap-1 overflow-x-auto touch-pan-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-b border-slate-200`}>
      {open.tabs.map((t) => {
        const current = t.tab === position?.tab
        return (
          <Link
            key={t.tab}
            href={t.href}
            aria-current={current ? 'page' : undefined}
            className={`shrink-0 whitespace-nowrap text-sm font-semibold px-3 py-2.5 min-h-11 -mb-px border-b-2 ${
              current ? 'border-primary text-primary' : 'border-transparent text-slate-600 hover:text-slate-800'
            }`}
          >
            {t.label}
          </Link>
        )
      })}
    </nav>
  )

  const account = (
    <div className="flex flex-col gap-1 px-2.5 pt-3 text-[0.8125rem] text-slate-600">
      <p className="m-0 break-all">
        Signed in as <span className="font-medium text-slate-700">{email}</span>
      </p>
      <button type="button" onClick={onSignOut} className="self-start min-h-11 font-semibold text-primary cursor-pointer">
        Sign out
      </button>
    </div>
  )

  return (
    // --admin-tabs: where the phone's floating tabs' top edge is
    // (--tab-bar-top, globals.css), so a bar pinned to the bottom of a
    // screen (Save, a change's answers) sits just above them.
    <div data-admin-frame className="flex-1 flex w-full min-w-0 [--admin-tabs:0px] max-md:[--admin-tabs:var(--tab-bar-top)]">
      <nav
        aria-label="Admin"
        className="hidden md:flex w-60 shrink-0 flex-col gap-1 bg-white border-r border-slate-200 px-3 py-5 sticky top-0 h-dvh overflow-y-auto"
      >
        <div className="flex flex-col px-2.5 pt-1 pb-4">
          <span className="text-[0.9375rem] font-bold text-slate-900">{siteName}</span>
          <span className="text-[0.78125rem] text-slate-500">Admin</span>
        </div>
        {main.map((a) => (
          <Link key={a.area} href={a.href} onClick={tapped(a.area)} scroll={a.area !== open?.area} aria-current={a.area === open?.area ? 'page' : undefined} className={sideLink(a.area === open?.area)}>
            <Icon name={a.area} />
            <span className="flex-1">{a.label}</span>
            {a.area === 'todo' && !!count && (
              <span className="text-xs font-bold text-white bg-primary rounded-full px-2 py-px" aria-label={`${count} to decide`}>
                {count}
              </span>
            )}
          </Link>
        ))}
        <div className="flex-1 min-h-6" />
        <Link href={settings.href} aria-current={open?.area === 'settings' ? 'page' : undefined} className={sideLink(open?.area === 'settings')}>
          <Icon name="settings" />
          <span className="flex-1">{settings.label}</span>
        </Link>
        <Link href={siteHref} className={sideLink(false)}>
          <Icon name="view" />
          <span className="flex-1">View the site</span>
        </Link>
        {account}
      </nav>

      <main className={`flex-1 min-w-0 px-4 pb-28 ${fullPanes > 0 ? 'md:p-0' : 'md:px-10 md:pt-8 md:pb-12'}`}>
        <div className={`flex flex-col gap-4 ${fullPanes > 0 ? '' : 'max-w-[920px]'}`}>
          {showTabs && siteTab && tabsNav}
          {ownHeads > 0 ? null : open?.area === 'settings' ? (
            <AdminHead phoneOnly back={{ label: 'To do', href: areas.find((a) => a.area === 'todo')!.href }} title={open.label} />
          ) : (todoPage || (siteTab && !atSiteList)) ? (
            // Opened from To do's list or Site's: the way back is the
            // phone's alone, where the sidebar or the tabs already show it.
            <AdminHead phoneOnly back={todoPage ? { label: 'To do', href: open!.href } : { label: 'Site', href: siteList }} title={(todoPage ?? siteTab)!.label} />
          ) : (
            <header className="sticky top-0 z-20 -mx-4 flex items-center gap-2.5 bg-surface px-4 pb-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] md:static md:mx-0 md:p-0 md:bg-transparent">
              <span className="flex-1 min-w-0 flex flex-col">
                <span className="md:hidden text-[0.78125rem] text-slate-500">{siteName}</span>
                <h1 className="m-0 text-xl md:text-[1.625rem] font-bold text-slate-900">{open?.label ?? 'Admin'}</h1>
              </span>
              <Link href={settings.href} aria-label="Settings" className="md:hidden inline-flex items-center justify-center w-11 h-11 text-slate-700">
                <Icon name="settings" size={22} />
              </Link>
            </header>
          )}

          {showTabs && !siteTab && tabsNav}


          <AdminOwnHead.Provider value={ownHead}>
            <AdminFullPane.Provider value={fullPane}>
              <div>{children}</div>
            </AdminFullPane.Provider>
          </AdminOwnHead.Provider>

          {open?.area === 'settings' && <div className="md:hidden">{account}</div>}
        </div>
      </main>

      <nav
        aria-label="Admin areas"
        // The site's floating bar, the same shape (the user, Dec 11: the
        // admin's footer too, if it isn't hard).
        className={`md:hidden z-30 ${TAB_BAR_CLASS}`}
      >
        {main.map((a) => {
          const current = a.area === open?.area
          return (
            <Link
              key={a.area}
              href={a.area === 'site' ? siteList : a.href}
              onClick={tapped(a.area)}
              scroll={!current}
              aria-current={current ? 'page' : undefined}
              className={`flex min-w-0 flex-1 flex-col items-center justify-center px-0.5 text-[0.6875rem] font-semibold leading-[14px] ${current ? 'text-primary' : 'text-slate-600'}`}
            >
              <span className={tabPillClass(current)}>
                <span className="flex h-6 items-center justify-center"><Icon name={a.area} size={24} /></span>
                <span className="max-w-full truncate px-0.5">{a.area === 'todo' && count ? `${a.label} · ${count}` : a.label}</span>
              </span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
