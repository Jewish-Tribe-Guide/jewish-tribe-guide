'use client'

import Link from 'next/link'
import { useCommunitySlug } from '@/lib/communityContext'
import { routes } from '@/lib/routes'

/** The one-line "here's what happens to what you just typed" note, shown by
 *  every form that collects a name, phone, or email — the intake wizard, the
 *  feedback form, and the add/edit listing form. `short` is Feedback's
 *  one-liner.
 *
 *  This is where the privacy policy belongs, and for a while it was the one
 *  place it wasn't: the only links to /privacy in the whole app lived in the
 *  footer, which is desktop-only, so a phone visitor typing their number into
 *  a support request had no route to it at all. Even on desktop, a policy
 *  reachable only by scrolling to the bottom of a different page is not
 *  reachable at the moment it's relevant.
 *
 *  Deliberately not a consent checkbox. Nothing here is opt-in processing —
 *  the forms exist so a volunteer can reply to the person who filled one in,
 *  which is exactly what the policy says — and a checkbox would imply a
 *  choice that isn't being offered while adding a step to the one flow we
 *  most want completed.
 */
export default function PrivacyNote({ className = '', short = false }: { className?: string; short?: boolean }) {
  const communitySlug = useCommunitySlug()
  // Feedback asks for an optional email and nothing else, so the full
  // sentence was longer than the form it sat under. The forms that take a
  // name or a phone number keep it. Its words are the Feedback board's
  // (Nov 15): who reads a note matters more there than what the email is for.
  if (short) {
    return (
      <p className={`text-center text-sm leading-relaxed text-slate-500 ${className}`}>
        Read by the people who run the guide.{' '}
        {/* New tab for the same reason as the link below. */}
        <Link
          href={routes.privacy(communitySlug)}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-slate-600 underline underline-offset-2"
        >
          Privacy
        </Link>
      </p>
    )
  }
  return (
    <p className={`text-xs leading-relaxed text-muted ${className}`}>
      We use what you send only to respond to it — never for marketing, and never sold. See our{' '}
      {/* Opens in a new tab, unlike most internal links: this sits inside a
          part-filled form, and navigating away in place would throw the
          answers away. */}
      <Link
        href={routes.privacy(communitySlug)}
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-2 hover:text-slate-600"
      >
        privacy policy
      </Link>
      .
    </p>
  )
}
