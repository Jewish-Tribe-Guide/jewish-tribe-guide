'use client'

import IntentLink, { LinkPending } from '@/components/IntentLink'
import type { DirectoryResource } from '@/types'
import { CategoryGlyph } from '@/lib/categoryIcons'
import { useCategoriesIfAny } from '@/lib/contentContext'
import { getCategoryColor } from '@/lib/categoryColor'
import { categoryCircleStyle } from '@/lib/categoryCircle'
import { BrowseFoot, useBrowseCards } from './BrowseAll'
import type { CardDef } from './sections'

/** Most places first. A card that counts nothing (a form, a page) after
 *  those that do, and ties, in the admin's order. Until the places load,
 *  the admin's order as it is. */
export function mostListedFirst(cards: readonly CardDef[], counts: Record<string, number> | null): CardDef[] {
  if (!counts) return [...cards]
  const n = (card: CardDef) => (card.count && card.id ? (counts[card.id] ?? 0) : -1)
  return [...cards].sort((a, b) => n(b) - n(a))
}

// ── The phone home's categories, as tiles (the user, Oct 17) ────────────────
// The list read as dull: every row alike, three screens of it. Tiles, each
// in its own colour: the site's line glyph on its tint and its name. Not
// the old photo tiles (stock photos, one download each). Most places first,
// as the computer's grid (the user, Oct 17), and no count under a tile
// (the user, Oct 17): the order already says which are biggest, "Cemetery
// 1" made the guide look thin, and the category page says how many. No
// group headings: tried under them, a group of one or two left tiles alone
// in a row (the user, on a phone: back to without). Every category is a
// tile, since this is where a phone browses: no "Also:" line of the ones
// that didn't fit.
//
// Board J2b (the user, Nov 11): each tile is now the category's one
// picture, square, with its name on it over a dark fade. That brings back
// photo tiles, which Oct 17 had set aside (one download each), so the
// photos are small copies sized to the tile. A category with no picture is
// its own tint with its line icon, the name dark under it.
//
// Board K1c (the user, Nov 11): the tiles sit in one white box under a
// small "Explore by Category" label, the same as Right now's label and box
// above, so the two halves of the home read as a pair. Each name is in the
// middle of its tile ("I'm fighting my brain/eyes which wants to look
// center"), over an even darkening rather than a fade at the bottom. No
// icons on the home ("It feels childish"): a category with no picture is
// its tint with its name in the middle.
//
// Board M1 (the user, Nov 12: "Build M1"): the white box round the tiles
// is gone. The photos are cards already, so a card round them read as a
// box in a box. The tiles sit on the page under their label, as wide as
// Right now's card; the matching labels are what tie the two together.
//
// Board R3 (the user, Nov 14: "let's do it"): the name moves under the
// picture, in dark text. Right now's rows became photos with white words
// on them (Q1), and tiles the same made the page one run of pictures; a
// picture with its name under it reads as a menu, apart from the answer
// above it. A category with no picture keeps its tint as the picture.
//
// The user, Dec 12 ("dude I'm now even wondering if the categories on
// homepage don't need pictures", then "I'm open to trying dropping
// category pictures"): a list, like a phone's settings. Each row is the
// category's line icon on its tint, its name and a chevron, in one card,
// the divider starting at the name. A change to K1c's "no icons on the
// home": the photos it chose them over are gone, and the line icons are
// the ones every listing row already wears.
//
// Board H2b (the user, Dec 12, "Yes, build both", and "icons over
// pictures"): a grid of four across, each the line icon on a bigger tint
// with the name under it, so the categories read as a menu, apart from
// Right now's answers above, which took over the list's card of lines.
//
// The user, Dec 13 ("Let's do no boxes, no chevron"; board
// home-aligned-dec13): a tile is its line icon alone, in its colour, with
// no tinted square behind it, so it doesn't read as a button.
//
// Board home-colour-dec13b, C (the user, Dec 13: "My fear is lack of color
// on the site, mainly home page", then "Yes, build C"): each icon on a
// round circle in its category's colour, a pale and a deep shade of the
// pin's colour on the Map, swapped in dark mode (categoryCircle.ts).
// Round, not the earlier square, and bigger, so it reads as colour rather
// than as a button.

/** The phone home's label over a box (Right now, Explore by Category):
 *  small, grey, capitals. */
export const HOME_LABEL = 'mb-2 text-[1.0625rem] font-bold tracking-tight text-ink'
/** The phone home's categories (board H2b, Dec 12): four across, 6px
 *  apart (TILE_GAP_PX). */
export const TILE_GRID = 'grid grid-cols-4 gap-x-1.5 gap-y-3.5'
const TILE_GAP_PX = 6
/** A tile's circle, 52px, centred in its column; its icon is 28px. */
const TILE_CIRCLE_PX = 52
/** How far in Right now's rows start their circle, so it begins where the
 *  first column's circle does (the user, Dec 13: "have the beginning of the
 *  icon on right now start at beginning of icon on categories"): half a
 *  column, less half the circle. Right now's list is as wide as the grid. */
export const FIRST_TILE_ICON_INSET = `calc((100% - ${3 * TILE_GAP_PX}px) / 8 - ${TILE_CIRCLE_PX / 2}px)`

export default function CategoryTiles({ communitySlug, listings }: { communitySlug: string; listings: readonly DirectoryResource[] | null }) {
  const { sections, counts } = useBrowseCards(communitySlug, listings)
  if (sections === null) {
    return (
      <div aria-hidden="true" className={TILE_GRID}>
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} className="flex flex-col items-center gap-1.5">
            <span className="h-[52px] w-[52px] animate-pulse rounded-full bg-slate-100" />
            <span className="h-3 w-14 animate-pulse rounded bg-slate-100" />
          </div>
        ))}
      </div>
    )
  }
  const cards = mostListedFirst(sections.flatMap((s) => s.cards), counts)
  return (
    <section data-testid="category-tiles" aria-labelledby="category-tiles-title">
      <h2 id="category-tiles-title" className={HOME_LABEL}>Explore by Category</h2>
      {/* 2px more under the heading, so the first icons start as far below
          it as Right now's do below its own (the user, Dec 13: "even them
          out"; phone-home.spec.ts measures both). */}
      <ul className={`mt-0.5 ${TILE_GRID}`}>
        {cards.map((card) => (
          <li key={card.id ?? card.title} className="min-w-0">
            <CategoryTile card={card} />
          </li>
        ))}
      </ul>
      <BrowseFoot communitySlug={communitySlug} />
    </section>
  )
}

/** One tile (board H2b, Dec 12): the category's line icon on its circle
 *  (board home-colour-dec13b, Dec 13), and its name under it, centred. */
export function CategoryTile({ card }: { card: CardDef }) {
  // A card that isn't a category (a form, a page) gets the slate fallback.
  const color = getCategoryColor(useCategoriesIfAny() as Parameters<typeof getCategoryColor>[0], card.id ?? '')
  return (
    // Loads on touch and shows the tap at once (IntentLink): a category
    // page can take a moment to draw.
    <IntentLink href={card.href} className="relative flex flex-col items-center gap-1.5 rounded-xl py-1 text-center">
      <span
        aria-hidden="true"
        data-testid="tile-icon"
        className="category-circle flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full"
        style={categoryCircleStyle(color)}
      >
        <CategoryGlyph categoryId={card.id} icon={card.icon} className="h-7 w-7" />
      </span>
      <span data-testid="tile-name" className="w-full break-words text-[0.8125rem] font-medium leading-tight text-ink [hyphens:auto]">
        {card.title}
      </span>
      <LinkPending />
    </IntentLink>
  )
}
