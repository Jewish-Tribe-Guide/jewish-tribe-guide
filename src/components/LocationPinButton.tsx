'use client'
// The location button: the header's pin and the Map's pin beside its
// search box are this one button (the user, Dec 11: "our two location
// buttons seem separate and we're not taking the map one into account when
// we make changes to the other one"). The Map's had been a copy, and kept
// a 16px pin and an outline after the header's grew. Change it here and
// both change; `LocationPinButton.test.tsx` fails if either draws its own.
import type { ReactNode, Ref } from 'react'
import { PinIcon } from '@/components/icons'

type Props = {
  /** Live tracking is on: a solid dot instead of the pin. */
  tracking: boolean
  /** A location is set: the pin is filled, a phone's only sign it stuck. */
  set: boolean
  ariaLabel: string
  onClick: () => void
  ariaExpanded?: boolean
  buttonRef?: Ref<HTMLButtonElement>
  /** The header's computer pill: its classes and its words. */
  className?: string
  children?: ReactNode
}

export default function LocationPinButton({ tracking, set, ariaLabel, onClick, ariaExpanded, buttonRef, className = '', children }: Props) {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      aria-expanded={ariaExpanded}
      aria-label={ariaLabel}
      // A phone draws the pin alone in a 44pt white circle, as WhatsApp's
      // header buttons are (board phone-layout-7, Dec 11). Plain ink since
      // Dec 12, like Tell us beside it (the user: "One is blue still and one
      // has circle around and one doesn't"); it was blue from Dec 11.
      className={`tap-44 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow-[0_0_0_1px_rgba(15,23,42,0.07),0_2px_6px_rgba(15,23,42,0.10)] transition-all active:bg-slate-50 cursor-pointer ${className}`}
    >
      {/* A static dot while tracking, not a pulsing one: it sits on screen
          all the time, and a constant blink there distracted. */}
      {tracking ? (
        <span className="flex h-6 w-6 shrink-0 items-center justify-center desktop:h-4 desktop:w-4" aria-hidden="true">
          <span className="inline-flex h-2 w-2 rounded-full bg-primary" />
        </span>
      ) : (
        <PinIcon filled={set} className="h-6 w-6 shrink-0 text-ink desktop:h-4 desktop:w-4" />
      )}
      {children}
    </button>
  )
}
