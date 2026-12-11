'use client'

import { useEffect, type ReactNode } from 'react'
import { useBodyScrollLock } from '@/lib/useBodyScrollLock'
import { useBackdropClose } from '@/lib/useBackdropClose'
import BackIconButton from '@/components/BackIconButton'
import { useDialogFocus } from '@/lib/useDialogFocus'

type Props = {
  isOpen: boolean
  onClose: () => void
  title: string
  children: ReactNode
  /** Shows Back, a chevron before the title, for a step inside the dialog
   *  (the "+ Add" box's own steps). */
  onBack?: () => void
  /** The listing-shaped layout Add takes: a listing's width, the title
   *  centred between Back and Close, and the send button floating under
   *  the dialog rather than inside it. */
  listingShaped?: {
    /** Shows Back, which steps back within the dialog (Add's search). */
    onBack?: () => void
    /** Receives the element under the dialog the send button goes into. */
    setSendSlot: (el: HTMLElement | null) => void
  }
  /** A line under the title, which is then drawn large (MobileSheet's
   *  `lead`). */
  lead?: ReactNode
  /** A button in place of Close, across from the title (You's Done). */
  action?: ReactNode
}

/** Desktop's Add/Edit — layered on top of the still-visible (dimmed)
 *  directory grid instead of replacing the whole screen with the form, the
 *  same "stay in place" reasoning as mobile's own MobileSheet. It holds a
 *  real form (ListingEditor, the "+ Add" box), which needs width for
 *  address/hours/tag inputs and height before it needs its own internal
 *  scroll.
 *
 *  Backdrop click and Escape both close it, and body scroll locks while
 *  open. */
export default function ActionDialog({ isOpen, onClose, title, children, onBack: stepBack, listingShaped, lead, action }: Props) {
  useBodyScrollLock(isOpen)
  const backdrop = useBackdropClose(onClose)
  const dialogRef = useDialogFocus(isOpen)

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const closeButton = (
    <button
      type="button"
      onClick={onClose}
      aria-label="Close"
      className="-m-2 flex cursor-pointer items-center justify-center rounded-full p-2 text-muted hover:text-slate-700"
    >
      <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
      </svg>
    </button>
  )

  // Destructured, not read through the object: the React Compiler's lint
  // takes any object passed to `ref` for a ref, and every other read of it
  // for a read during render.
  const { onBack, setSendSlot } = listingShaped ?? {}

  if (listingShaped) {
    return (
      <div
        className="overlay-in fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40"
        {...backdrop}
        role="presentation"
      >
        {/* The same box as the listing dialog: max-w-md, and a max height
            that leaves room for the send button hanging below it. */}
        <div ref={dialogRef} className="relative w-full max-w-md" role="dialog" aria-modal="true" aria-label={title}>
          <div className="dialog-in flex max-h-[calc(85vh-4.5rem)] w-full flex-col rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex shrink-0 items-center gap-3 border-b border-slate-200 px-6 py-5">
              <div className="min-w-0 flex-1">
                {onBack && <BackIconButton onClick={onBack} />}
              </div>
              <h2 className="min-w-0 truncate text-center text-lg font-semibold text-slate-900">{title}</h2>
              <div className="flex min-w-0 flex-1 justify-end">{closeButton}</div>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
          </div>
          <div ref={setSendSlot} className="pointer-events-none absolute inset-x-0 top-full mt-3 flex [&>*]:pointer-events-auto" />
        </div>
      </div>
    )
  }

  return (
    <div
      className="overlay-in fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40"
      {...backdrop}
      role="presentation"
    >
      <div
        ref={dialogRef}
        className="dialog-in flex w-full max-w-xl max-h-[85vh] flex-col rounded-xl border border-slate-200 bg-white shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 shrink-0">
          <div className="flex min-w-0 items-center gap-3">
            {stepBack && <BackIconButton onClick={stepBack} />}
            {lead ? (
              <div className="min-w-0">
                <h2 className="text-[1.5rem] leading-tight font-extrabold text-slate-900">{title}</h2>
                <p className="mt-0.5 text-[0.9375rem] leading-snug text-slate-600">{lead}</p>
              </div>
            ) : (
              <h2 className="truncate text-lg font-semibold text-slate-900">{title}</h2>
            )}
          </div>
          {action ?? closeButton}
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  )
}
