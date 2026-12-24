'use client'

import Link from 'next/link'
import { useCategories } from '@/lib/useCategories'
import { useOptionalCommunitySlug } from '@/lib/communityContext'
import { routes } from '@/lib/routes'
import AskTheGroup from '@/components/home/AskTheGroup'
import { categoryQuestion } from '@/lib/shareAnswer'
import type { CategoryConfig } from '@/lib/categories'

// ── A category page's search: asking comes first ─────────────────────────────
// The one search box on the page, limited to this category and saying so
// ("in Food ×"). No heading and no example searches: the magnifier, "in
// Food" and the placeholder already say what it is, and the page reads
// cleaner without them (the user, Oct 10).
//
// Not on a phone (the user, Oct 16): "in Synagogues ×" took about half the
// box, cutting off the placeholder and leaving room for a few letters once
// the save and clear buttons joined it. The page's title right above says
// which category it is, and the placeholder mostly does too. Its ✕, the
// way to the whole guide's search, is the only one since Nov 27 (board R2
// took AskTheGroup's "Search the whole guide" out, for Add).
//
// Nothing answers under it any more (Oct 13, "search takes you to the
// page"): the list is the answer, and what the words meant is ticked in the
// list's own Filters, with the count on its button. The sentence that used
// to sit here, its "Share this answer" and the reader's "Read as" chips
// went; the address carries the search, so the browser's own share sends
// the page as it is. Only when nothing at all is found does it say so,
// with where to ask (AskTheGroup).
//
// Arranging the list (Filters, Sort) lives in the list's own heading, not
// here: above the list is for asking.

type Props = {
  category: CategoryConfig
  search: string
  onSearch: (text: string) => void
  /** "minyanim" on the Synagogues page's Minyanim tab (the user's notes 4
   *  and 6, agreed Oct 2): the box says "in Minyanim". What's typed narrows
   *  the minyanim below (MinyanimView). */
  scope?: 'minyanim'
  /** Enter. */
  onSubmit?: () => void
  /** The search found nothing here: where to ask instead. */
  foundNothing?: boolean
  /** The box's words, in place of askPlaceholder's: a computer's category
   *  page says "Search Food", as Slack says "Search #channel" (board P5).
   *  Not in Minyanim, which keeps its example. */
  placeholder?: string
  /** Add what was searched for, when nothing here matched (board R2). */
  onAdd?: (query: string) => void
}

/** The search box's words on a category page (also How it looks' phone,
 *  FieldLooks.tsx). */
export function askPlaceholder(category: CategoryConfig): string {
  const plural = category.pluralLabel.toLowerCase()
  return category.detailFields.some((f) => f.type === 'minyanim')
    ? `Ask about ${plural} or minyanim`
    : category.detailFields.some((f) => f.type === 'tags')
      ? 'Ask for any item or store'
      : `Ask anything about ${plural}`
}

export default function CategoryAsk({ category, search, onSearch, scope, onSubmit, foundNothing = false, placeholder: wording, onAdd }: Props) {
  const communitySlug = useOptionalCommunitySlug()
  const q = search.trim()
  const onMinyanim = scope === 'minyanim'
  const scopeLabel = onMinyanim ? 'Minyanim' : category.pluralLabel
  const placeholder = onMinyanim ? 'Ask: mincha tonight' : (wording ?? askPlaceholder(category))

  return (
    <div className="space-y-3">
      <label
        data-testid="category-ask-box"
        className="flex h-12 items-center gap-2 rounded-xl bg-slate-100 pl-3 pr-1.5"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="h-5 w-5 shrink-0 text-slate-600">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        {/* The search is this category's, and says so where there's
            room. Its ✕ asks the whole guide instead, with whatever has
            been typed. */}
        {/* White with a grey edge and dark words (board P5), so it reads
            as a chip set in the grey box, as Gmail's "in:inbox" does. */}
        <span className="hidden h-7 shrink-0 items-center gap-1 rounded-full bg-white pl-2.5 pr-1 text-[0.8125rem] font-semibold text-ink ring-1 ring-slate-300 sm:flex">
          in {scopeLabel}
          <Link
            href={q && communitySlug ? routes.ask(communitySlug, q) : routes.home(communitySlug ?? '')}
            aria-label={`Search everything, not just ${category.pluralLabel}`}
            className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-slate-100"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" className="h-3.5 w-3.5">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </Link>
        </span>
        <input
          type="search"
          aria-label={`Search ${scopeLabel}`}
          placeholder={placeholder}
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onSubmit?.()
          }}
          enterKeyHint="search"
          className="min-w-0 flex-1 bg-transparent text-[0.96875rem] text-ink placeholder:text-slate-400 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {search && (
          <button
            type="button"
            onClick={() => onSearch('')}
            aria-label="Clear search"
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:text-slate-600 active:text-slate-800"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="h-4 w-4">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        )}
      </label>

      {/* On a phone, in the middle of what's left above the keyboard, as
          the home's search screen (SearchNothing) and WhatsApp put it
          (Dec 15). It sat straight under the box. */}
      {foundNothing && <CategoryFoundNothing category={category} search={search} onAdd={onAdd} />}
    </div>
  )
}

/** A category's search found nothing: it says so, with where to ask
 *  (AskTheGroup). Under the search box; or, where the map sits beside the
 *  list on a computer, in the list's own column, drawn by the page: under
 *  the box it stretched the bar above both columns and pushed the map
 *  down the page (the user, Dec 24: "the message pushed the whole map
 *  down"). */
export function CategoryFoundNothing({ category, search, onAdd }: Pick<Props, 'category' | 'search' | 'onAdd'>) {
  const communitySlug = useOptionalCommunitySlug()
  const categories = useCategories() ?? [category]
  const q = search.trim()
  if (!q || !communitySlug) return null
  // Shared, the link's question names this category when it doesn't
  // already, so it opens answering the same thing (agreed Oct 1).
  const sharedQ = categoryQuestion(q, category, categories)
  return (
    <div className="flex min-h-[40dvh] flex-col justify-center desktop:block desktop:min-h-0">
      <AskTheGroup query={q} sharePath={routes.ask(communitySlug, sharedQ)} scope={{ label: category.pluralLabel }} onAdd={onAdd ? () => onAdd(q) : undefined} />
    </div>
  )
}
