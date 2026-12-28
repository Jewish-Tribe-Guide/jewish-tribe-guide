'use client'

import type { ReactNode } from 'react'
import { CategoryBandFrame, HeroTitle } from '@/components/resources/CategoryBandFrame'
import { useSiteSettings } from '@/lib/contentContext'

/** Slate under the photo while it loads, and the whole band when the admin
 *  has set no home photo. */
const PHOTO_HEADER_COLOR = '#334155'

/** The heading of a page that isn't a category, on a computer: What
 *  changed, You, About, Privacy and Feedback. A small count and the page's
 *  title, and no picture since Dec 24 (it was the community's home photo,
 *  board W11, Nov 15; the category pages had dropped theirs on Dec 16 and
 *  the user found these "still have old header picture thing"). The name
 *  is from then. On a phone this renders `children` alone, and the page
 *  keeps its own title. `searchOnPhoto` is kept for its callers and no
 *  longer moves anything. */
export default function PhotoHeader({ eyebrow, title, rail, children }: { eyebrow?: ReactNode; title: string; searchOnPhoto?: boolean; /** The page's own menu, for the rail on a computer. */ rail?: ReactNode; children: ReactNode }) {
  const settings = useSiteSettings()
  return (
    <CategoryBandFrame color={PHOTO_HEADER_COLOR} imageUrl={settings.desktopHeroImage?.url ?? null} hero={<HeroTitle eyebrow={eyebrow} title={title} />} rail={rail}>
      <div aria-hidden="true" className="hidden h-4 desktop:block" />
      {children}
    </CategoryBandFrame>
  )
}
