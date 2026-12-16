'use client'

import { Suspense, type ReactNode } from 'react'
import Link from 'next/link'
import IntentLink from './IntentLink'
import { usePathname } from 'next/navigation'
import { track } from '@vercel/analytics'
import { resourceCards, groupCardsIntoSections, useEntryCards } from '@/components/home/sections'
import { useCategories } from '@/lib/useCategories'
import { useSiteSettings } from '@/lib/useSiteSettings'
import { useSiteNavigation } from '@/lib/useSiteNavigation'
import { useActiveCommunity, useCommunitySlug } from '@/lib/communityContext'
import { useHomeSections } from '@/lib/useHomeSections'
import { routes } from '@/lib/routes'
import { linksToMap } from '@/lib/navTabs'
import { useYouDot } from '@/lib/useYouDot'
import { CategoryGlyph } from '@/lib/categoryIcons'
import { BookmarkIcon, HomeIcon, MapFoldIcon, StarOfDavid } from './icons'
import { YouDot } from './YouDot'
import CommunitySwitcher from './CommunitySwitcher'
import { LogoImage } from './SiteHeader'
import { isModifiedClick } from '@/lib/isModifiedClick'

/** The computer's side column (board D4, the user, Dec 16: "Yes, build
 *  it"): the guide's name, Home, Map and You, every category under its
 *  admin home-page group with its grey line glyph, and How it works,
 *  About and Privacy at the foot. On every computer page, as Shtetly,
 *  Slack and Gmail keep theirs; it replaced the header's Categories and
 *  More menus, which hid the categories behind a hover. No counts beside
 *  the categories (the user: "Shtetly doesn't"). Never on a phone, which
 *  has its tab bar. */
export default function SideColumn() {
  return (
    <aside
      data-side-column
      aria-label="Site"
      className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col overflow-y-auto border-r border-slate-200/70 bg-surface px-3 pb-5 pt-4 desktop:flex"
    >
      <Brand />
      {/* Which row is the current page needs the path, which waits for the
          request on an address no build knew; the rows without a current
          one until then. */}
      <Suspense fallback={<Rows pathname={null} />}>
        <RowsAtPath />
      </Suspense>
    </aside>
  )
}

function RowsAtPath() {
  return <Rows pathname={usePathname()} />
}

function Brand() {
  const settings = useSiteSettings()
  const { community, communities, setCommunity } = useActiveCommunity()
  const { goHome } = useSiteNavigation()
  const slug = useCommunitySlug()
  const mark = settings.logoUrl?.trim() ? (
    <span className="relative block h-[34px] w-[34px] shrink-0 overflow-hidden rounded-[9px]" aria-hidden="true" data-community-logo>
      <LogoImage src={settings.logoUrl} />
    </span>
  ) : (
    <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[9px] bg-primary text-white">
      <StarOfDavid className="h-4 w-4" />
    </span>
  )
  const name = <span className="min-w-0 truncate text-[1.0625rem] font-extrabold leading-tight tracking-tight text-ink">{settings.name}</span>
  const home = (e: React.MouseEvent) => {
    if (isModifiedClick(e)) return
    e.preventDefault()
    goHome()
  }
  // Several communities: the name is the switcher, the mark goes home,
  // as the header's was.
  if (communities && communities.length > 1) {
    return (
      <div className="mb-4 flex min-w-0 items-center gap-2.5 px-2.5">
        <Link href={routes.home(slug)} onClick={home} aria-label="Home" className="contents">
          {mark}
        </Link>
        <CommunitySwitcher communities={communities} activeSlug={community?.slug ?? null} onSelect={setCommunity}>
          {name}
        </CommunitySwitcher>
      </div>
    )
  }
  return (
    <Link href={routes.home(slug)} onClick={home} className="mb-4 flex min-w-0 items-center gap-2.5 px-2.5">
      {mark}
      {name}
    </Link>
  )
}

const rowClass = (on: boolean) =>
  `flex min-w-0 items-center gap-3 rounded-[10px] px-2.5 transition-colors ${on ? 'bg-slate-200 text-ink' : 'text-ink hover:bg-slate-200/60'}`

function Rows({ pathname }: { pathname: string | null }) {
  const categories = useCategories()
  const homeSections = useHomeSections()
  const slug = useCommunitySlug()
  const settings = useSiteSettings()
  const youDot = useYouDot()
  const { navigate, goHome, openFlow } = useSiteNavigation()
  const entryCards = useEntryCards(openFlow)

  const resources = categories ? resourceCards(navigate, categories, slug) : null
  const sections = resources ? groupCardsIntoSections([...entryCards, ...resources], homeSections ?? []) : []
  const at = (href: string) => !!pathname && (pathname === href || pathname.startsWith(`${href}/`))
  const homeHref = routes.home(slug)

  const top: { href: string; label: string; icon: ReactNode; on: boolean; testId: string }[] = [
    { href: homeHref, label: 'Home', icon: <HomeIcon className="h-5 w-5" filled={pathname === homeHref} />, on: pathname === homeHref, testId: 'side-home' },
  ]
  if (linksToMap(settings)) {
    const href = routes.map(slug)
    top.push({ href, label: 'Map', icon: <MapFoldIcon className="h-5 w-5" filled={at(href)} />, on: at(href), testId: 'side-map' })
  }
  const youHref = routes.you(slug)
  top.push({
    href: youHref,
    label: 'You',
    icon: (
      <span className="relative">
        <BookmarkIcon className="h-5 w-5" filled={at(youHref)} />
        {youDot && <YouDot className="-right-1 -top-0.5" />}
      </span>
    ),
    on: at(youHref),
    testId: 'side-you',
  })

  return (
    <>
      <nav aria-label="Main" className="mb-3 flex flex-col gap-0.5">
        {top.map((r) => (
          <Link
            key={r.href}
            href={r.href}
            // The Map's own code is heavy; fetched on a hover it put the
            // computer home over its JS budget (Oct 13).
            prefetch={false}
            data-testid={r.testId}
            aria-current={r.on ? 'page' : undefined}
            onClick={r.href === homeHref ? (e) => { if (!isModifiedClick(e)) { e.preventDefault(); goHome() } } : undefined}
            className={`${rowClass(r.on)} py-2 text-[0.9375rem] font-semibold`}
          >
            <span className="flex w-6 justify-center text-slate-600">{r.icon}</span>
            {r.label}
          </Link>
        ))}
      </nav>
      <nav aria-label="Categories" className="flex-1">
        {sections.map((section) => (
          <div key={section.title} className="mt-3">
            <p className="mb-1 px-2.5 text-[0.8125rem] font-semibold text-muted">{section.title}</p>
            <ul className="flex flex-col">
              {section.cards.map((card) => {
                const on = at(card.href)
                return (
                  <li key={card.id ?? card.title}>
                    {/* Every category is on screen on every computer page, so
                        each loads its page only once the pointer rests on it
                        (intent-prefetch.spec.ts), as the home's tiles did. */}
                    <IntentLink
                      href={card.href}
                      aria-current={on ? 'page' : undefined}
                      onClick={() => track('category_opened', { category: card.id ?? card.title, source: 'side-column' })}
                      className={`${rowClass(on)} py-1.5 text-[0.90625rem] font-medium`}
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center text-slate-500" aria-hidden="true">
                        <CategoryGlyph categoryId={card.id} icon={card.icon ?? ''} className="h-[19px] w-[19px]" />
                      </span>
                      <span className="min-w-0 truncate">{card.title}</span>
                    </IntentLink>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="mt-5 flex flex-wrap gap-x-3 gap-y-1 px-2.5 text-[0.8125rem] text-muted">
        {/* The home's How it works sheet, which is in the address. */}
        <Link href={`${homeHref}?sheet=how-it-works`} className="hover:text-ink">How it works</Link>
        <Link href={routes.about(slug)} className="hover:text-ink">About</Link>
        <Link href={routes.privacy(slug)} className="hover:text-ink">Privacy</Link>
      </div>
    </>
  )
}
