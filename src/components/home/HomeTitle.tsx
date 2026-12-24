'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { track } from '@vercel/analytics'
import MobileSheet from '@/components/resources/MobileSheet'
import { useSheetInAddress } from '@/components/resources/useSheetInAddress'
import { StaysRightPoints } from '@/components/pages/HowItStaysRight'
import { ChevronRightIcon } from '@/components/icons'
import { lastChecks } from '@/lib/phoneHome'
import { routes } from '@/lib/routes'
import { FOUNDERS } from '@/lib/founders'
import { fetchEruvStatuses } from '@/lib/useEruvStatuses'
import { fetchChecksRun } from '@/lib/useChecksRun'
import type { CategoryConfig } from '@/lib/categories'
import type { DirectoryResource } from '@/types'

// ── The top of the phone's home (board home-current-dec13, Dec 13) ──────────
// The guide's name, large, as WhatsApp's and iMessage's large titles are,
// and under it who started it and a link to how it stays current. It
// replaces "Good afternoon" (board H2b, Dec 12): the user wanted the home
// to answer "is this site going to have things", which a greeting doesn't.
// The header's own name hides while this one shows (`data-home-title`,
// globals.css) and comes back once it scrolls under the header.

// "How it works" (the user, Dec 14): a first visitor's question is how
// the site works, and the sheet's answer, who keeps it and how, is that.
export const SHEET_TITLE = 'How it works'

type Props = {
  name: string
  communitySlug: string
  listings: readonly DirectoryResource[] | null
  categories: readonly CategoryConfig[] | null
}

export default function HomeTitle({ name, communitySlug, listings, categories }: Props) {
  // In the address (?sheet=how-it-works), so the phone's Back closes it and
  // stays on the home, as every other sheet does (the user, Dec 14).
  const { open, setOpen } = useSheetInAddress('how-it-works')
  const title = useRef<HTMLParagraphElement>(null)
  const shown = useShownUnderHeader(title)
  usePrefetchWhenIdle(communitySlug)
  return (
    <div data-testid="home-title">
      {/* The name the header hides while this shows. Not the page's h1:
          that stays the headline, for search engines (HeroHeading). Not on
          a computer, where the side column names the guide (board D4: the
          name once). */}
      <p ref={title} data-home-title="" data-home-title-shown={shown ? '' : undefined} className="desktop:hidden text-[2rem] font-extrabold leading-[1.1] tracking-[-0.02em] text-ink">
        {name}
      </p>
      {/* Two parts that break only between each other, never inside one
          (the user, Dec 13). Each part carries a dot in front, set 14px
          left of where it starts, and the row is moved 14px left inside a
          box that clips: the first part's dot is always cut off, and the
          second's only when it has wrapped to the start of a line. Not on
          a computer for now (the user, Dec 16): How it works is at the
          foot of the side column there. */}
      <div data-testid="home-title-line" className="mt-2 overflow-hidden text-[0.9375rem] leading-5 desktop:hidden">
        <div className="-ml-[14px] flex flex-wrap">
          <span className="whitespace-nowrap font-bold text-ink">
            <Dot />
            Started by two friends
          </span>
          <span className="whitespace-nowrap">
            <Dot />
            <button
              type="button"
              aria-haspopup="dialog"
              data-testid="how-we-keep-it-current"
              onClick={() => {
                track('trust_opened', { source: 'home-title' })
                setOpen(true)
              }}
              // Blue words are the link; no chevron (the user, Dec 13).
              // Taller than its line to the finger, not to the eye.
              className="-my-2.5 cursor-pointer py-2.5 font-medium text-primary hover:underline"
            >
              How it works
            </button>
          </span>
        </div>
      </div>
      <KeepItCurrentSheet open={open} onClose={() => setOpen(false)} communitySlug={communitySlug} listings={listings} categories={categories} />
    </div>
  )
}

function Dot() {
  return (
    <span aria-hidden="true" className="inline-block w-[14px] text-center font-normal text-slate-400">
      ·
    </span>
  )
}

/** Whether any of the large name is below the header. globals.css reads
 *  it (`data-home-title-shown`) to hide the header's own copy. True to
 *  start, so the server's page and the first paint already have the
 *  header's name hidden. */
function useShownUnderHeader(title: React.RefObject<HTMLElement | null>): boolean {
  const [shown, setShown] = useState(true)
  useEffect(() => {
    const el = title.current
    if (!el) return
    const header = document.querySelector<HTMLElement>('[data-site-header]')
    const top = Math.round(header?.getBoundingClientRect().height ?? 56)
    const io = new IntersectionObserver(([e]) => setShown(e.isIntersecting), { rootMargin: `-${top}px 0px 0px 0px` })
    io.observe(el)
    return () => io.disconnect()
  }, [title])
  return shown
}

/** What the sheet's first point names, asked for once the home has loaded
 *  rather than on the tap, so the sheet opens whole. Both are small and
 *  cached. */
function usePrefetchWhenIdle(communitySlug: string) {
  useEffect(() => {
    const read = () => {
      fetchEruvStatuses(communitySlug)
      fetchChecksRun(communitySlug)
    }
    if (typeof requestIdleCallback === 'function') {
      const id = requestIdleCallback(read, { timeout: 3000 })
      return () => cancelIdleCallback(id)
    }
    const id = setTimeout(read, 1000)
    return () => clearTimeout(id)
  }, [communitySlug])
}

function KeepItCurrentSheet({ open, onClose, communitySlug, listings, categories }: { open: boolean; onClose: () => void; communitySlug: string; listings: readonly DirectoryResource[] | null; categories: readonly CategoryConfig[] | null }) {
  const last = useMemo(() => lastChecks(listings ?? [], categories ?? []), [listings, categories])
  return (
    <MobileSheet isOpen={open} onClose={onClose} title={SHEET_TITLE} draggable>
      <div data-testid="keep-it-current-sheet">
        <div className="flex items-center gap-3.5">
          <span className="flex flex-none" aria-hidden="true">
            {FOUNDERS.map((f, i) => (
              <span
                key={f.name}
                className={`relative flex h-[52px] w-[52px] items-center justify-center rounded-full text-[1.1875rem] font-bold ring-[3px] ring-white ${f.face} ${i ? '-ml-2' : ''}`}
              >
                {initials(f.name)}
              </span>
            ))}
          </span>
          <p className="min-w-0 text-base font-bold text-ink">{FOUNDERS.map((f) => f.name).join(' and ')}</p>
        </div>
        <p className="mt-3 mb-4 text-[0.9375rem] leading-[1.45] text-muted">
          We&rsquo;ve each been the new person in more than one community. So we built the guide we kept wishing for.
        </p>
        <div className="border-t border-slate-200 pt-4">
          <StaysRightPoints last={last} wanted={open} />
        </div>
        <Link
          href={routes.about(communitySlug)}
          className="mt-4 flex min-h-11 items-center justify-between border-t border-slate-200 pt-3 text-[0.9375rem] font-semibold text-ink hover:underline"
        >
          Our story, on About
          <ChevronRightIcon className="h-4 w-4 text-slate-400" />
        </Link>
      </div>
    </MobileSheet>
  )
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase())
    .slice(0, 2)
    .join('')
}
