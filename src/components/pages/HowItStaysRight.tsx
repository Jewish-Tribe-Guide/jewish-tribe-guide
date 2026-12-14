'use client'

import { PAGE_BOX as BOX } from '@/lib/pageColumn'
import { EDIT_LISTING_LABEL } from '@/components/resources/editListingLabel'
import { sourcesRead, sourcesSentence, type LastChecks } from '@/lib/phoneHome'
import { useEruvStatuses } from '@/lib/useEruvStatuses'
import { useChecksRun } from '@/lib/useChecksRun'
import { useNow } from '@/lib/useNow'
import { useActiveCommunity, useCommunitySlug } from '@/lib/communityContext'
import { GlyphDot } from './PageGlyph'

export const STAYS_RIGHT_ID = 'stays-right'
export const STAYS_RIGHT_HEADING = 'How the guide stays right'

/**
 * How the guide stays right, on About (the user, Dec 12: "we want listings
 * and the about to be the trust"). It was the sheet the home's trust band
 * opened; the band went with board H2b, and its three points came here,
 * drawn as About's other points are. Built in code, not the admin's text,
 * so the first line says only what the guide really checked this week:
 * a check that's set up but hasn't run claims nothing.
 *
 * `last` comes from the server (lastChecks, read off the places); the eruv
 * statuses and the checks that ran are asked for here, and the week is
 * judged by the visitor's clock.
 */
export default function HowItStaysRight({ last }: { last: LastChecks }) {
  return (
    <section id={STAYS_RIGHT_ID} aria-labelledby={`${STAYS_RIGHT_ID}-h`} data-testid="stays-right" className={`${BOX} px-4 py-[18px] desktop:scroll-mt-24 desktop:px-9 desktop:py-[30px]`}>
      <h2 id={`${STAYS_RIGHT_ID}-h`} className="mb-4 text-[1.1875rem] font-bold text-slate-900">{STAYS_RIGHT_HEADING}</h2>
      <StaysRightPoints last={last} />
    </section>
  )
}

/** The three points, About's and the home's sheet's alike (Dec 13, board
 *  home-current-dec13), so the two never say different things. `wanted`:
 *  false holds off asking for the eruv statuses and the checks that ran
 *  (a sheet not open yet). */
export function StaysRightPoints({ last, wanted = true }: { last: LastChecks; wanted?: boolean }) {
  const communitySlug = useCommunitySlug()
  const { community } = useActiveCommunity()
  const eruv = useEruvStatuses(communitySlug, wanted)
  const ran = useChecksRun(communitySlug, wanted)
  const now = useNow()
  const sentence = !eruv || !ran || now === null ? undefined : sourcesSentence(sourcesRead(last, eruv.available ? eruv.eruvim.map((e) => e.statusCheckedAt) : [], now, ran))

  return (
      <ul className="flex flex-col gap-3.5 text-[0.96875rem] leading-[1.5] text-slate-700 desktop:gap-4 desktop:text-[1rem]">
        {sentence === undefined ? (
          <li aria-hidden="true" data-testid="stays-right-loading" className="h-12 animate-pulse rounded-xl bg-slate-100" />
        ) : (
          sentence && (
            <Point icon="check" title="The site checks it every day">
              {/* "The site", not "we": "we" read as the two of us checking by hand (the user, Dec 14). */}
              {sentence}
            </Point>
          )
        )}
        {/* Before "People fill in the rest" (the user, Dec 14). */}
        {/* Each listing dates what was checked, box by box (boxDates.ts);
            one nobody has checked yet says so, which is its "when". */}
        <Point icon="clock" title="Every listing says when it was last checked">
          Something wrong? Open the place and tap <strong className="font-bold text-ink">{EDIT_LISTING_LABEL}</strong>.
        </Point>
        <Point icon="people" title={sentence ? 'People fill in the rest' : `People in ${community.region} keep it up`}>
          {sentence ? 'New places, kosher items at grocery stores, and Shabbos-friendly hotels.' : 'Everything here is added and fixed by people in the community.'} A person reviews every change before it shows.
        </Point>
      </ul>
  )
}

function Point({ icon, title, children }: { icon: 'check' | 'people' | 'clock'; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3.5">
      <GlyphDot name={icon} />
      <div className="min-w-0">
        <strong className="block text-slate-900">{title}</strong>
        <span>{children}</span>
      </div>
    </li>
  )
}
