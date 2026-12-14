'use client'

import { track } from '@vercel/analytics'
import { useShareLink } from '@/lib/useShareLink'
import { askMessage } from '@/lib/shareAnswer'
import { PlusIcon } from '@/components/icons'

/** Nothing found (board S5): no card. The guide says so in the middle of
 *  the screen, and under it the way to ask and the way to add. */
export default function SearchNothing({ query, sharePath, onAdd }: { query: string; sharePath: string; onAdd?: () => void }) {
  const { share, copied } = useShareLink(sharePath, query, () => askMessage(query))
  return (
    <div data-testid="search-nothing" className="flex min-h-[60%] flex-col items-center justify-center px-4 pt-16 text-center">
      <p className="text-[0.9375rem] leading-snug text-muted">Nothing in the guide for “{query}”.</p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => {
            track('asked_group')
            void share()
          }}
          className="flex h-10 cursor-pointer items-center gap-2 rounded-full bg-ink px-4 text-[0.875rem] font-semibold text-surface"
        >
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
            <path d="M10 3v10M6 7l4-4 4 4M4 12v3a2 2 0 002 2h8a2 2 0 002-2v-3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {copied ? 'Question copied' : 'Ask in a WhatsApp group'}
        </button>
        {onAdd && (
          <button type="button" onClick={onAdd} className="flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-slate-300 px-4 text-[0.875rem] font-semibold text-ink">
            <PlusIcon className="h-4 w-4" />
            Add {query}
          </button>
        )}
      </div>
    </div>
  )
}
