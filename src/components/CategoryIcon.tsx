'use client'

import { useState, type ReactNode } from 'react'
import Image from 'next/image'
import { isOptimizableImage, photoProps, storageThumbnailUrl } from '@/lib/imageHosts'
import { CategoryGlyph } from '@/lib/categoryIcons'
import { categoryTint, categoryRing } from '@/lib/categoryColor'
import { categoryCircleStyle } from '@/lib/categoryCircle'
import { usePictureFit } from '@/lib/pictureEdge'

type Props = {
  icon: string
  /** CategoryConfig.id (or the map's synthetic hospitals filter id) — which
   *  hand-built line icon (see lib/categoryIcons.tsx) to draw instead of
   *  `icon`'s plain emoji, when one exists. Omit for a caller with no
   *  category id handy (e.g. a raw emoji with nothing behind it); `icon`
   *  itself still renders in that case. */
  categoryId?: string
  /** An admin-uploaded picture, shown instead of `icon`/the line icon when
   *  present — see CategoryConfig.iconImageUrl. */
  iconImageUrl?: string | null
  color: string
  /** Tailwind size + font-size classes for the circle, e.g. "h-10 w-10
   *  text-xl" — the font-size only matters for the emoji fallback (a line
   *  icon sizes itself off the circle instead — see glyphClassName below),
   *  but is kept in one string since every call site sets both together. */
  className?: string
  /** Pixel size passed to next/image's `sizes` — should match the box size
   *  implied by `className`. */
  sizePx?: number
  /** Draws a hairline ring in the category's own colour around the circle.
   *
   *  The tint fill alone disappears against white once the circle is small
   *  and the thing inside it is a photo: an uploaded logo is mostly white
   *  itself, so it covers the tint entirely and the avatar loses every trace
   *  of the colour that ties it to its map pin. The ring survives that,
   *  because it sits on the edge where the image can't reach.
   *
   *  On by default so the colour is a property of the avatar rather than
   *  something each of fifteen call sites has to remember; a caller drawing
   *  these at chip size, where a second edge next to the chip's own border
   *  is noise rather than information, passes false. */
  ring?: boolean
  /** 'square' for a place in a directory row (rounded corners, as in the
   *  redesign's mockups); 'circle', the default, everywhere else. */
  /** 'square' is a row's rounded square; 'big-square' the same shape at a
   *  listing's 112px, its corners scaled with it (board
   *  listing-pictures-dec13; the user, Dec 13). */
  shape?: 'circle' | 'square' | 'big-square'
  /** Shown instead of the category's icon when there's no picture: a
   *  listing's initials, so a row of one category's places isn't the same
   *  icon repeated down the page. */
  initials?: string
  /** In place of the initials: a line glyph that says what the place is,
   *  where that's what tells it apart (a minyan that isn't a shul: a
   *  clock). Drawn in the same darker shade the initials are. */
  glyph?: ReactNode
  /** The picture whole on a small white tile, not filling the shape: most
   *  places' pictures are logos, and filling a square cuts a wide one at
   *  both ends (What changed, board W9 C, Nov 15). */
  wholePicture?: boolean
}

/** The circular category avatar — a category's line icon (or, lacking one,
 *  its plain emoji) in a tinted circle, or an uploaded picture in its place.
 *  One component so every render site (listing rows, the map's nearby
 *  list/place detail, category chips) shows a place the same way regardless
 *  of which it's using, and so the image-vs-icon-vs-emoji fallback logic
 *  exists exactly once. */
export default function CategoryIcon({ icon, categoryId, iconImageUrl, color, className = 'h-10 w-10 text-xl', sizePx = 40, ring = true, shape = 'circle', initials, glyph, wholePicture = false }: Props) {
  const hasImage = !!iconImageUrl?.trim()
  // A small copy made by Supabase Storage, for an uploaded photo — see
  // storageThumbnailUrl. Falls back to the original if that request fails
  // (transformations are a plan feature, so a project without them 400s).
  // Keyed by the URL so a different picture gets its own second chance.
  const thumb = hasImage ? storageThumbnailUrl(iconImageUrl!, sizePx) : null
  const [failedThumb, setFailedThumb] = useState<string | null>(null)
  const useThumb = thumb !== null && failedThumb !== thumb
  // A picture shown whole has its own plain margin trimmed, and its tile
  // filled with the colour of the trimmed picture's edges (pictureEdge.ts):
  // Charlie's black strip on black, not on its built-in white (Dec 12).
  const fit = usePictureFit(hasImage && wholePicture ? (useThumb ? thumb : iconImageUrl!) : null)
  const box = fit?.box ?? null
  return (
    <span
      className={`relative flex shrink-0 items-center justify-center overflow-hidden ${shape === 'square' ? 'rounded-xl' : shape === 'big-square' ? 'rounded-[26px]' : 'rounded-full'} ${hasImage ? '' : 'category-circle '}${className}`}
      data-whole-picture={hasImage && wholePicture ? '' : undefined}
      style={
        hasImage && wholePicture
          ? { backgroundColor: fit?.fill ?? '#fff', boxShadow: 'inset 0 0 0 1px var(--color-slate-200, #e2e8f0)' }
          : hasImage
            ? { backgroundColor: categoryTint(color), color, ...(ring ? { boxShadow: categoryRing(color) } : {}) }
            : // No picture: the home's circle, pale with a deep icon (dark
              // mode swaps them), and no ring (board category-colour-dec13,
              // 2; the user, Dec 13).
              categoryCircleStyle(color)
      }
      aria-hidden="true"
    >
      {hasImage ? (
        // unoptimized for anything outside our own storage/Unsplash — an
        // admin-pasted URL from an unlisted host throws in next/image
        // otherwise (see isOptimizableImage's own note), and that's a
        // thrown error, not a broken image icon.
        box ? (
          // The trimmed region, contained in the tile: a box of its shape,
          // with the whole picture inside it shifted so only the region shows.
          <span className="absolute inset-1 flex items-center justify-center" data-trimmed-picture="">
            <span
              className="relative max-h-full max-w-full overflow-hidden"
              style={{ aspectRatio: box.ratio, ...(box.ratio >= 1 ? { width: '100%' } : { height: '100%' }) }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- next/image's fill refuses a size of its own; this is the file already read for its margin */}
              <img
                src={useThumb ? thumb! : iconImageUrl!}
                alt=""
                className="absolute max-w-none"
                style={{ width: `${100 / box.w}%`, height: `${100 / box.h}%`, left: `${(-box.x / box.w) * 100}%`, top: `${(-box.y / box.h) * 100}%` }}
                onError={useThumb ? () => setFailedThumb(thumb) : undefined}
              />
            </span>
          </span>
        ) : (
          <Image
            src={useThumb ? thumb : iconImageUrl!}
            alt=""
            fill
            sizes={`${sizePx}px`}
            className={wholePicture ? 'object-contain p-1' : 'object-cover'}
            // The thumbnail is already the right size, so it never goes through
            // Vercel's optimizer (which is the whole point).
            {...(useThumb ? { unoptimized: true } : thumb ? { unoptimized: !isOptimizableImage(iconImageUrl!) } : photoProps(iconImageUrl!))}
            onError={useThumb ? () => setFailedThumb(thumb) : undefined}
          />
        )
      ) : glyph ? (
        <span className="flex h-[55%] w-[55%] items-center justify-center" data-testid="icon-glyph">
          {glyph}
        </span>
      ) : initials ? (
        // In the circle's deep shade, as its icon would be. A listing's own
        // big circle (Dec 12) has them in proportion.
        <span className="text-[0.8125rem] font-extrabold tracking-tight" style={{ fontSize: sizePx >= 80 ? Math.round(sizePx * 0.32) : undefined }}>
          {initials}
        </span>
      ) : (
        // w-[55%]/h-[55%]: a line icon reads as too small relative to its
        // tinted circle at the emoji's own natural size, and too large at
        // the circle's full size (crowds the tint ring) — 55% of the
        // circle's own box, not a fixed px size, is what keeps it
        // proportional across every className this component gets called
        // with (h-6 chips through h-14 place-detail avatars alike).
        <CategoryGlyph categoryId={categoryId} icon={icon} className="w-[55%] h-[55%]" />
      )}
    </span>
  )
}
