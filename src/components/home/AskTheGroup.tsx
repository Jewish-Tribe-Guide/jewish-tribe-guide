'use client'

import { track } from '@vercel/analytics'
import { askMessage } from '@/lib/shareAnswer'
import type { ReactNode } from 'react'
import { useShareLink } from '@/lib/useShareLink'
import { PlusIcon } from '@/components/icons'

// The last thing a search that found nothing shows: that the guide doesn't
// have it, and one way to ask the people who might. After whatever is close
// (see nearMiss), never instead of it.
//
// "Ask in a WhatsApp group" opens the phone's share menu with the question
// written (WhatsApp has no link that types into a group), ending with the
// question's own link, which answers it once someone adds the answer. On a
// computer it copies the question.
//
// Nothing else (the user, Oct 10): the line explaining the share menu, "Know
// where to find it? Add it to the guide" and "See the community's groups"
// were distracting and little used.
//
// On a category page only that category was searched, so it says so
// ("Nothing in Food for …"). Its "Search the whole guide" went Nov 27
// (board R2): they can go back and search. In its place, under the ask,
// Add what was searched for, opening Find the place already searching.
//
// One look on every search (the user, Dec 15): board S5's, no card, the
// line in grey and the two buttons under it. Always stacked, the same
// width, Ask on top: side by side they fitted a short search and not a
// long one, so the layout changed with what was typed. Ask stays blue
// (Dec 12, and Dec 15: "I think blue is better" than S5's ink).
//
// Search's minyanim once today's are over use it too (board T4, Dec 15):
// their own sentence ("No more Mincha today."), the ask worded for tonight,
// and a search for tomorrow's where Add usually sits.

export type AskGroupProps = {
  /** The question's own page (routes.ask), sent with the question. */
  sharePath: string
  /** A category page's search: what was searched. */
  scope?: { label: string }
  /** Add what was searched for (board R2). */
  onAdd?: () => void
}

/** Another sentence, ask and second button, for a screen with something
 *  of its own to say (board T4). The second button takes Add's place. */
export type AskTheGroupWords = {
  said?: string
  askText?: string
  second?: { label: string; icon: ReactNode; onClick: () => void }
}

export default function AskTheGroup({ query, sharePath, scope, onAdd, said, askText, second, className = '' }: AskGroupProps & AskTheGroupWords & { query: string; className?: string }) {
  const { share, copied } = useShareLink(sharePath, query, () => askText ?? askMessage(query))
  return (
    <div className={`flex flex-col items-center px-4 py-5 text-center ${className}`} data-testid="ask-the-group">
      <p className="text-[0.9375rem] leading-snug text-muted">{said ?? `Nothing in ${scope ? scope.label : 'the guide'} for “${query}”.`}</p>
      <div data-testid="ask-the-group-buttons" className="mt-4 flex w-full max-w-[18rem] flex-col gap-2">
        <button
          type="button"
          onClick={() => {
            track('asked_group')
            void share()
          }}
          className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-primary px-4 text-[0.875rem] font-semibold text-white transition-colors hover:bg-primary-dark"
        >
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4 shrink-0">
            <path d="M10 3v10M6 7l4-4 4 4M4 12v3a2 2 0 002 2h8a2 2 0 002-2v-3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {copied ? 'Question copied' : 'Ask in a WhatsApp group'}
        </button>
        {second ? (
          <button
            type="button"
            onClick={second.onClick}
            data-testid="ask-the-group-second"
            className="flex h-11 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-slate-300 px-4 text-[0.875rem] font-semibold text-ink"
          >
            {second.icon}
            <span className="truncate">{second.label}</span>
          </button>
        ) : onAdd && (
          <button
            type="button"
            onClick={onAdd}
            className="flex h-11 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-slate-300 px-4 text-[0.875rem] font-semibold text-ink"
          >
            <PlusIcon className="h-4 w-4 shrink-0" />
            <span className="truncate">Add {query}</span>
          </button>
        )}
      </div>
    </div>
  )
}
