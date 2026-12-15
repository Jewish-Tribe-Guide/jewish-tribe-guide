'use client'

// The pill-shaped search input itself — shared by HeroHeading's mobile and
// desktop hero (the only place search lives now; the standalone
// SearchSection component that used to hold a second copy on desktop has
// been removed — see HeroHeading's own doc). Pulled out rather than
// duplicated so both sizes only ever diverge in spacing, not in the input's
// actual behavior.
export default function SearchBox({
  query,
  onQueryChange,
  onSubmit,
  interactive = true,
  placeholder,
  onFocus,
  // Spacing only, not the border/background/shadow — those stay fixed so
  // every caller gets the same pill styling, but the desktop hero (Phase 3
  // of the mockup rework) wants a taller ~48px box than mobile's default,
  // and forking the whole component for that one difference would
  // duplicate everything else here.
  className = 'pl-5 pr-2 py-2',
  look = 'pill',
  label = 'Search resources',
  onPhoto = false,
  onBand = false,
  autoFocus = false,
}: {
  query: string
  onQueryChange: (query: string) => void
  /** Enter (a phone keyboard's Search key): the page reads the question. */
  onSubmit?: () => void
  /** Admin-preview only: renders the box inert (nothing to filter in a
   *  preview) instead of driving Landing's card grid. */
  interactive?: boolean
  /** settings.searchPlaceholder — admin-editable (Site tab), shared by both
   *  devices rather than split into separate mobile/desktop copies (it's
   *  describing the same search either way). */
  placeholder: string
  /** The home's boxes — reopens the results when a visitor refocuses
   *  an already-typed-into box (e.g. after "See all" dismissed it), without
   *  requiring them to edit the text first. */
  onFocus?: (box: HTMLInputElement) => void
  /** Padding only — see the prop's own doc above. */
  className?: string
  /** 'box': the category pages' search (CategoryAsk), a grey box with
   *  a grey magnifier, for the phone home (Oct 17: one search box on every
   *  phone page, not a pill here and a box there). Its own spacing:
   *  `className` doesn't apply. */
  look?: 'pill' | 'box'
  /** What a screen reader calls the box. */
  label?: string
  /** With look 'box': on a computer it sits on a page's photo, white and
   *  round, as a category page's search does (CategoryAsk's onPhoto). */
  onPhoto?: boolean
  /** With look 'box': in the phone's search screen's grey band, it stays
   *  grey while typed in, as boards S4–S7 draw it (no white, no ring). */
  onBand?: boolean
  /** Takes the focus as it appears: You's "Add to You" sheet, opened to
   *  type in (Dec 11). */
  autoFocus?: boolean
}) {
  const box = look === 'box'
  return (
    <div
      className={
        box
          ? `flex h-12 items-center gap-2 bg-slate-100 pl-3 pr-1.5 ${onBand ? 'rounded-full dark:bg-[#303030]' : 'rounded-xl focus-within:bg-white focus-within:ring-1 focus-within:ring-slate-400'} ${
              onPhoto ? 'desktop:h-[52px] desktop:rounded-full desktop:bg-white desktop:pl-[18px] desktop:pr-2 desktop:shadow-[0_6px_20px_rgba(15,23,42,0.25)] desktop:focus-within:ring-white/60' : ''
            }`
          : `flex items-center rounded-full border border-slate-200 bg-white shadow-[0_6px_20px_rgb(0,0,0,0.06)] transition-shadow focus-within:shadow-[0_6px_24px_rgb(0,0,0,0.12)] ${className}`
      }
    >
      <svg className={`h-5 w-5 shrink-0 ${box ? 'text-slate-600' : 'text-slate-400'}`} fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z" />
      </svg>
      <input
        type="text"
        value={query}
        onChange={(e) => interactive && onQueryChange(e.target.value)}
        onKeyDown={(e) => {
          // Enter is used up here: a submit that closes a sheet hands focus
          // back to the button that opened it, and the same Enter would
          // press that button and open the sheet again (You's + Add, Dec 12).
          if (e.key === 'Enter' && interactive && onSubmit) {
            e.preventDefault()
            onSubmit()
          }
        }}
        enterKeyHint="search"
        autoFocus={autoFocus}
        onFocus={onFocus && ((e) => onFocus(e.currentTarget))}
        // Also on click, not just focus: Escape can close the dropdown
        // without blurring the input (focus never actually leaves it), so a
        // plain focus listener alone never re-fires on the next click.
        onClick={onFocus && ((e) => onFocus(e.currentTarget))}
        readOnly={!interactive}
        // "Search", not "Filter": on desktop the grid isn't on screen
        // when this is empty, so there is nothing visible to be
        // filtering — typing reveals results. "Filter" describes the
        // implementation; "Search" describes what the visitor is doing.
        //
        // Admin-editable (Site tab, "Search placeholder") rather than
        // hardcoded — it used to read "rides, housing", which the guide no
        // longer offers, and fixing that meant a code change each time the
        // category list did. Whoever runs this community's admin console
        // now owns keeping the examples current.
        placeholder={placeholder}
        aria-label={label}
        className={`min-w-0 flex-1 bg-transparent text-slate-900 placeholder:text-slate-400 focus:outline-none ${box ? 'text-[0.96875rem]' : 'px-3 text-[0.9375rem]'}`}
      />
      {query && interactive && (
        <button
          onClick={() => onQueryChange('')}
          aria-label="Clear search"
          // active:bg-slate-200 — this button already had a hover fill with
          // nothing past it for an actual press; one step darker matches the
          // escalation every other state-layer button in this app uses.
          // Shared by both the mobile and desktop hero (see this file's own
          // top doc), so fixing it once covers both.
          className="shrink-0 rounded-full p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 active:bg-slate-200 cursor-pointer"
        >
          ✕
        </button>
      )}
    </div>
  )
}
