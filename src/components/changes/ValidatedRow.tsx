'use client'

import { StarOfDavid } from '@/components/icons'
import { useSiteSettings } from '@/lib/useSiteSettings'
import { routes } from '@/lib/routes'
import { nightLine, type NightRow } from '@/lib/validatedNights'
import ChatRow from './ChatRow'

/** A night's row in Activity (board W1): the site's logo in the circle,
 *  "Validated", and "132 against Google · 119 against their own websites"
 *  under it, opening what it validated. */
export default function ValidatedRow({ night, communitySlug, when }: { night: NightRow; communitySlug: string; when: string }) {
  const logo = useSiteSettings().logoUrl?.trim()
  return (
    <ChatRow
      testId="validated-night"
      picture={
        <span aria-hidden="true" className="grid h-[52px] w-[52px] place-items-center overflow-hidden rounded-full border border-slate-200 bg-white">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element -- the header's own logo, unoptimized as there (SiteHeader)
            <img src={logo} alt="" className="h-8 w-8 object-contain" />
          ) : (
            <StarOfDavid className="h-6 w-6 text-primary" />
          )}
        </span>
      }
      name="Validated"
      when={when}
      line={nightLine(night).join(' · ')}
      href={routes.validatedNight(communitySlug, night.key)}
    />
  )
}
