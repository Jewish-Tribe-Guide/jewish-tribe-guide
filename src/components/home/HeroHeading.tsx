'use client'

import { useRef, useState, type ReactNode } from 'react'
import { ui } from '@/lib/uiConfig'
import type { SiteSettings } from '@/lib/siteSettings'
import SearchBox from './SearchBox'
import { useCloseOnTapAway } from '@/lib/useCloseOnTapAway'

type Props = {
  settings: Pick<
    SiteSettings,
    'heroTitle' | 'mission' | 'desktopHeroHeadline' | 'desktopHeroSubhead' | 'desktopHeroImage' | 'searchPlaceholder'
  >
  query: string
  onQueryChange: (query: string) => void
  /** Enter in the search box: the page goes where the first line says
   *  (see searchLands.ts). */
  onSearchSubmit?: () => void
  /** Admin-preview only: renders the search box inert (nothing to filter in a
   *  preview) instead of driving Landing's card grid. */
  interactive?: boolean
  /** Where the search could go (SearchLines), or that nothing was found:
   *  under the box while something is typed, over the page on desktop,
   *  in the page's flow on a phone. Built by Landing. */
  searchPanel?: ReactNode
  /** Whether the visitor has closed the results (a tap or click away, or
   *  Escape) with their words still in the box, for a caller that changes
   *  the page around them (Landing's phone home dims its tiles while they
   *  show). Kept here when not given. */
  searchDismissed?: boolean
  onSearchDismissedChange?: (dismissed: boolean) => void
  /** The phone's top: the guide's name, large, and how it stays current
   *  (HomeTitle, board home-current-dec13). */
  greeting?: ReactNode
  /** On a phone, the search takes the screen (SearchScreen, boards S4–S7):
   *  a tap on the box opens it, and nothing opens under the box. */
  onPhoneOpen?: (box: HTMLInputElement) => void
  /** Beside the computer's search: Set location and Tell us (board D4),
   *  the header's own, which this page doesn't show. */
  actions?: ReactNode
  /** Classes for the pills' holder: the computer home hides it once its
   *  rail carries them (board T6). */
  actionsClassName?: string
}

// The home screen's heading, mission, and the filter box + "View Map" button
// — its own component so the admin Site preview can render the exact same
// markup the live home screen does, fed by a draft instead of the saved
// settings.
//
// Desktop gets a full-bleed photo band instead of mobile's plain block —
// mobile has to stay practical in a narrow, scroll-cost-sensitive space, so
// it leads with the guide's name, large (HomeTitle, Dec 13; a greeting
// and the trust band before) and the search box
// directly under it (Oct 17; it used to lead with `heroTitle` and the
// mission, which a returning visitor reads past every time). The site's
// actual name is already one small line in the sticky header above it.
//
// Desktop used to lead with `settings.name` here too, on the reasoning that
// nowhere else on that layout said who this is at any size. That stopped
// being true once the header's own tagline line was dropped (see
// SiteHeader's own doc) — SiteHeader already names the site, right above
// this section, so this band's job became saying what it's FOR instead:
// `settings.desktopHeroHeadline`/`desktopHeroSubhead` — admin-editable,
// separate from mobile's `heroTitle`/`mission` (see the Desktop tab's Hero
// card) since the two read differently even though they're describing the
// same site — `settings.name` still isn't dead, it's the header, the
// footer, and the browser tab, just never repeated here.
//
// Desktop centres the headline, the search and what to try over the photo,
// dimmed (Nov 11, board C). Search is the only box on desktop; typing opens
// its results right under it, over the page (the user's own pain point: an
// answer in a card far below reads as disconnected from the box).
//
// Expressed as two parallel layouts behind `desktop:`/`hidden` classes
// rather than an isMobile branch: isMobile starts false on every render
// (SSR-safe), so branching here would flash the desktop layout on a phone
// for one frame (the same reasoning as Landing's own inlineGridClass).
//
// The photo is settings.desktopHeroImage when the admin has set one
// (Desktop tab's Hero card), a plain gradient otherwise.
export default function HeroHeading({
  settings,
  query,
  onQueryChange,
  onSearchSubmit,
  interactive = true,
  searchPanel = null,
  searchDismissed,
  onSearchDismissedChange,
  greeting = null,
  onPhoneOpen,
  actions = null,
  actionsClassName = '',
}: Props) {
  // The dropdown's own open/closed state — derived from `query` (open the
  // moment there's something to show), except for `dismissed`, which
  // Escape/an outside click/"See all" set to override that back closed
  // until the visitor types again. Not just "has focus": clicking a result
  // blurs the input on the way to navigating, and closing the panel at that
  // exact moment would race the click.
  // The phone's results close the same way (the user, Oct 20: once they
  // showed, only the box's ✕ put the home back).
  const { desktopHeroHeadline: headline } = settings
  const [ownDismissed, setOwnDismissed] = useState(false)
  const dismissed = searchDismissed ?? ownDismissed
  const setDismissed = (next: boolean) => {
    setOwnDismissed(next)
    if (next !== dismissed) onSearchDismissedChange?.(next)
  }
  const trimmedQuery = query.trim()
  const dropdownOpen = trimmedQuery.length > 0 && !dismissed && searchPanel != null
  const searchShellRef = useRef<HTMLDivElement>(null)
  // The phone's box and its results, in the page's flow.
  const phoneShellRef = useRef<HTMLDivElement>(null)

  useCloseOnTapAway(dropdownOpen, [searchShellRef, phoneShellRef], () => setDismissed(true))

  function handleQueryChange(next: string) {
    setDismissed(false)
    onQueryChange(next)
  }
  // Only under an empty box: once something's typed, where it goes is the point.
  // On a phone, right under the box, in the page's flow.
  const phonePanel = dropdownOpen && !onPhoneOpen ? <div className="mt-2 text-left">{searchPanel}</div> : null
  const reopen = () => setDismissed(false)
  // A phone has no Try asking (the user, Dec 14: "drop on phone"). Tapping
  // the box opens the search screen, which has Right now and Saved, and
  // the placeholder gives two examples; the row only flashed under the box
  // on the way there.

  return (
    // The name and how it works (`greeting`) once for both: over the search
    // on a phone, under it on a computer (board D4), where the side column
    // carries the name and HomeTitle hides its own. Once, so the How it
    // works sheet (in the address) is one sheet.
    <div className="flex flex-col">
      {/* Mobile: the guide's name, large, and who started it (HomeTitle,
          Dec 13; a greeting before, and the trust band before that), then
          the search
          No headline and no mission (the user, Oct 17):
          the header already names the guide, and a returning visitor came
          to find something, not to be told what this is. The big line stays
          as the page's heading for screen readers and search engines (the
          admin's separate Title for it went, Nov 4). */}
      {greeting && <div className="order-1 pt-4 desktop:order-2 desktop:mt-3 desktop:pt-0">{greeting}</div>}
      <section className={`order-2 desktop:hidden ${greeting ? '' : 'pt-4'}`} data-testid="phone-hero" data-spot="top">
        <h1 className="sr-only">{headline || settings.heroTitle}</h1>
        {ui.search.landing && (
          <div ref={phoneShellRef} className={greeting ? 'mt-3' : undefined}>
            <SearchBox query={query} onQueryChange={handleQueryChange} onSubmit={onSearchSubmit} interactive={interactive} placeholder={settings.searchPlaceholder} onFocus={onPhoneOpen ?? reopen} look="box" />
            {phonePanel}
          </div>
        )}
      </section>

      {/* Computer (board D4, Dec 16): the search, grey, with Set location
          and Tell us beside it, and no header over it (globals.css hides
          it on this page). The photo, the headline and the questions to try
          went with board D. `z-30` keeps the results over Right now. */}
      <section data-spot="top" data-testid="desktop-hero" className="relative z-30 order-1 hidden pt-[34px] desktop:block">
        {/* The phone's h1 is hidden here with its section. */}
        <h1 className="sr-only">{headline || settings.heroTitle}</h1>
        <div className="flex items-center gap-6">
          {ui.search.landing && (
            <div ref={searchShellRef} className="relative min-w-0 flex-1">
              <SearchBox query={query} onQueryChange={handleQueryChange} onSubmit={onSearchSubmit} interactive={interactive} placeholder={settings.searchPlaceholder} onFocus={reopen} look="box" />
              {/* Over the page, right under the box (canvas board 8b). */}
              {dropdownOpen && <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-20">{searchPanel}</div>}
            </div>
          )}
          {/* Board D4's pills: grey like the search, no outline or shadow (the
              header's white ones are for a bar over a page). */}
          {actions && <div className={`ml-auto flex shrink-0 ${actionsClassName} items-center gap-2 [&_button]:!border-0 [&_button]:!bg-slate-100 [&_button]:!px-4 [&_button]:!py-2.5 [&_button]:!shadow-none [&_button:hover]:!bg-slate-200`}>{actions}</div>}
        </div>
      </section>
    </div>
  )
}
