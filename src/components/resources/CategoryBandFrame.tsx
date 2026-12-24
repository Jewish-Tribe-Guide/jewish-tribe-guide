'use client'

import Image from 'next/image'
import type { ReactNode } from 'react'
import { photoProps } from '@/lib/imageHosts'
import { categoryTint } from '@/lib/categoryColor'
import { useIsMobile } from '@/lib/useIsMobile'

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
export function CategoryBandFrame({ color, imageUrl, hero, children }: FrameProps) {
  const isMobile = useIsMobile()
  if (isMobile) return <>{children}</>

  const bandImage = imageUrl?.trim() || null

  if (hero) {
    return (
      // A title and no picture (Dec 24). Until then these pages (You,
      // Zmanim, About, Privacy, What changed, Feedback) kept the photo band
      // the category pages lost on Dec 16 (board P5), and looked like
      // another site beside them (the user: "still have old header picture
      // thing"). The title is hidden on a phone's first paint, before it
      // has been measured: a phone's page has its own.
      <div className="relative" data-testid="category-hero">
        <div className="mx-auto hidden max-w-6xl px-4 pb-2 text-ink desktop:block">{hero}</div>
        <div className="mx-auto max-w-6xl px-4">{children}</div>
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
