import Link from 'next/link'
import type { ReactNode } from 'react'

/** One row of Activity, as WhatsApp's chat list (board whatsapp-plain, 5;
 *  the user, Dec 12: "definitely good"): a round picture, the name in bold
 *  with when at the right, and what happened in grey under it. The whole
 *  row opens `href`; none for a place taken out of the guide. */
export default function ChatRow({ testId, picture, name, when, line, href }: { testId: string; picture: ReactNode; name: ReactNode; when: string; line: ReactNode; href: string | null }) {
  return (
    <li data-testid={testId} className="group">
      <div className={`relative flex items-center gap-3 ${href ? 'hover:bg-slate-50' : ''}`}>
        <span className="shrink-0 py-2">{picture}</span>
        {/* break-words: a join link or a long minyan line has nowhere to
            wrap, and pushed the page wider than a phone (the user, Nov 16).
            The line between rows starts at the text, as WhatsApp's does. */}
        <span className="min-w-0 flex-1 break-words border-t border-slate-100 py-2.5 pr-4 group-first:border-t-0 sm:pr-6 desktop:pr-4">
          <span className="flex items-baseline gap-2">
            {href ? (
              // The whole row is the link (its ::after covers it), so "and 2
              // more" can be a button of its own above it.
              <Link data-testid="change-name" href={href} prefetch={false} className="min-w-0 flex-1 truncate text-[1.0625rem] font-semibold text-ink after:absolute after:inset-0 after:content-['']">
                {name}
              </Link>
            ) : (
              <span data-testid="change-name" className="min-w-0 flex-1 truncate text-[1.0625rem] font-semibold text-ink">
                {name}
              </span>
            )}
            <span data-testid="change-when" className="shrink-0 text-[0.8125rem] text-slate-500">
              {when}
            </span>
          </span>
          <span data-testid="change-line" className="mt-0.5 block text-[0.9375rem] leading-snug text-slate-500">
            {line}
          </span>
        </span>
      </div>
    </li>
  )
}
