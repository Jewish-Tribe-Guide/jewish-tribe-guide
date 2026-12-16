'use client'

import { useLayoutEffect, useRef, useState } from 'react'

/** A row's dishes on one line, "Bagels, breakfast sandwiches +5": only the
 *  names that fit whole (a name cut to "breakfast…" says nothing), then how
 *  many more, the ones that didn't fit counted in, right after the last.
 *
 *  Measured, not clipped: it draws every name on a wrapping line one line
 *  tall, sees which stayed on the first, and keeps those. A clipped line
 *  would hide the rest but still be as wide as the row, leaving the count
 *  at its far end. Measured again when the row's width changes. */
export function WholeNamesLine({ names, more, className, testId }: { names: string[]; more: number; className?: string; testId?: string }) {
  const lineRef = useRef<HTMLParagraphElement>(null)
  const boxRef = useRef<HTMLSpanElement>(null)
  // How many fit, for these names: other names are measured afresh.
  const key = names.join('\n')
  const [measured, setMeasured] = useState<{ key: string; fit: number } | null>(null)
  const fit = measured?.key === key ? measured.fit : null

  useLayoutEffect(() => {
    if (fit !== null) return
    const pieces = [...(boxRef.current?.children ?? [])] as HTMLElement[]
    const top = pieces[0]?.offsetTop ?? 0
    setMeasured({ key, fit: Math.max(1, pieces.filter((p) => p.offsetTop === top).length) })
  }, [fit, key])

  useLayoutEffect(() => {
    const line = lineRef.current
    if (!line) return
    let width = line.clientWidth
    const ro = new ResizeObserver(() => {
      if (line.clientWidth === width) return
      width = line.clientWidth
      setMeasured(null)
    })
    ro.observe(line)
    return () => ro.disconnect()
  }, [])

  const shown = fit === null ? names : names.slice(0, fit)
  // While measuring, the most it could say, so the room it takes is never
  // less than what it ends up needing.
  const extra = more + names.length - (fit === null ? 1 : shown.length)
  return (
    <p ref={lineRef} className={`flex ${className ?? ''}`} data-testid={testId} title={names.join(', ')}>
      <span ref={boxRef} className="flex h-[1lh] min-w-0 flex-wrap overflow-hidden">
        {shown.map((name, i) => (
          <span key={`${name}:${i}`} className="whitespace-nowrap" data-row-name>
            {i > 0 && ', '}
            {name}
          </span>
        ))}
      </span>
      {extra > 0 && <span className="shrink-0 whitespace-nowrap pl-1" data-testid="row-names-more">+{extra}</span>}
    </p>
  )
}
