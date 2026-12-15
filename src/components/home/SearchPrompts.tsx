'use client'

import { useLayoutEffect, useRef, useState } from 'react'

// A few questions to tap under the search box (see searchPrompts.ts): the
// first try at search, made one that works. Each fills the box and shows its
// answer, the same as typing it.
//
// The computer's home only (a phone dropped them Dec 14: its box opens the
// search screen). One line, the most fitting question first, then the next
// that fit beside it, three at most, measured where it's shown (Oct 16: the
// third used to wrap under the other two).
export default function SearchPrompts({
  prompts,
  onPick,
  className = '',
  onDark = false,
}: {
  prompts: string[]
  onPick: (prompt: string) => void
  className?: string
  /** Over the desktop hero's dimmed photo: see-through white chips. */
  onDark?: boolean
}) {
  if (prompts.length === 0) return null
  return <FittedPrompts prompts={prompts} onPick={onPick} className={className} onDark={onDark} />
}

/** How many are offered: a shorter one further down can take the place
 *  of one that doesn't fit. */
export const PROMPTS_OFFERED = 6

const chip =
  'cursor-pointer whitespace-nowrap rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[0.84375rem] font-medium text-ink shadow-sm transition-colors hover:border-primary/50 hover:text-primary-dark'

const darkChip =
  'cursor-pointer whitespace-nowrap rounded-full border border-white/40 bg-white/15 px-3 py-1.5 text-[0.84375rem] font-medium text-white transition-colors hover:bg-white/25'

function Label({ onDark = false }: { onDark?: boolean }) {
  return (
    <span data-prompt-label className={`text-[0.8125rem] font-medium ${onDark ? 'text-white/75' : 'text-slate-500'}`}>
      Try asking
    </span>
  )
}

function FittedPrompts({ prompts, onPick, className, onDark }: { prompts: string[]; onPick: (prompt: string) => void; className: string; onDark: boolean }) {
  const row = useRef<HTMLDivElement>(null)
  // Which prompts show on one line; all of them until measured.
  const [fitting, setFitting] = useState<number[] | null>(null)
  // All of them, so a shorter one further down can take the place of one
  // that doesn't fit.
  const offered = prompts
  const most = 3
  const key = offered.join('\n')

  useLayoutEffect(() => {
    const el = row.current
    if (!el) return
    const measure = () => {
      const gap = parseFloat(getComputedStyle(el).columnGap) || 0
      const label = el.querySelector<HTMLElement>('[data-prompt-label]')
      const chips = [...el.querySelectorAll<HTMLElement>('[data-prompt]')]
      let used = (label?.offsetWidth ?? 0) + gap
      const shown: number[] = []
      chips.forEach((c, i) => {
        if (shown.length === most) return
        const width = c.offsetWidth
        // The first always: it's the question for this moment.
        if (shown.length === 0 || used + width <= el.clientWidth) {
          shown.push(i)
          used += width + gap
        }
      })
      setFitting((prev) => (prev && prev.join() === shown.join() ? prev : shown))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [most, key])

  return (
    <div
      ref={row}
      className={`relative flex items-center gap-2 overflow-hidden whitespace-nowrap [&>*]:shrink-0 ${className}`}
      data-testid="search-prompts"
    >
      <Label onDark={onDark} />
      {offered.map((p, i) => {
        // Measured where it would sit, but out of the line, unseen and out
        // of reach of a tab or a screen reader, when it doesn't fit.
        // Before it's measured, the first `most`.
        const left = fitting !== null ? !fitting.includes(i) : i >= most
        return (
          <button
            key={p}
            type="button"
            data-prompt
            onClick={() => onPick(p)}
            aria-hidden={left || undefined}
            tabIndex={left ? -1 : undefined}
            className={`${onDark ? darkChip : chip} ${left ? 'invisible absolute' : ''}`}
          >
            {p}
          </button>
        )
      })}
    </div>
  )
}
