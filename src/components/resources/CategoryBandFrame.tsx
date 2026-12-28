'use client'

import Image from 'next/image'
import type { ReactNode } from 'react'
import { photoProps } from '@/lib/imageHosts'
import { categoryTint } from '@/lib/categoryColor'
import { useIsMobile } from '@/lib/useIsMobile'
import dynamic from 'next/dynamic'

// A computer's alone, and only once the page is up: a phone never fetches it.
const PageRail = dynamic(() => import('@/components/home/PageRail'), { ssr: false })

type FrameProps = {
  /** The band's color — a category's own pin color (getCategoryColor), or a
   *  fixed color for a pseudo-category with no CategoryConfig row. */
  color: string
  /** A photo to show muted under the color, e.g. CategoryConfig.cardImageUrl.
   *  Omit (or null) for the plain wash — most categories, and every caller
   *  with nowhere to store a photo (Hospitals has no CategoryConfig row). */
  imageUrl?: string | null
  /** A page's heading (HeroTitle): with it there's no band and no picture,
   *  only the heading over the page (Dec 24). */
  hero?: ReactNode
  /** With `hero`: the page's own menu, drawn in the rail. */
  rail?: ReactNode
  /** With `hero`: false leaves Coming up out of the rail (the Zmanim page). */
  comingUp?: boolean
  children: ReactNode
}

/** A page's heading (on a photo until Dec 24, board H4): a small count
 *  over the title, and one line under it. The category pages draw their own (GenericDirectory,
 *  whose line has a button); the Eruv and Zmanim pages use this, so they
 *  look like the category pages around them (the user, Nov 15). */
export function HeroTitle({ eyebrow, title, line }: { eyebrow?: ReactNode; title: string; line?: ReactNode }) {
  return (
    <>
      {/* Held open while it loads, so the title doesn't move down. */}
      <p className="min-h-[19.5px] text-[0.8125rem] font-semibold text-muted" data-testid="category-hero-count">
        {eyebrow}
      </p>
      <h1 className="mt-1 text-[2rem] font-extrabold leading-[1.1]">{title}</h1>
      {line && <p className="mt-2 flex items-center gap-1.5 text-[0.9375rem] text-muted">{line}</p>}
    </>
  )
}

/** The full-bleed photo/color band, plus the thin frame that continues
 *  around everything the caller wraps in it (header, filters, listing
 *  content) — one continuous piece rather than a banner floating above
 *  ungrouped text. Desktop only: on mobile this renders `children` with no
 *  wrapping at all, since mobile's own home->category slide (navTransitions)
 *  already communicates hierarchy on its own.
 *
 *  The frame breaks out to the full viewport width the same way
 *  ResourceMapView's mobile map band does (relative left-1/2 w-page
 *  -translate-x-1/2 — safe against horizontal scroll because the element is
 *  exactly the page's width, same reasoning as globals.css's html{overflow-x:hidden});
 *  the photo fills it edge to edge, while a nested max-w-6xl/px-4 column
 *  keeps `children` aligned with the rest of the page.
 *
 *  The `border-x` only wraps `children`, not the photo band above it — it
 *  used to run the full height, which put a 1px slate-200 hairline down
 *  both edges of the photo itself. Structurally that's the frame doing
 *  exactly what its own doc says (one continuous piece), but against a
 *  photo a 1px line at the true edge reads as the photo falling a pixel
 *  short of "full-bleed," not as a border — confirmed against a live
 *  deployment. The photo now runs completely clean to both edges; the
 *  frame still continues around the header/filters/listing content below
 *  it, just starting after the photo instead of through it.
 *
 *  `-mt-12` cancels SlugScreen's `<main>` `pt-8` (32px) plus the 16px of
 *  margin the TurnstileWidget placeholder (`my-2`, rendered ahead of every
 *  directory screen whether or not the widget itself is visible) adds above
 *  it — 48px total — so the frame starts flush under SiteHeader instead of
 *  floating below a gap. */
export function CategoryBandFrame({ color, imageUrl, hero, rail, comingUp, children }: FrameProps) {
  const isMobile = useIsMobile()
  // The rail's own code is fetched where there's a rail to draw.
  const wide = !useIsMobile('(max-width: 1279px)')
  if (isMobile) return <>{children}</>

  const bandImage = imageUrl?.trim() || null

  if (hero) {
    return (
      // The home's three columns on a page with no map (Dec 24): its
      // heading and what it holds in the home's middle column, and the
      // home's rail beside it (PageRail), with the page's own menu in it.
      // The user, of You, Zmanim, About and Privacy on a computer: "should
      // you still have the right now and general right hand stuff there",
      // and of About and Privacy, "really crunched". Until then these
      // pages had a photo band (to Dec 24, morning) and then a plain title
      // over one wide area, with the site header's bar across the top.
      //
      // `data-rail-page`: globals.css takes the page's own <main> to the
      // full width for it, and hides the site header where the rail shows
      // (its Set location and Tell us are the rail's first row). All of it
      // `desktop:`: a phone's first paint, before it has been measured,
      // draws this branch too, and looks like the phone's page.
      <div className="desktop:flex desktop:items-start desktop:gap-8" data-rail-page="" data-testid="category-hero">
        <div className="min-w-0 desktop:min-h-dvh desktop:max-w-[640px] desktop:flex-1 desktop:border-r desktop:border-slate-200 desktop:px-5 desktop:pb-16 desktop:pt-[34px]">
          <div className="hidden pb-2 text-ink desktop:block">{hero}</div>
          {children}
        </div>
        {/* Its room is held from the first paint, so the middle never moves
            when the rail arrives. Twitter drops its own under 1280px. */}
        <div className="sticky top-0 hidden w-[350px] shrink-0 pt-[34px] min-[1280px]:block" data-testid="page-rail">
          {wide && <PageRail menu={rail} comingUp={comingUp} />}
        </div>
      </div>
    )
  }

  return (
    // Full-bleed breakout via margins (`bleed-x`), not
    // left-1/2 + -translate-x-1/2 (what this used to do, and what
    // ResourceMapView's mobile band still does): a `translate` is a CSS
    // transform, and a transform on an ancestor creates a new containing
    // block for any `position: fixed` descendant instead of the viewport.
    // `children` here is the whole category screen, listing grid included,
    // and the computer's listing dialog then (ListingDetailModal, gone
    // since Nov 19; any `fixed` overlay drawn in place now) was
    // `fixed inset-0` — so with the transform in place that dialog was
    // positioned relative to THIS div's own box, which moves as the page
    // scrolls, instead of staying centered in the viewport. Confirmed live:
    // the dialog's on-screen position tracked scroll offset exactly.
    // Margins achieve the identical full-bleed layout without ever setting
    // a transform, so nothing downstream loses the viewport as its
    // containing block.
    <div className="relative -mt-12 bleed-x border-t border-slate-200">
      <div
        // 132px, down from 224: short enough that the list and the map
        // beside it start above the fold on a 1440x900 screen.
        className="relative h-[132px] overflow-hidden"
        style={!bandImage ? { backgroundColor: categoryTint(color) } : undefined}
      >
        {bandImage && (
          <Image src={bandImage} alt="" fill sizes="100vw" className="object-cover" {...photoProps(bandImage)} />
        )}
      </div>
      <div className="border-x border-slate-200">
        <div className="mx-auto max-w-6xl px-4">{children}</div>
      </div>
    </div>
  )
}
