'use client'

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { swallowClickAfterPress } from '@/lib/swallowClick'
import { headingButton } from '@/components/resources/SortMenu'

// The console's one look for boxes, rows and empty screens (the admin
// redesign's step 1): white boxes with a quiet border, one row style with a
// name, one line under it and a chevron, and empty screens that say so in a
// box of the same shape.

/** A box's look: the listing's cards (LISTING_GROUP_CLASS), a soft shadow
 *  on a phone's white page and none on a computer's grey (Dec 11). */
export const ADMIN_CARD = 'rounded-2xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06)] desktop:shadow-none'

export function AdminBox({
  title,
  count,
  action,
  foldOnPhone = false,
  summary,
  defaultOpen = false,
  children,
}: {
  title?: string
  count?: number
  /** Something short on the right of the title, such as "+ Add a field". */
  action?: React.ReactNode
  /** On a phone the box is one row, its title and count, and opens in
   *  place (board 2); on a computer it's always open. */
  foldOnPhone?: boolean
  /** Under the folded row's title, what's inside (board 6b). */
  summary?: string
  /** Starts open on a phone: back from a screen it led to. */
  defaultOpen?: boolean
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  const heading = (
    <>
      <h2 className="flex-1 m-0 text-base font-bold text-slate-900">{title}</h2>
      {count !== undefined && <AdminCount n={count} />}
      {action}
    </>
  )
  return (
    <section aria-label={title} className={ADMIN_CARD}>
      {title && foldOnPhone && (
        <div className={`sm:hidden flex items-center gap-2.5 pr-4 ${open ? 'border-b border-slate-100' : ''}`}>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
            className="flex-1 min-w-0 flex items-center gap-2.5 pl-4 py-2.5 min-h-[56px] text-left cursor-pointer"
          >
            <span className="flex-1 min-w-0 flex flex-col">
              <span className="text-base font-bold text-slate-900">{title}</span>
              {summary && !open && <span className="text-[0.8125rem] text-slate-500 truncate">{summary}</span>}
            </span>
            {count !== undefined && <AdminCount n={count} />}
            <span className={open ? 'rotate-90' : ''}>
              <Chevron />
            </span>
          </button>
          {open && action}
        </div>
      )}
      {title && <div className={`${foldOnPhone ? 'hidden sm:flex' : 'flex'} items-center gap-2.5 px-4 py-3.5 border-b border-slate-100`}>{heading}</div>}
      {foldOnPhone ? <div className={open ? '' : 'hidden sm:block'}>{children}</div> : children}
    </section>
  )
}

/** A box with its heading above it, small and in capitals ("FROM", "SHULS"),
 *  as Watches' boards draw it (L1, L2b, Nov 28). */
export function AdminGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-1.5">
      <h2 className="m-0 mx-1 mt-1 text-[0.8125rem] font-bold uppercase tracking-[0.04em] text-slate-600">{title}</h2>
      <div className={`overflow-hidden ${ADMIN_CARD} [&>*+*]:border-t [&>*+*]:border-slate-100`}>{children}</div>
    </section>
  )
}

export function AdminCount({ n }: { n: number }) {
  return (
    <span className="text-xs font-semibold text-slate-600 bg-slate-100 border border-slate-200 rounded-full px-2 py-px">
      {n}
    </span>
  )
}

/** Tells the frame a screen brings its own heading and way back, so the
 *  frame's own heading steps aside (AdminFrame). */
export const AdminOwnHead = createContext<((by: number) => void) | null>(null)

/** Tells the frame a screen takes the whole pane on a computer, edge to
 *  edge and the window's height (To do with a place open, board N6Desk). */
export const AdminFullPane = createContext<((by: number) => void) | null>(null)

/** While mounted, the frame's heading steps aside for the screen's own. */
export function useOwnHead() {
  const own = useContext(AdminOwnHead)
  useLayoutEffect(() => {
    if (!own) return
    own(1)
    return () => own(-1)
  }, [own])
}

/** While `on`, the screen has the whole pane on a computer. */
export function useFullPane(on: boolean) {
  const full = useContext(AdminFullPane)
  useLayoutEffect(() => {
    if (!full || !on) return
    full(1)
    return () => full(-1)
  }, [full, on])
}

const BACK_CHEVRON = (
  <svg width="22" height="22" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="md:hidden">
    <path d="M10 3L5 8l5 5" />
  </svg>
)

/** A screen with a way back (boards 19b and 19c, Oct 29): on a phone the
 *  chevron in a bar across the top, then the title; on a computer "‹ Name"
 *  over the title. The way back goes one step up, to `back`. `phoneOnly`:
 *  the way back is the phone's alone, where the computer's sidebar or tabs
 *  already show it. */
export function AdminHead({
  back,
  title,
  right,
  titleAside,
  phoneOnly = false,
  wrapTitle = false,
}: {
  back: { label: string; href?: string; onClick?: () => void }
  title: React.ReactNode
  right?: React.ReactNode
  /** On the title's own line, at its right: a row's sticker on the row's
   *  own screen (the user, Nov 26), level with the title, not with Back. */
  titleAside?: React.ReactNode
  phoneOnly?: boolean
  /** A long title wraps rather than cutting off (a place's name beside its
   *  On the site switch, board S1: "long names can wrap if they need"). */
  wrapTitle?: boolean
}) {
  // On a phone the site's own round back button (page E, Jan 2).
  const linkClass = `inline-flex items-center justify-center w-11 h-11 shrink-0 rounded-full bg-white text-slate-900 shadow-[0_1px_4px_rgba(15,23,42,0.14),0_0_0_1px_rgba(15,23,42,0.05)] cursor-pointer md:mr-auto md:justify-start md:w-auto md:h-auto md:min-h-11 md:-mt-3 md:rounded-none md:bg-transparent md:text-sm md:font-semibold md:text-primary md:shadow-none ${
    phoneOnly ? 'md:hidden' : ''
  }`
  const inner = (
    <>
      {BACK_CHEVRON}
      <span className="sr-only md:not-sr-only">‹ {back.label}</span>
    </>
  )
  // Holds at the top of a phone as the site's header does (the user,
  // Dec 11), the page's white with no line.
  return (
    <header className="sticky top-0 z-20 pt-[env(safe-area-inset-top)] md:static md:pt-0 -mx-4 flex items-center gap-3 min-h-[70px] bg-surface px-4 md:mx-0 md:flex-wrap md:gap-x-3 md:gap-y-0 md:min-h-0 md:bg-transparent md:border-0 md:p-0">
      {back.href ? (
        <Link href={back.href} className={linkClass}>
          {inner}
        </Link>
      ) : (
        <button type="button" onClick={back.onClick} className={linkClass}>
          {inner}
        </button>
      )}
      {/* Under the way back on a computer, or beside what's `right` of it
          when the way back is the phone's alone (board 1). */}
      <div className={`flex flex-1 min-w-0 items-center gap-3 ${phoneOnly ? '' : 'md:order-last md:basis-full'}`}>
        <h1 className={`flex-1 min-w-0 m-0 ${wrapTitle ? '[overflow-wrap:anywhere] py-2 md:py-0' : 'truncate'} text-[1.3125rem] font-bold text-slate-900 md:whitespace-normal md:text-[1.625rem]`}>{title}</h1>
        {titleAside}
      </div>
      {right}
    </header>
  )
}

/** AdminHead, for a screen inside an area: the frame's own heading steps
 *  aside while it shows. */
export function AdminBack(props: React.ComponentProps<typeof AdminHead>) {
  useOwnHead()
  return <AdminHead {...props} />
}

/** Where there's no room for the page beside (a phone, a narrow window):
 *  the page full size (boards 21b and 21c). */
export function AdminPreviewButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-full border border-slate-300 bg-white text-[0.9375rem] font-bold text-primary cursor-pointer"
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" />
        <circle cx="8" cy="8" r="2" />
      </svg>
      Preview
    </button>
  )
}

export function Chevron() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="#94a3b8" strokeWidth="1.8" aria-hidden="true" className="shrink-0">
      <path d="M6 4l4 4-4 4" />
    </svg>
  )
}

/** The chevron of a row that opens a screen of its own. Only where there's
 *  no hover to show it (a phone); with a mouse, the row's shading under the
 *  pointer says it opens (the user, Nov 10: "hover for no phones and then
 *  chevron for phones", admin-wide). A chevron that folds something open
 *  in place stays everywhere: it turns to say whether it's open. */
export function GoChevron() {
  return (
    <span data-go-chevron className="flex shrink-0 pointer-fine:hidden">
      <Chevron />
    </span>
  )
}

const rowClass =
  'w-full flex items-center gap-3 px-4 py-2.5 min-h-[52px] border-b border-slate-100 last:border-b-0 text-left text-slate-900 hover:bg-slate-100 cursor-pointer'

/** One row: a name, at most one line under it, something short on the
 *  right, and a chevron. The whole row is the link, or a button with
 *  `onClick`. */
export function AdminRow({
  href,
  onClick,
  label,
  name,
  line,
  aside,
  icon,
}: {
  href?: string
  onClick?: () => void
  /** The row's accessible name, when its text alone isn't one. */
  label?: string
  name: React.ReactNode
  line?: React.ReactNode
  aside?: React.ReactNode
  /** A glyph in a grey square before the name (Category pages' rows). */
  icon?: React.ReactNode
}) {
  const inside = (
    <>
      {icon && <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[9px] bg-slate-100 text-slate-700">{icon}</span>}
      <span className="flex-1 min-w-0 flex flex-col gap-0.5">
        <span className="text-[0.9375rem] font-semibold">{name}</span>
        {line && <span className="text-[0.8125rem] text-slate-600">{line}</span>}
      </span>
      {aside && <span className="text-[0.8125rem] text-slate-600">{aside}</span>}
      <GoChevron />
    </>
  )
  if (onClick || !href) {
    return (
      <button type="button" onClick={onClick} aria-label={label} className={rowClass}>
        {inside}
      </button>
    )
  }
  return (
    <Link href={href} aria-label={label} className={rowClass}>
      {inside}
    </Link>
  )
}

/** Under a list cut short: "N more" opens the rest, and "Show fewer"
 *  folds it back. */
export function MoreToggle({ open, more, onToggle }: { open: boolean; more: number; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className="w-full flex items-center gap-1.5 px-4 py-3 min-h-11 text-left text-sm text-slate-600 hover:bg-slate-50 cursor-pointer"
    >
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d={open ? 'M4 10l4-4 4 4' : 'M4 6l4 4 4-4'} />
      </svg>
      {open ? 'Show fewer' : `${more} more`}
    </button>
  )
}

/** The rows of a box, the first few shown and the rest behind "N more". */
export function AdminRows<T>({ items, shown = 4, children }: { items: T[]; shown?: number; children: (item: T) => React.ReactNode }) {
  const [all, setAll] = useState(false)
  const rest = items.length - shown
  return (
    <>
      {(all || rest <= 0 ? items : items.slice(0, shown)).map(children)}
      {rest > 0 && <MoreToggle open={all} more={rest} onToggle={() => setAll((a) => !a)} />}
    </>
  )
}

/** An empty screen or list: one short line, in the same box as everything
 *  else. To do's lists say "Nothing to do." */
export function AdminEmpty({ children = 'Nothing to do.' }: { children?: React.ReactNode }) {
  return (
    <p className={`${ADMIN_CARD} px-4 py-6 text-center text-[0.9375rem] text-slate-600`}>
      {children}
    </p>
  )
}

/** A source's address field, in a place's row and on a job's page (a
 *  kosher list): the same box in both (the user, Nov 28). Its focus is the
 *  border, never a ring outside it, which the row above crowded. */
export const sourceFieldClass =
  'h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-[0.9375rem] text-slate-900 placeholder:text-slate-400 focus:border-primary focus:outline-none'

export const adminInputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-[0.9375rem] text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary'

/** A labelled input: the label above, the input under it. */
export function AdminField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-[0.8125rem] font-semibold text-slate-700 mb-1.5">{label}</span>
      {children}
    </label>
  )
}

/** An on/off switch, named by `label`. */
export function AdminSwitch({ checked, onChange, label }: { checked: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${checked ? 'bg-primary' : 'bg-slate-300'}`}
    >
      <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
    </button>
  )
}

/** On the site, on a page's title line at its right: a place, a category,
 *  a form (boards S1, S2). The switch, then its words. */
export function AdminOnTheSite({ checked, onChange }: { checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <span className="flex shrink-0 items-center gap-2.5 text-[0.9375rem] font-semibold text-slate-900">
      <AdminSwitch checked={checked} onChange={onChange} label="On the site" />
      <span aria-hidden="true">On the site</span>
    </span>
  )
}

/** A question answered No or Yes, as a row (a category page's Questions). */
export function AdminYesNo({ question, value, onChange }: { question: string; value: boolean; onChange: (yes: boolean) => void }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3 min-h-[60px] border-b border-slate-100 last:border-b-0">
      <span aria-hidden="true" className="flex-1 min-w-0 text-[0.9375rem] font-semibold text-slate-900">
        {question}
      </span>
      <span role="radiogroup" aria-label={question} className="inline-flex shrink-0 rounded-[10px] border border-slate-300 bg-white p-0.5">
        {([false, true] as const).map((yes) => (
          <button
            key={String(yes)}
            type="button"
            role="radio"
            aria-checked={value === yes}
            onClick={() => onChange(yes)}
            className={`min-h-9 w-16 rounded-lg text-[0.875rem] font-semibold cursor-pointer ${value === yes ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'}`}
          >
            {yes ? 'Yes' : 'No'}
          </button>
        ))}
      </span>
    </div>
  )
}

const SCREEN_GUTTER = 16

/** A dropdown of one choice (Places' three menus). Blue once it's off its
 *  first option, so what's narrowing the list shows at a glance. With
 *  `several`, any number of choices (To do's filter): the first option is
 *  "all", and picking it clears the rest. */
export function AdminMenu<V extends string>({
  name,
  value,
  options,
  onChange,
  disabled = false,
  several,
  showValue = false,
}: {
  name: string
  value: V
  /** `line`: a few words under the choice ("Something on it isn’t checked"). */
  options: { value: V; label: string; count?: number; line?: string }[]
  onChange: (value: V) => void
  disabled?: boolean
  several?: V[]
  /** The button names what's chosen even when it's the first option ("All",
   *  "Oldest first"), where Places' menus name themselves until narrowed. */
  showValue?: boolean
}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    // A press outside only closes the menu. It used to go on to whatever was
    // under it too, so tapping away from an open Sort opened a row (the
    // user, Nov 4). The click that follows that press is swallowed.
    const onDown = (e: PointerEvent) => {
      if (box.current?.contains(e.target as Node)) return
      setOpen(false)
      swallowClickAfterPress()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  // Under its button, moved left just enough to stay on a phone's screen:
  // past the edge, the whole page could be dragged sideways.
  const menu = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!open || !menu.current) return
    const over = menu.current.getBoundingClientRect().right - (document.documentElement.clientWidth - SCREEN_GUTTER)
    if (over > 0) menu.current.style.left = `${-over}px`
  }, [open])
  const picked = (v: V) => (several ? (v === options[0]?.value ? several.length === 0 : several.includes(v)) : v === value)
  const narrowed = several ? several.length > 0 : value !== options[0]?.value
  const current = several?.length
    ? options.filter((o) => several.includes(o.value)).map((o) => o.label).join(', ')
    : options.find((o) => o.value === (several ? options[0]?.value : value))?.label
  return (
    <div ref={box} className="relative min-w-0 flex-[0_1_auto]">
      <button
        type="button"
        disabled={disabled}
        aria-label={`${name}: ${current ?? name}`}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((o) => !o)}
        // The list's own chips (SortMenu's headingButton, Dec 11): white
        // with a hairline and blue words, blue once it narrows the list.
        className={`${headingButton(narrowed)} max-w-full !gap-0.5 !pr-2 disabled:opacity-60`}
      >
        <span className="min-w-0 truncate">{narrowed || showValue ? current : name}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div ref={menu} role="menu" aria-label={name} className="absolute left-0 z-30 mt-1 max-h-80 min-w-[232px] overflow-auto rounded-[10px] border border-slate-200 bg-white py-1 shadow-lg">
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              role={several ? 'menuitemcheckbox' : 'menuitemradio'}
              aria-checked={picked(o.value)}
              onClick={() => {
                onChange(o.value)
                if (!several) setOpen(false)
              }}
              className={`flex min-h-11 w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-left text-[0.9375rem] font-medium ${
                several ? 'text-slate-900 hover:bg-slate-50' : picked(o.value) ? 'bg-blue-50 text-primary' : 'text-slate-900 hover:bg-slate-50'
              }`}
            >
              {/* Several at once: a tick box each, as the site's own
                  multi-select draws it (DetailFieldInput). */}
              {several && (
                <span
                  aria-hidden="true"
                  className={`flex h-[18px] w-[18px] flex-none items-center justify-center rounded-[4px] border-[1.5px] ${picked(o.value) ? 'border-primary bg-primary' : 'border-slate-400 bg-white'}`}
                >
                  {picked(o.value) && (
                    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 8.5l3 3 7-7" />
                    </svg>
                  )}
                </span>
              )}
              <span className="flex flex-col">
                <span>
                  {o.label}
                  {o.count !== undefined && ` (${o.count})`}
                </span>
                {o.line && <span className="text-[0.8125rem] font-normal text-slate-600">{o.line}</span>}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** A search box's look: the site's own (page E, Jan 2), a grey box with no
 *  edge, blue while it's typed in. */
export const ADMIN_SEARCH = 'flex h-12 items-center gap-3 rounded-xl bg-[#f2f2f7] px-3.5 text-[1rem] text-slate-900 focus-within:shadow-[inset_0_0_0_1.5px_var(--color-primary)]'

/** A search box over a list, filtering as it's typed in, with an X to
 *  clear it. */
export function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <label className={ADMIN_SEARCH}>
      <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" className="shrink-0 text-slate-700">
        <circle cx="7" cy="7" r="4.5" />
        <path d="M10.5 10.5L14 14" />
      </svg>
      <input
        ref={input}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={label}
        aria-label={label}
        className="min-w-0 flex-1 border-0 bg-transparent outline-none placeholder:text-slate-600 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          aria-label="Clear"
          onClick={() => {
            onChange('')
            input.current?.focus()
          }}
          className="-mr-2.5 inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center text-slate-600"
        >
          <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
            <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
          </svg>
        </button>
      )}
    </label>
  )
}

/** The "+ Make your own …" line under a ready-made list. */
export function MakeOwnLink({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="self-start inline-flex items-center gap-2 min-h-11 text-[0.9375rem] font-semibold text-primary hover:underline cursor-pointer">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M12 5v14M5 12h14" />
      </svg>
      {children}
    </button>
  )
}
