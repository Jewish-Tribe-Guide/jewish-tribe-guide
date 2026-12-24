// Category glyphs — flat white/currentColor line icons (matching the
// hand-drawn stroke style already used in components/icons.tsx: 24x24
// viewBox, stroke-based, round caps/joins), used wherever a category's icon
// renders as a small glyph across the site: the map's pins, filter chips,
// the category picker, listing card avatars, the bottom tab bar, home-screen
// tiles. Swapped in for the plain emoji (category.icon) everywhere it reads
// as an on-screen glyph — a colorful, platform-inconsistent emoji looks
// noticeably rougher at icon scale than a flat line icon does.
//
// This is presentational only — `category.icon` (the emoji) is still the
// real stored value (what an admin picks in the category editor, what a
// category with no hand-built icon here falls back to showing). Nothing
// about the data model changes; this is purely what gets drawn on screen.
//
// Keyed by category id (CategoryConfig.id / MapPoint.filterId) plus the
// synthetic hospitals filter id (see ResourceMapView's HOSPITALS_FILTER_ID).
// A category with no entry here keeps rendering its plain emoji (every call
// site below falls back to `icon`) — this is deliberately not exhaustive,
// just covering the categories real communities actually use; a custom
// admin-created category with no matching entry is unaffected.

import { useCategoriesIfAny } from './contentContext'
import { glyphKeyById, isPageIcon } from './pageIcon'

/** The one stroke every icon in the set is drawn at: about as heavy as the
 *  site's other line icons (header, search, tab bar: 1.8 to 2.2), so the
 *  home weighs what a category page does (Dec 13: "an even experience").
 *  1.5 was tried the same day and read too light beside them. */
const STROKE = 1.75

// Inner SVG markup (no outer <svg> tag) for each category — shared by the
// React component below (CategoryGlyph, via dangerouslySetInnerHTML) and
// the map pin's image (glyphSrcFor).
//
// One matched set (Dec 13, the user: "let's just use what you're
// suggesting"). The icons had been drawn one at a time, at different sizes,
// with the hospital a bold letter "H", and side by side they looked uneven.
// Now every one is a line drawing on the same 24 grid at one stroke.
//
// Most are Lucide's (lucide.dev, v1.91.0), copied from its own files:
//   Lucide icons, ISC License, Copyright (c) 2026 Lucide Icons and
//   Contributors. Permission to use, copy, modify, and/or distribute this
//   software for any purpose with or without fee is hereby granted,
//   provided that the above copyright notice and this permission notice
//   appear in all copies. THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR
//   DISCLAIMS ALL WARRANTIES.
// The rest are ours, drawn to match: the fork and knife (Lucide's
// utensils reads as a pitchfork; a fork and knife pair is what visitors
// recognised on the explore-new-format-ariel-12 branch), the shul's star,
// the eruv's two poles and wire, the headstone and the candles.
const CATEGORY_ICON_MARKUP: Record<string, string> = {
  // Ours: three prongs on a curved base, its handle, and a knife.
  restaurant:
    '<path d="M4 2v6"/><path d="M7 2v6"/><path d="M10 2v6"/><path d="M4 8a3 3 0 0 0 6 0"/><path d="M7 11v11"/><path d="M19.5 2v20"/><path d="M19.5 2C16.7 2.5 15.5 6 15.5 9c0 2 1.3 3.3 4 3.5"/>',
  // Lucide shopping-cart.
  grocery:
    '<path d="m2.05 2.05 1.099-.028a1 1 0 0 1 1.008.815l2.69 14.347A1 1 0 0 0 7.83 18H18"/><path d="M4.563 5h16.435a1 1 0 0 1 .981 1.204l-1.026 6.226A2 2 0 0 1 18.962 14H6.25"/><circle cx="18" cy="20" r="2"/><circle cx="8" cy="20" r="2"/>',
  // Lucide bed.
  hotel: '<path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/>',
  // Lucide droplet.
  mikvah: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5S5 13 5 15a7 7 0 0 0 7 7"/>',
  // Ours: a Star of David, two triangles filling the grid.
  synagogue: '<path d="M12 2.5 20.2 16.75H3.8Z"/><path d="M12 21.5 3.8 7.25h16.4Z"/>',
  // Lucide hospital.
  hospital:
    '<path d="M12 7v4"/><path d="M14 21v-3a2 2 0 0 0-4 0v3"/><path d="M14 9h-4"/><path d="M18 11h2a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2h2"/><path d="M18 21V5a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16"/>',
  // Lucide baby.
  childcare:
    '<path d="M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5"/><path d="M15 12h.01"/><path d="M19.38 6.813A9 9 0 0 1 20.8 10.2a2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1"/><path d="M9 12h.01"/>',
  // Lucide graduation-cap.
  school:
    '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
  // Ours: two poles with the wire between them, for an eruv page (its id
  // isn't `eruv`, so it's picked). The poles stand above the wire so it
  // doesn't read as a letter M.
  eruv: '<path d="M5 22V3"/><path d="M19 22V3"/><path d="M5 6c4.7 1.3 9.3 1.3 14 0"/><path d="M2 22h6"/><path d="M16 22h6"/>',
  // Lucide message-circle.
  whatsapp:
    '<path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719"/>',
  // Lucide users.
  'young-professional':
    '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><path d="M16 3.128a4 4 0 0 1 0 7.744"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><circle cx="9" cy="7" r="4"/>',
  // Ours: a headstone with two lines of inscription. Never a plus on its
  // face: that read as a Christian cross.
  cemetery: '<path d="M5 21V10a7 7 0 0 1 14 0v11"/><path d="M3 21h18"/><path d="M9 11h6"/><path d="M9 15h6"/>',
  // Lucide calendar, a page of dated things, Events (Dec 5).
  calendar: '<path d="M8 2v3"/><path d="M16 2v3"/><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/>',
  // A page that picked the plain icon (board J3).
  squares: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
  // Ours: two Shabbos candles on a base, each with its flame.
  zmanim:
    '<path d="M7 22V12"/><path d="M17 22V12"/><path d="M4 22h16"/><path d="M7 3c1.3 1.6 2 2.9 2 4a2 2 0 0 1-4 0c0-1.1.7-2.4 2-4Z"/><path d="M17 3c1.3 1.6 2 2.9 2 4a2 2 0 0 1-4 0c0-1.1.7-2.4 2-4Z"/>',
}
CATEGORY_ICON_MARKUP.__hospitals__ = CATEGORY_ICON_MARKUP.hospital

/** The plain line icon a category with no icon of its own gets: four
 *  squares, "a category". Its emoji used to show there instead; the site
 *  draws no emoji as icons, and the category editor no longer sets one
 *  (the user, Nov 11). */
const DEFAULT_ICON_MARKUP =
  '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>'

/** Whether CategoryGlyph would draw a hand-built icon for `categoryId`
 *  rather than falling back to plain emoji text — for a caller that needs
 *  to style around that difference (e.g. MobileTabBar's active/inactive
 *  tint only works on the former; raw emoji ignores CSS color). */
export function hasCategoryIcon(categoryId: string | undefined): boolean {
  return !!categoryId && categoryId in CATEGORY_ICON_MARKUP
}

/** The key a category's drawn icon is found by: its admin's pick, else its
 *  kind's (pageIcon.ts), when the site's categories are at hand. */
export function useGlyphKey(categoryId: string | undefined): string | undefined {
  const categories = useCategoriesIfAny()
  return categoryId && glyphKeyById(categoryId, categories)
}

type Props = {
  /** The category (or hospitals-filter) id — CategoryConfig.id, or
   *  ResourceMapView's HOSPITALS_FILTER_ID. Undefined (a place with no
   *  resolved category yet) gets the plain default icon. */
  categoryId: string | undefined
  /** The category's `icon`: its admin's pick of the line icons (board J3),
   *  drawn ahead of anything else; an old emoji is never drawn. */
  icon?: string
  className?: string
}

/** A category's glyph — the hand-built line icon for `categoryId` when one
 *  exists, a plain four-squares icon otherwise. Stroke/fill is `currentColor`, so the
 *  caller controls color the normal CSS way (a text-* class, or an inline
 *  `color`) exactly like every other icon in components/icons.tsx. */
export function CategoryGlyph({ categoryId: id, icon, className }: Props) {
  // The page's pick, else its kind's (pageIcon.ts), so a community whose
  // shuls aren't at /synagogue still gets the shul icon.
  const byPage = useGlyphKey(id)
  const categoryId = isPageIcon(icon) ? icon : byPage
  const markup = (categoryId ? CATEGORY_ICON_MARKUP[categoryId] : undefined) ?? DEFAULT_ICON_MARKUP
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={STROKE}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  )
}

/** CategoryGlyph for a Google Maps pin, which isn't React: the line icon as
 *  an SVG image (a data URL) for PinElement's `glyphSrc`. Always white (map
 *  pins have a solid color background), and it has to color itself: an
 *  image takes no `glyphColor`. It used to be an SVG Element in PinElement's
 *  `glyph`, which Google deprecated and warned about on every map load
 *  (Nov 18, review item 47). */
export function glyphSrcFor(categoryId: string | undefined): string {
  const markup = (categoryId ? CATEGORY_ICON_MARKUP[categoryId] : undefined) ?? DEFAULT_ICON_MARKUP
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#ffffff" ' +
    `stroke-width="${STROKE}" stroke-linecap="round" stroke-linejoin="round">${markup}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
