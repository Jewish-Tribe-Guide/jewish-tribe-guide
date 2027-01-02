'use client'

import { useCallback, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ADMIN_AREA_TAPPED, adminAreas, adminNavPosition, type AdminArea } from '@/lib/adminNav'
import { useCommunitySlug } from '@/lib/communityContext'
import { useSiteSettings } from '@/lib/contentContext'
import { useTodoCount } from '@/lib/useTodo'
import { AdminFullPane, AdminHead, AdminOwnHead } from './AdminUI'
import { TAB_BAR_CLASS, tabPillClass } from '../MobileTabBar'

// The console's frame (page E, approved Jan 2): on a computer a sidebar with
// the four areas and View the site at the bottom; on a phone the same four
// along the bottom, and the screen's name at the top. An area's own list is
// headed by the area's name; anything opened from it is headed by its own,
// with the way back. A screen that brings its own heading (AdminBack) has
// the frame's step aside.

const ICONS: Record<AdminArea | 'view', React.ReactNode> = {
  todo: <path d="M3 8.5l3 3 7-7" />,
  places: (
    <>
      <path d="M8 14.5s5-4.5 5-8.5A5 5 0 0 0 3 6c0 4 5 8.5 5 8.5z" />
      <circle cx="8" cy="6" r="1.8" />
    </>
  ),
  categories: (
    <>
      <rect x="2" y="2" width="5" height="5" rx="1" />
      <rect x="9" y="2" width="5" height="5" rx="1" />
      <rect x="2" y="9" width="5" height="5" rx="1" />
      <rect x="9" y="9" width="5" height="5" rx="1" />
    </>
  ),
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
  token,
}: {
  children: React.ReactNode
  token: string
}) {
  const pathname = usePathname()
  const community = useCommunitySlug()
  const siteName = useSiteSettings().name
  const areas = adminAreas(community)
  const position = adminNavPosition(pathname, community)
  const open = areas.find((a) => a.area === position?.area)
  const siteHref = `/${community}`
  const count = useTodoCount(token, community)
  // A page opened from its area's list: headed by its own name, with the
  // way back to that list.
  const page = open?.tabs.find((t, i) => i > 0 && t.tab === position?.tab)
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
        {areas.map((a) => (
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
        <Link href={siteHref} className={sideLink(false)}>
          <Icon name="view" />
          <span className="flex-1">View the site</span>
        </Link>
      </nav>

      <main className={`flex-1 min-w-0 px-4 pb-28 ${fullPanes > 0 ? 'md:p-0' : 'md:px-10 md:pt-8 md:pb-12'}`}>
        <div className={`flex flex-col gap-4 ${fullPanes > 0 ? '' : 'max-w-[920px]'}`}>
          {ownHeads > 0 ? null : page ? (
            <AdminHead back={{ label: open!.label, href: open!.href }} title={page.label} />
          ) : (
            <header className="sticky top-0 z-20 -mx-4 flex flex-col bg-surface px-4 pb-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] md:static md:mx-0 md:bg-transparent md:p-0">
              <span className="text-[0.78125rem] text-slate-500 md:hidden">{siteName}</span>
              <h1 className="m-0 text-[1.3125rem] font-bold text-slate-900 md:text-[1.625rem]">{open?.label ?? 'Admin'}</h1>
            </header>
          )}

          <AdminOwnHead.Provider value={ownHead}>
            <AdminFullPane.Provider value={fullPane}>
              <div>{children}</div>
            </AdminFullPane.Provider>
          </AdminOwnHead.Provider>
        </div>
      </main>

      <nav
        aria-label="Admin areas"
        // The site's floating bar, the same shape (the user, Dec 11: the
        // admin's footer too, if it isn't hard).
        className={`md:hidden z-30 ${TAB_BAR_CLASS}`}
      >
        {areas.map((a) => {
          const current = a.area === open?.area
          return (
            <Link
              key={a.area}
              href={a.href}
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
