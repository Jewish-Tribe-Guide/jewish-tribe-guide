'use client'

import { useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { useCommunitySlug } from '@/lib/communityContext'
import { withCommunity } from '@/lib/useCommunityData'
import { useFetchOrPreview } from '@/lib/previewSend'
import { REMOVE_PILL } from './submitPill'

export const CLOSED = 'Closed for good'
export const LOST_HECHSHER = 'Lost its hechsher'
export const OTHER = 'Other'

/** The reasons a place can be asked off (boards E6–E8, Dec 6): closed for
 *  good, lost its hechsher on a page with one, or something else said in
 *  the note. Moved isn't one: a move is an address change in Edit
 *  listing. */
export const removalReasons = (hechsher: boolean): string[] => [CLOSED, ...(hechsher ? [LOST_HECHSHER] : []), OTHER]

/** "Ask to remove <place>" (board E6): opened from the outlined red "Ask to
 *  remove it" under Edit listing's Send, in place of the edit's own
 *  screens. It's either an edit or a removal (the user, Dec 6: "it's
 *  either you submit an edit or report closed").
 *
 *  Files a removal (operation 'delete') straight to To do; nothing comes
 *  off until an admin approves it. The choices, a note, Send: no email
 *  box, as nothing a visitor sends asks for one any more (board P4).
 *  Other needs a few words (E8); otherwise the note is optional.
 *
 *  Built only from type="button" controls, so it can never submit an
 *  enclosing form by accident. It borrows the editor's Turnstile token and
 *  honeypot (useListingSubmit's): a visitor either edits or asks to
 *  remove, so one single-use token covers whichever they do. */
export default function RemovalRequest({
  listing,
  hechsher = false,
  turnstileToken,
  canSubmit,
  resetTurnstile,
  honeypot,
  onCancel,
  onDone,
  submitSlot,
}: {
  listing: { id: string; name: string }
  /** Whether the place's page has a hechsher field (hechsherFieldOf), for
   *  "Lost its hechsher" (E7). */
  hechsher?: boolean
  turnstileToken: string
  /** False while the Turnstile challenge is still pending (when it's active). */
  canSubmit: boolean
  resetTurnstile: () => void
  honeypot: string
  /** Back to the edit. Omitted where the host has a Back of its own. */
  onCancel?: () => void
  onDone: () => void
  /** Where Send goes when the host floats it outside the content (the
   *  desktop dialog's slot, where the edit's Send sits). */
  submitSlot?: HTMLElement | null
}) {
  const uid = useId()
  const community = useCommunitySlug()
  const fetchOrPreview = useFetchOrPreview()
  const reasons = removalReasons(hechsher)
  const [reason, setReason] = useState<string | null>(null)
  const [details, setDetails] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [retried, setRetried] = useState(false)

  const noteNeeded = reason === OTHER && !details.trim()
  const ready = !!reason && !noteNeeded

  async function submit() {
    if (!ready || !reason) return
    setError(null)
    setSubmitting(true)
    try {
      const note = details.trim() ? `${reason}: ${details.trim()}` : reason
      const res = await fetchOrPreview(withCommunity('/api/submissions', community), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          operation: 'delete',
          targetType: 'listing',
          targetId: listing.id,
          note,
          company: honeypot,
          turnstileToken,
        }),
      })
      const body = await res.json()
      if (!res.ok || !body.ok) {
        // An expired challenge is refreshed once; a second failure isn't
        // staleness.
        if (body.code === 'turnstile') {
          if (retried) {
            setError('Verification keeps failing. Please reload the page and try again.')
            return
          }
          resetTurnstile()
          setRetried(true)
          setError('Verification expired. We’ve refreshed it, please tap Send again.')
          return
        }
        setRetried(false)
        setError((body.errors ?? ['Something went wrong. Please try again.']).join(' '))
        return
      }
      onDone()
    } catch {
      setError('Network error. Please check your connection and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const send = (
    <button type="button" onClick={submit} disabled={submitting || !canSubmit || !ready} className={REMOVE_PILL}>
      {submitting ? 'Sending…' : !canSubmit ? 'Verifying…' : 'Send'}
    </button>
  )

  return (
    <div className="space-y-3" data-testid="removal-request">
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
        <fieldset className="m-0 border-0 p-0">
          <legend className="sr-only">Why should it come off?</legend>
          <div className="flex flex-col">
            {reasons.map((r) => (
              <label key={r} className="flex min-h-11 cursor-pointer items-center gap-3 text-[0.9375rem] text-slate-900">
                <input type="radio" name={`${uid}-reason`} value={r} checked={reason === r} onChange={() => setReason(r)} className="h-4 w-4 shrink-0 accent-red-600" />
                {r}
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor={`${uid}-details`} className="sr-only">
            {reason === OTHER ? 'What’s wrong with it?' : 'Anything else? (optional)'}
          </label>
          <textarea
            id={`${uid}-details`}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            rows={3}
            placeholder={reason === OTHER ? 'What’s wrong with it?' : 'Anything else? (optional)'}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-[0.9375rem] text-slate-900 placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="space-y-2">
        {submitSlot ? createPortal(send, submitSlot) : send}
        {onCancel && (
          <button
            type="button"
            onClick={() => {
              setError(null)
              onCancel()
            }}
            className="w-full cursor-pointer rounded-full border border-slate-300 bg-white py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>
        )}
      </div>
    </div>
  )
}
