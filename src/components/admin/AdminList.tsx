'use client'

import Link from 'next/link'
import { PlusIcon } from '@/components/icons'

// A list as the site draws its own (page E, approved Jan 2; the owner: "the
// rows are full rows no box around and things like that"): on a phone, rows
// the screen's whole width with no box, and on a computer one thin box, as
// the site's lists have there. A line between two rows starts under the
// name, past the picture, and runs to the right edge.

export function AdminList({ title, label, children, testId }: { /** A heading over it. */ title?: string; /** Its name, where it has no heading. */ label?: string; children: React.ReactNode; testId?: string }) {
  return (
    <section aria-label={title ?? label} className="flex flex-col gap-0.5 md:gap-2" data-testid={testId}>
      {title && <h2 className="m-0 text-[0.875rem] leading-5 font-semibold text-slate-600">{title}</h2>}
      <div className="-mx-4 [&>*:last-child_[data-row-in]]:border-b-0 md:mx-0 md:overflow-hidden md:rounded-xl md:border md:border-slate-200 md:bg-white">{children}</div>
    </section>
  )
}

/** One row: a name, at most one line under it, and something short at the
 *  right. The whole row opens what it names (`href` or `onClick`), or with
 *  `right` the row is plain and the control is what's pressed. */
export function ListRow({
  href,
  onClick,
  label,
  name,
  line,
  warn = false,
  lead,
  picture = false,
  aside,
  right,
  current = false,
}: {
  href?: string
  onClick?: () => void
  /** The row's accessible name, when its text alone isn't one. */
  label?: string
  name: React.ReactNode
  line?: React.ReactNode
  /** The line says something's wrong. */
  warn?: boolean
  /** An icon or a picture before the name. */
  lead?: React.ReactNode
  /** `lead` is a picture, so the row is taller, as a place's on the site. */
  picture?: boolean
  aside?: React.ReactNode
  right?: React.ReactNode
  /** The one open beside the list. */
  current?: boolean
}) {
  const className = `flex w-full items-center pl-4 text-left text-slate-900 no-underline ${picture ? 'gap-3' : 'gap-3.5'} ${href || onClick ? 'cursor-pointer hover:bg-slate-50' : ''} ${current ? 'bg-blue-50 shadow-[inset_3px_0_0_var(--color-primary)]' : ''}`
  const inside = (
    <>
      {lead}
      <span data-row-in="" className={`flex min-w-0 flex-1 items-center gap-3 border-b border-slate-200 py-3 pr-4 ${picture ? 'min-h-20' : 'min-h-14'}`}>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[1.0625rem] leading-[22px] font-semibold [overflow-wrap:anywhere]">{name}</span>
          {line && <span className={`text-[0.9375rem] leading-5 ${warn ? 'font-semibold text-amber-800' : 'text-slate-600'}`}>{line}</span>}
        </span>
        {aside && <span className={`shrink-0 text-[0.875rem] whitespace-nowrap text-slate-500 ${line ? 'self-start leading-[22px]' : ''}`}>{aside}</span>}
        {right}
      </span>
    </>
  )
  if (href) {
    return (
      <Link href={href} aria-label={label} aria-current={current || undefined} className={className}>
        {inside}
      </Link>
    )
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-label={label} aria-current={current || undefined} className={className}>
        {inside}
      </button>
    )
  }
  return <div className={className}>{inside}</div>
}

/** Add, on a screen with a list: a round + over a phone's bottom tabs, and
 *  on a computer "+ Add", where the screen puts it. */
export function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="inline-flex cursor-pointer items-center justify-center bg-slate-900 font-semibold text-white active:scale-95 max-md:fixed max-md:right-4 max-md:bottom-[calc(var(--tab-bar-top)+1rem)] max-md:z-20 max-md:size-14 max-md:rounded-full max-md:shadow-[0_4px_14px_rgba(15,23,42,0.28)] md:min-h-11 md:gap-2 md:rounded-full md:px-5 md:text-[0.9375rem] md:hover:bg-slate-700"
    >
      <PlusIcon className="size-6 md:size-4" />
      <span className="max-md:hidden">Add</span>
    </button>
  )
}

/** The blue button a screen's one task ends with: a phone's whole width. */
export const ADMIN_PRIMARY =
  'inline-flex min-h-12 w-full shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary px-6 text-[0.9375rem] font-bold text-white hover:bg-primary-dark disabled:cursor-default disabled:bg-slate-300 md:w-auto'

/** A small white button at a row's right (Add, Copy). */
export const ADMIN_SMALL =
  'inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white px-[18px] text-[0.9375rem] font-semibold text-primary hover:bg-slate-50 disabled:cursor-default disabled:text-slate-500'

/** Done: a white tick in green. Green is done, blue is to tap. */
export function DoneTick() {
  return (
    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-green-700" aria-hidden="true">
      <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="white" strokeWidth="2.4">
        <path d="M3.5 8.5l3 3 6-7" />
      </svg>
    </span>
  )
}
