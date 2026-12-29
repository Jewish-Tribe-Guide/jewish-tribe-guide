'use client'

import { FitTitle } from './FitTitle'
import { type MouseEvent, type ReactNode, Suspense, useState, useSyncExternalStore } from 'react'
import { usePathname } from 'next/navigation'
import Image from 'next/image'
import { storageThumbnailUrl } from '@/lib/imageHosts'
import Link from 'next/link'
import LocationControl, { type LocationControls } from '@/components/home/LocationControl'
import CommunitySwitcher from '@/components/CommunitySwitcher'
import { MessageIcon, StarOfDavid } from '@/components/icons'
import { requestTellUs } from '@/lib/addHere'
import { useSiteSettings } from '@/lib/useSiteSettings'
import { useActiveCommunity, useContributions } from '@/lib/communityContext'
import { type ScreenHeaderState, useHeaderCollapsed, useHeaderOverlaid, useScreenHeader, useScrolledPastTop } from '@/lib/headerVisibility'
import { useCategoriesIfAny } from '@/lib/contentContext'
import { screenHeaderFromPath } from '@/lib/screenHeaderFromPath'
import { useMeasuredIsMobile } from '@/lib/useIsMobile'
import { routes } from '@/lib/routes'
import { isModifiedClick } from '@/lib/isModifiedClick'
import { iconVersion, type SiteSettings } from '@/lib/siteSettings'
import { SITE_NAME_STEPS, siteNameSize } from '@/lib/headerTitleSize'
import { landedFromOutside } from '@/lib/backOnSite'

type Props = {
  /** Called when the visitor clicks the site title — takes them back to the
   *  Landing page. */
  onGoHome: () => void
  /** Address anchor for proximity sorting (top-right pill). */
  location: LocationControls
  /** Admin-preview only: render with these settings instead of the live,
   *  fetched ones — used by the Site tab's Preview button. */
  previewSettings?: SiteSettings
  /** Admin category preview only (CategoryPreview.tsx) — that tool renders
   *  this header around one isolated category screen, and always has since
   *  before HeaderNav existed (SectionTabs, its predecessor, never mounted
   *  there either — it only ever lived on the home screen). A full
   *  Categories/Map/More nav navigating out of that isolated preview isn't
   *  something that tool ever offered, so this keeps it that way rather than
   *  silently gaining site-wide nav chrome it wasn't designed around. */
  hideNav?: boolean
}

export default function SiteHeader({ onGoHome, location, previewSettings, hideNav }: Props) {
  const live = useSiteSettings()
  const settings = previewSettings ?? live
  const { community, communities, setCommunity } = useActiveCommunity()

  // The admin preview renders this header against a draft, not the live site —
  // a switcher there would change what the real visitor sees from inside a
  // preview, so it's suppressed by passing no communities.
  const switchable = previewSettings ? null : communities

  const collapsed = useHeaderCollapsed()
  const contributions = useContributions()
  const measured = useMeasuredIsMobile()
  const isMobile = measured ?? false

  // Desktop-only: Landing opts the home screen into a transparent header
  // over its photo hero (useHeaderOverlay) until the page scrolls past the
  // hero, at which point the header goes solid the same way it always has
  // everywhere else. Neither hook does anything on mobile — see the
  // desktop-only classes below, and headerVisibility.tsx's own docs.
  const overlaid = useHeaderOverlaid()
  // Only a computer's header changes on scroll (below); a phone's stays
  // the page's white.
  const scrolledPastTop = useScrolledPastTop(0)
  const transparent = overlaid && !scrolledPastTop && !collapsed

  // On mobile, a drill-down screen — a category directory (GenericDirectory),
  // Zmanim, the eruv, About/Privacy (PageScreenHeader), Feedback — swaps
  // the static site name for its own "‹ {title}", the same pattern the cRc
  // Kosher app's own drill-down screens use. Desktop keeps the site name
  // instead — its persistent logo/nav is already a permanent way back to
  // Home, and the screen's own heading already says where you are, so this
  // only ever applies at mobile widths.
  const screenHeader = useScreenHeader()
  // The guide's name over a place's title only where a visitor landed
  // from outside (a shared link); reached from inside, the plain title.
  // Read on every render, so moving on (each screen sets its header)
  // drops it; the server's render keeps it.
  const fromOutside = useSyncExternalStore(noSubscription, () => landedFromOutside(), () => true)
  // A tab's own page (no Back): its name where the site's would be, beside
  // the logo, on a phone. A computer keeps the site's name.

  // A phone's header stays put while you scroll, as WhatsApp's and
  // iMessage's do (the user, Dec 11: "header stay put"). It used to slide
  // away scrolling down; with Tell us in it, that took the site's main
  // action off the screen while reading a list.

  // `collapsed` (a whole screen, like the mobile map, saying "get out of the
  // way for as long as I'm mounted") is `invisible h-0`, not `hidden`
  // (display: none) and not just translated off-screen.
  //
  // `position: sticky` still occupies its normal box in the document flow
  // even when transformed away — transforms are paint-only, they don't
  // affect layout — so a translated-but-still-`sticky` header left a
  // header-height gap of empty space at the top of the screen it was
  // supposedly out of, and the map rendered starting below that gap rather
  // than filling it. `h-0` closes that gap.
  //
  // `display: none` also closes it, and was the first thing tried — but it
  // removes the header's entire subtree from rendering, and that subtree is
  // where LocationControl's popover lives. The mobile map's pin FAB opens
  // that exact popover (see ResourceMapView) while the header is collapsed,
  // and with `hidden` there was nothing left mounted to open — confirmed
  // live: the popover's own text was still in the DOM, genuinely present,
  // just not painted anywhere. `invisible` (visibility: hidden) hides the
  // header's own content the same way, but — unlike display — a descendant
  // can opt back in with its own `visible`, which is exactly what the
  // popover does (see its wrapper in LocationControl.tsx), so it can still
  // render while everything else in the collapsed header stays gone.
  // Mobile classes are byte-for-byte what they were before this — only the
  // `desktop:` utilities below change behavior, and only while `transparent`
  // is true (the home screen, unscrolled). Once scrolled, or on any other
  // screen, desktop gets the same solid white/border treatment it always
  // has, just spelled out under `desktop:` instead of falling through to
  // the shared `bg-white/90 backdrop-blur` mobile treatment.
  //
  // A phone's header is the page's own white, scrolled or not, with no line
  // under it. It used to frost with a hairline once scrolled; the user,
  // Dec 11: "that little color change … I think we can lose that". A
  // computer's is solid white with its border.
  const className = collapsed
    ? 'invisible h-0 overflow-visible'
    : `sticky top-0 z-40 pt-[env(safe-area-inset-top)] desktop:transition-colors desktop:duration-300 bg-surface desktop:border-b ${
        transparent
          ? 'desktop:bg-transparent desktop:border-transparent'
          : 'desktop:bg-white desktop:border-slate-200/80'
      }`

  // The header's left end: a drill-down's "‹ {title}", or the logo and
  // the site's name (a tab's name in its place on a phone).
  const renderLeft = (mobile: boolean, sh: ScreenHeaderState) => {
    // On a computer the logo and name are the side column's (board D4,
    // Dec 16); the admin's category preview, which has no column, keeps them.
    if (!mobile && !hideNav) return null
    const showScreenHeader = mobile && !!sh?.onBack
    const tabTitle = mobile && sh && !sh.onBack ? sh.title : null
    const screenHeader = sh
    const isMobile = mobile
    return showScreenHeader && screenHeader ? (
            <button
              onClick={screenHeader.onBack}
              // On a screen stepped into for one task it is that screen's
              // Back, and says so; the screen's own heading names it.
              aria-label={screenHeader.task ? 'Back' : undefined}
              className="flex min-w-0 shrink items-center gap-3 cursor-pointer group text-left"
            >
              {/* Same footprint and gap as the logo mark below footprint and gap-2.5 as the logo mark below, so
                  the title lands at the exact x-position it does on the home
                  screen — a visitor's eye doesn't have to re-find it after a
                  back-navigation. Circular chip (border + white fill + shadow),
                  not a bare icon: mirrors LocationControl's own pill on the
                  opposite side of this row, so the two ends of the header read
                  as a matched pair rather than one polished control and one
                  plain glyph — the same "circular back button" treatment apps
                  like WhatsApp use. */}
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/90 shadow-[0_0_0_1px_rgba(15,23,42,0.07),0_2px_6px_rgba(15,23,42,0.10)]">
                <svg
                  className="h-6 w-6 text-slate-900"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
              </span>
              <span className="min-w-0 flex-1">
                {screenHeader.named && fromOutside && <span className="block truncate text-xs font-bold tracking-wide text-muted">{settings.name}</span>}
                {screenHeader.named && fromOutside ? (
                  <span className="block truncate text-lg font-bold leading-tight tracking-tight text-slate-900">{screenHeader.title}</span>
                ) : (
                  <FitTitle text={screenHeader.title} className="block truncate font-bold leading-tight tracking-tight text-slate-900" />
                )}
              </span>
            </button>
          ) : (() => {
            const mark = settings.logoUrl?.trim() && mobile ? (
              <PhoneLogo src={settings.logoUrl} community={community.slug} draft={!!previewSettings} />
            ) : settings.logoUrl?.trim() ? (
              // next/image rather than a CSS background. Beyond the resizing and
              // format negotiation, this also closes a small hole: the URL used
              // to be interpolated straight into a style string, so an admin
              // logo URL containing a ")" broke the rule, and the value was
              // never escaped. Here it's an attribute, handled by React.
              <span
                className="block relative h-9 w-9 shrink-0 overflow-hidden rounded-xl desktop:h-11 desktop:w-11"
                aria-hidden="true"
                data-community-logo
              >
                <LogoImage src={settings.logoUrl} />
              </span>
            ) : (
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-white">
                <StarOfDavid className="h-5 w-5" />
              </span>
            )
            // Tagline used to render as a second line here — dropped along
            // with the header's own extra height (h-16 → h-14 below): it said
            // roughly the same thing the hero's mission line says a few
            // pixels of scroll later ("Guide for residents, visitors, and
            // patients" next to the hero's own mission sentence), so the
            // header carried the message twice before a visitor had read
            // either in full. That was the tagline's only render site, so the
            // setting itself is gone too.
            // The site's name on a phone is 20 bold (SITE_NAME_STEPS, Dec 11);
            // a tab's name keeps its size.
            const titleOf = (text: string, tab = false, tucks = !tab) => (
              <FitTitle
                text={text}
                testId={tab ? 'header-tab-title' : undefined}
                steps={tab ? undefined : SITE_NAME_STEPS}
                guess={tab ? undefined : siteNameSize}
                className={`min-w-0 flex-1 truncate font-bold leading-tight tracking-tight text-slate-900 group-hover:text-primary transition-colors desktop:text-2xl desktop:font-extrabold desktop:text-ink${tucks ? ' site-name-tucks' : ''}`}
              />
            )
            // The phone home's large name hides this one while it shows
            // (HomeTitle, `site-name-tucks` in globals.css). Not as the
            // community switcher, which has to stay findable.
            const title = titleOf(settings.name)
  
            // A real <Link>, not a <button onClick> — is what makes cmd/ctrl/
            // middle-click "open in new tab" work, which a click handler alone
            // never supports regardless of what it navigates to. Still calls
            // onGoHome() on a plain click rather than leaving it to Link's own
            // href-driven navigation: goHome (useSiteNavigation) also resets
            // Landing's local search/scroll state when the visitor is already
            // home — a real behavior beyond the URL change that Link's default
            // click handling doesn't know to do. preventDefault only for a
            // plain click, so a modified one still falls through to the
            // browser's native new-tab/new-window handling on the underlying
            // <a> untouched.
            const goHomeClick = (e: MouseEvent) => {
              if (isModifiedClick(e)) return
              e.preventDefault()
              onGoHome()
            }
  
            // One community: the header is exactly what it always was — the whole
            // mark-plus-title block is a single "go home" link.
            //
            // On mobile, though, this block only ever renders on the home
            // screen itself — every other screen swaps it for the back button
            // above (showScreenHeader) or the header collapses entirely (the
            // map) — so there's nowhere for "go home" to usefully go. Plain,
            // non-interactive text there instead of a link to the page you're
            // already on.
            if (!switchable || switchable.length < 2) {
              if (isMobile) {
                return (
                  <span className="flex min-w-0 shrink items-center gap-3">
                    {mark}
                    {tabTitle ? titleOf(tabTitle, true) : title}
                  </span>
                )
              }
              return (
                <Link
                  href={routes.home(community.slug)}
                  onClick={goHomeClick}
                  className="flex min-w-0 shrink items-center gap-2.5 cursor-pointer group text-left"
                >
                  {mark}
                  {title}
                </Link>
              )
            }
  
            // Several communities: the title becomes the switcher (it already
            // names where you are), so "go home" moves onto the mark beside it.
            // It keeps the community's name on a tab's page too: a tab's name
            // there would hide which community this is.
            // Split into two controls rather than one because a button can't
            // nest inside a button.
            return (
              <div className="flex min-w-0 shrink items-center gap-3 desktop:gap-2.5 group">
                <Link href={routes.home(community.slug)} onClick={goHomeClick} aria-label="Home" className="contents cursor-pointer">
                  {mark}
                </Link>
                <CommunitySwitcher
                  communities={switchable}
                  activeSlug={community?.slug ?? null}
                  onSelect={setCommunity}
                >
                  {titleOf(settings.name, false, false)}
                </CommunitySwitcher>
              </div>
            )
          })()
  }

  return (
    <header
      data-site-header
      className={className}
      // Named so the browser's View Transition (SlugScreen/Landing's
      // directional slide, see navTransitions.ts) treats this header as its
      // own stable layer instead of sweeping it into the sliding content —
      // see globals.css's own `::view-transition-group(site-header)` rule,
      // which suppresses any animation on it. Without this, the header
      // would visibly slide/flash along with the content, breaking the one
      // fixed reference point a directional transition depends on.
      //
      // 'none' while collapsed — a *named* `view-transition-name` forces
      // Chromium to promote the element to its own top-layer-adjacent paint
      // layer permanently, not just during an active transition (confirmed
      // live: removing the name was the only thing that fixed it — z-index
      // on the header, or on descendants, made no difference at all, not
      // even z-index: 9999). That silently wins against EVERY normal
      // z-index in the document, including the mobile map's own fullscreen
      // `z-50` layer (ResourceMapView.tsx) sitting on top of this collapsed
      // (invisible, zero-height) header — so LocationControl's popover,
      // opened by the map's own pin button while collapsed (see that
      // component's own doc), rendered and even reported itself `open`,
      // just never actually paintable above the map. Nothing here needs the
      // name while collapsed anyway: there's no visible header content for
      // a slide transition to protect.
      style={{ viewTransitionName: collapsed ? 'none' : 'site-header' }}
    >
      {/* 62 tall on a phone, its buttons 44 and 16 from the edges, 12 apart
          (WhatsApp's, board phone-layout-3), sitting a point above centre. */}
      <div className="relative max-w-6xl mx-auto px-4 sm:px-6 h-[62px] pb-[2px] desktop:h-[60px] desktop:pb-0 flex items-center gap-3 desktop:gap-10">
        {measured === null ? (
          // Not measured yet (the server's render, and the client's until
          // its first effect): both ends, and CSS picks. A phone's first
          // paint was the computer's, the site's name where "‹ Food" goes
          // (the user, Nov 22; e2e/first-paint.spec.ts).
          <>
            <div className="contents desktop:hidden">
              {screenHeader ? (
                renderLeft(true, screenHeader)
              ) : (
                <Suspense fallback={renderLeft(true, null)}>
                  <ScreenHeaderFromPath>{(sh) => renderLeft(true, sh)}</ScreenHeaderFromPath>
                </Suspense>
              )}
            </div>
            <div className="hidden desktop:contents">{renderLeft(false, screenHeader)}</div>
          </>
        ) : (
          renderLeft(isMobile, screenHeader)
        )}


        {/* Tell us on the outside, location inside it (the user, Dec 11:
            "let's swap tell us and location"), as WhatsApp keeps its
            filled + at the edge. */}
        {/* Not on a screen stepped into for one task (ScreenHeaderState's
            `task`): its header is the title and Back alone. */}
        {!screenHeader?.task && (
          <div className="ml-auto flex items-center gap-3 desktop:gap-2">
            <LocationControl controls={location} />
            {contributions.add && <HeaderAddButton />}
          </div>
        )}
      </div>
      {/* White diagonal shape behind the logo/nav, overlaid+unscrolled only,
          desktop only — the mockup's white panel on the left ending in a
          slanted edge, with the hero photo visible through the rest of the
          header strip. `aria-hidden`: purely decorative. A sibling of the
          content row above (both direct children of <header>, which is
          itself `position: sticky` and so the containing block this
          `absolute` shape sizes against — full header width, not the row's
          own max-w-6xl column), not nested inside it: e2e/header.spec.ts's
          Categories mega-menu test finds the content row by `header > div`,
          the first direct child of <header>, so this has to come SECOND in
          source order. `-z-10` (rather than earlier DOM order) is what
          keeps it painted behind the row's real content despite coming
          after it. */}
      {transparent && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 -z-10 hidden w-[58%] desktop:block bg-white/95"
          style={{ clipPath: 'polygon(0 0, 100% 0, 94% 100%, 0 100%)' }}
        />
      )}
    </header>
  )
}

/** "Tell us" (tracker 115, board D1): in the header, beside Set location,
 *  on every screen with the header, the Map included, in place of a
 *  floating button. Plain ink since Dec 12 ("Too much blue"): on a phone a
 *  44pt white circle with the speech bubble, the same circle as the
 *  location pin beside it and Back (Dec 12: "one has circle around and
 *  one doesn't"); the same pill as Set location, with words, on a
 *  computer; it was a blue circle, as WhatsApp's green + is (board phone-layout-7, Dec 11:
 *  "let's go with B"); it floated at the bottom right until then, and over
 *  an open listing's sheet until later that day.
 *  It opens the screen's own box if
 *  it has one (a category page's knows its category, and the listing open
 *  on it), else the site's (src/lib/addHere.ts). Not on the full-screen
 *  Map, which paints over the header (the user, Nov 27: no Add on the Map).
 *  It was "+ Add or update" until Dec 6; "Tell us" is short enough to show
 *  at every computer width. */
/** The phone header's round button: Back, the location pin, Tell us. */
export const HEADER_CIRCLE = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/90 shadow-[0_0_0_1px_rgba(15,23,42,0.07),0_2px_6px_rgba(15,23,42,0.10)]'

const noSubscription = () => () => {}

export function HeaderAddButton({ testId = 'header-add' }: { testId?: string } = {}) {
  return (
    <button
      type="button"
      onClick={requestTellUs}
      data-testid={testId}
      // The icon alone under 1100px: beside the nav and Set location, the
      // words pushed a 660px window sideways and wrapped the site's name at
      // 1024. The name stays "Tell us" either way.
      aria-label="Tell us"
      title="Tell us"
      className={`${HEADER_CIRCLE} inline-flex text-ink transition-all active:bg-slate-50 cursor-pointer whitespace-nowrap desktop:h-auto desktop:w-auto desktop:gap-1.5 desktop:border desktop:border-slate-200 desktop:bg-white desktop:px-2.5 desktop:py-2 desktop:text-sm desktop:font-bold desktop:shadow-sm desktop:hover:border-slate-300 desktop:hover:shadow-md min-[1100px]:desktop:px-4`}
    >
      <MessageIcon className="h-6 w-6 shrink-0 desktop:h-4 desktop:w-4" />
      <span className="hidden desktop:min-[1100px]:inline">Tell us</span>
    </button>
  )
}

/** The community's logo, drawn at 36-44px. Never through Vercel's metered
 *  optimizer: uploading a new logo once put a fresh URL in front of an
 *  exhausted quota, /_next/image answered 402, and the header showed a broken
 *  image while every cached photo carried on. An upload is fetched as
 *  Storage's own small copy instead (88px, sharp at 2x), falling back to the
 *  original if that fails, as CategoryIcon does; it was the whole 1024px
 *  file on every page until Nov 20. A logo hosted elsewhere is drawn as it is. */
export function LogoImage({ src }: { src: string }) {
  const thumb = storageThumbnailUrl(src, 44)
  const [failedThumb, setFailedThumb] = useState<string | null>(null)
  const useThumb = thumb !== null && failedThumb !== thumb
  return (
    <Image
      src={useThumb ? thumb : src}
      alt=""
      fill
      sizes="(min-width: 640px) 44px, 36px"
      className="object-cover"
      unoptimized
      onError={useThumb ? () => setFailedThumb(thumb) : undefined}
    />
  )
}

/** The logo on a phone, bare: no tile, 44 tall, as wide as it is (board
 *  phone-layout-7, Dec 11). Drawn from /icons/header/<community>, which takes
 *  the white from around the uploaded file. Where that isn't there (no logo
 *  could be read, or the admin's preview of a logo not saved yet), the
 *  uploaded file in a 44 white circle instead (take 5). */
function PhoneLogo({ src, community, draft }: { src: string; community: string; draft: boolean }) {
  const [failed, setFailed] = useState(false)
  if (draft || failed) {
    return (
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/90 shadow-[0_0_0_1px_rgba(15,23,42,0.07),0_2px_6px_rgba(15,23,42,0.10)]" aria-hidden="true" data-community-logo>
        <span className="relative block h-8 w-8 overflow-hidden rounded-md">
          <LogoImage src={src} />
        </span>
      </span>
    )
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- our own route's PNG at its final size; the optimizer adds a hop
    <img
      src={`/icons/header/${community}?v=${iconVersion(src)}`}
      alt=""
      aria-hidden="true"
      data-testid="header-logo"
      data-community-logo
      className="block h-11 w-auto max-w-14 shrink-0 object-contain"
      onError={() => setFailed(true)}
    />
  )
}

/** The screen's own header, guessed from the address, for the paint before
 *  the screen has said it (useSetScreenHeader runs in an effect). Reads the
 *  path, so it sits in its own Suspense boundary, as the tab bar does
 *  (SiteChrome): where the path isn't known ahead, the fallback is the
 *  logo and the site's name, as before. */
function ScreenHeaderFromPath({ children }: { children: (sh: ScreenHeaderState) => ReactNode }) {
  const pathname = usePathname()
  const categories = useCategoriesIfAny()
  const settings = useSiteSettings()
  return children(screenHeaderFromPath(pathname, categories ?? [], settings.mobileTabs ?? null))
}
