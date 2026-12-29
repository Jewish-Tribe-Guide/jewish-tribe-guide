'use client'

import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import Sheet, { warmSheet } from '@/components/SheetWhenOpened'
import { useSheetInAddress } from './useSheetInAddress'
import { useIsMobile } from '@/lib/useIsMobile'
import { fromWheel, GO_TO_PRESETS, goToText, onWheel, presetMinutes, toWheel, type GoToPreset, type WheelTime } from '@/lib/goToTime'

// ── "From now ˅" and its Go to (boards F7 and F12, Dec 16) ─────────────────
// Bold words at the end of the day tabs' row, no border. Tapped, Go to opens:
// a bottom sheet on a phone, a drop-down under the words on a computer. Its
// quick buttons turn the wheel (goToTime.ts says to what); "Go to 12:00 pm"
// moves the list there. Nothing is hidden by it: earlier rows stay above.
//
// Open, it's in the address (?sheet=goto), so the phone's Back closes it.

const ROW = 36
const SHOWN = 5

export default function GoToTime({
  from,
  nowMinutes,
  sunsetMinutes,
  onGo,
}: {
  /** The time the list was sent to, or null for now. */
  from: number | null
  nowMinutes: number
  sunsetMinutes: number | null
  /** A time chosen (minutes), or null for now. */
  onGo: (minutes: number | null) => void
}) {
  const { open, setOpen } = useSheetInAddress('goto')
  const phone = useIsMobile()
  const box = useRef<HTMLDivElement>(null)
  // A tap outside the drop-down, or Escape, closes it, as a menu does.
  useEffect(() => {
    if (!open || phone) return
    const outside = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) void setOpen(false)
    }
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') void setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', key)
    }
  }, [open, phone, setOpen])

  const go = async (minutes: number | null) => {
    // The sheet's entry goes first, so the time is written over the page's.
    await setOpen(false)
    onGo(minutes)
  }
  const body = open && <GoTo from={from} nowMinutes={nowMinutes} sunsetMinutes={sunsetMinutes} onGo={go} />

  return (
    <div ref={box} className="relative shrink-0">
      <button
        type="button"
        onClick={() => void setOpen(!open)}
        // A phone's Go to is a sheet, which loads when first asked for.
        onPointerDown={phone ? warmSheet : undefined}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="flex min-h-11 cursor-pointer items-center gap-1 whitespace-nowrap pl-3 text-[0.9375rem] font-bold text-slate-900"
        data-testid="minyanim-from"
      >
        {from === null ? 'From now' : `From ${goToText(from)}`}
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {phone ? (
        <Sheet isOpen={open} onClose={() => void setOpen(false)} title="Go to" size="content">
          {body}
        </Sheet>
      ) : (
        open && (
          <div role="dialog" aria-label="Go to" className="absolute right-0 top-full z-30 mt-1 w-[22rem] rounded-2xl bg-white p-4 shadow-[0_8px_30px_rgba(0,0,0,0.16)] ring-1 ring-slate-200">
            <p className="mb-3 text-[1.25rem] font-extrabold text-slate-900">Go to</p>
            {body}
          </div>
        )
      )}
    </div>
  )
}

function GoTo({ from, nowMinutes, sunsetMinutes, onGo }: { from: number | null; nowMinutes: number; sunsetMinutes: number | null; onGo: (minutes: number | null) => void }) {
  const [preset, setPreset] = useState<GoToPreset | null>(from === null ? 'now' : null)
  const [minutes, setMinutes] = useState(() => onWheel(from ?? nowMinutes))
  const wheel = toWheel(minutes)
  const turn = (to: WheelTime) => {
    setPreset(null)
    setMinutes(fromWheel(to))
  }
  return (
    <div data-testid="go-to">
      <div className="grid grid-cols-4 gap-2">
        {GO_TO_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={preset === p.id}
            onClick={() => {
              setPreset(p.id)
              setMinutes(presetMinutes(p.id, nowMinutes, sunsetMinutes))
            }}
            className={`min-h-11 cursor-pointer rounded-xl border text-[0.9375rem] font-semibold ${preset === p.id ? 'border-ink bg-ink text-(--color-white)' : 'border-slate-300 bg-white text-slate-900'}`}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="relative mt-5 flex justify-center gap-2" style={{ height: ROW * SHOWN }}>
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 rounded-lg bg-slate-100" style={{ top: ROW * 2, height: ROW }} />
        <Column loop label="Hour" values={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]} text={String} value={wheel.hour} onChange={(hour) => turn({ ...wheel, hour })} />
        <Column loop label="Minute" values={Array.from({ length: 12 }, (_, i) => i * 5)} text={(m) => String(m).padStart(2, '0')} value={wheel.minute} onChange={(minute) => turn({ ...wheel, minute })} />
        <Column label="am or pm" values={[0, 1]} text={(v) => (v ? 'pm' : 'am')} value={wheel.pm ? 1 : 0} onChange={(v) => turn({ ...wheel, pm: v === 1 })} />
      </div>
      <button
        type="button"
        onClick={() => onGo(preset === 'now' ? null : minutes)}
        className="mt-4 min-h-12 w-full cursor-pointer rounded-xl bg-ink text-[1rem] font-bold text-(--color-white)"
        data-testid="go-to-go"
      >
        {preset === 'now' ? 'Go to now' : `Go to ${goToText(minutes)}`}
      </button>
    </div>
  )
}

/** One of the wheel's columns: it scrolls and snaps, a tap on a value picks
 *  it, and the arrow keys turn it. Hours and minutes go round, as an iPhone's
 *  wheel does (board F12: 12 with 1 and 2 under it): three copies, and a
 *  turn that ends in the first or last is moved back to the middle one. */
function Column({ label, values, text, value, onChange, loop = false }: { label: string; values: number[]; text: (v: number) => string; value: number; onChange: (v: number) => void; loop?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const n = values.length
  const index = Math.max(0, values.indexOf(value))
  const rows = loop ? [...values, ...values, ...values] : values
  const middle = loop ? n : 0
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null)
  const opened = useRef(false)
  // Opens on its value; a value changed from outside (a quick button)
  // turns the wheel to it, the short way round.
  useEffect(() => {
    const el = ref.current
    const first = !opened.current
    opened.current = true
    if (!el) return
    const at = Math.round(el.scrollTop / ROW)
    if (at % n === index && (first ? at === middle + index : true)) return
    const near = loop && !first ? [index, n + index, 2 * n + index].reduce((a, b) => (Math.abs(b - at) < Math.abs(a - at) ? b : a)) : middle + index
    el.scrollTo?.({ top: near * ROW, behavior: first ? 'instant' : 'smooth' })
  }, [index, n, loop, middle])
  useEffect(() => () => {
    if (settle.current) clearTimeout(settle.current)
  }, [])
  const onScroll = () => {
    if (settle.current) clearTimeout(settle.current)
    settle.current = setTimeout(() => {
      const el = ref.current
      if (!el) return
      const at = Math.min(rows.length - 1, Math.max(0, Math.round(el.scrollTop / ROW)))
      const v = values[at % n]
      if (loop && (at < n || at >= 2 * n)) el.scrollTo?.({ top: (n + (at % n)) * ROW, behavior: 'instant' })
      if (v !== value) onChange(v)
    }, 90)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    onChange(values[loop ? (index + step + n) % n : Math.min(n - 1, Math.max(0, index + step))])
  }
  return (
    <div
      ref={ref}
      role="spinbutton"
      aria-label={label}
      aria-valuenow={value}
      aria-valuetext={text(value)}
      tabIndex={0}
      onScroll={onScroll}
      onKeyDown={onKeyDown}
      className="relative w-16 snap-y snap-mandatory overflow-y-scroll [scrollbar-width:none] focus:outline-none focus-visible:ring-2 focus-visible:ring-ink [&::-webkit-scrollbar]:hidden"
      style={{ paddingBlock: ROW * 2 }}
    >
      {rows.map((v, i) => (
        <div
          key={i}
          onClick={() => onChange(v)}
          className={`flex cursor-pointer snap-center items-center justify-center text-[1.25rem] ${v === value ? 'font-extrabold text-slate-900' : 'text-slate-400'}`}
          style={{ height: ROW }}
        >
          {text(v)}
        </div>
      ))}
    </div>
  )
}
