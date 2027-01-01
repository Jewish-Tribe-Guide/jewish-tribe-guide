'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { DirectoryResource, EnrichedSubmission, ResourceSubmission } from '@/types'
import type { CategoryConfig } from '@/lib/categories'
import ListingEditor, { type EditorControl } from '@/components/resources/ListingEditor'
import { useListingDraft } from '@/components/resources/useListingDraft'
import PlaceFrame, { PlaceButtons, placeSubline, type PlaceButton, type PlacePosition } from './PlaceFrame'
import { SubmissionSourceCard } from './TodoChange'
import { useEditorSteps, useStepsInAddress } from './useStepsInAddress'
import { useAdminApi } from './useAdminApi'
import { useSayWhy } from './useSayWhy'
import SuggestionLinksRead, { withLinks } from './SuggestionLinksRead'
import { checkLine, lookId, rowChecks, RowNote } from './DraftLook'
import { readDraft } from '@/lib/placeDraft'
import { readSchedules, schedulesKey } from '@/lib/schedules'
import { editorRows, type EditorValues } from '@/lib/editorRows'
import { alreadyListedLine, alreadyListedOf, alsoWaitingOf, eventPageLine, eventSubline } from '@/lib/eventsTodo'

// A new place on To do (board L3NewPlace): the listing as it would go in,
// in the site's own editor, a row for each thing it has and "Not on the
// listing yet" for the rest; where it came from, folded under; "Add to the
// guide", once nothing it needs is missing, or "Leave it".

/** A sent place as the editor reads a listing. */
export function asListing(sent: ResourceSubmission): DirectoryResource {
  return {
    ...sent.details,
    id: '',
    category: sent.category,
    name: sent.name ?? '',
    anchorId: sent.anchorId ?? 'all',
    distance: 0,
    address: sent.address ?? '',
    phone: sent.phone ?? undefined,
    ...(sent.geo ? { geo: sent.geo } : {}),
  }
}

/** What goes in, an edit in the card included: the place as it was sent,
 *  what the editor holds over it, and Google's record of what it filled in
 *  kept unless a new pick made one. */
export function withEdits(sent: ResourceSubmission, built: ResourceSubmission): ResourceSubmission {
  const filled = built.details.googleAutofill
  const refilled = !!filled && typeof filled === 'object' && Object.keys(filled).length > 0
  return {
    ...sent,
    name: built.name,
    address: built.address,
    phone: built.phone,
    geo: built.geo ?? sent.geo,
    details: { ...sent.details, ...built.details, ...(refilled ? {} : 'googleAutofill' in sent.details ? { googleAutofill: sent.details.googleAutofill } : {}) },
  }
}

export default function TodoNewPlace({
  submission: s,
  category,
  name,
  position,
  switches,
  busy,
  error,
  token,
  onModerate,
  onUpdated,
  onEditing,
}: {
  submission: EnrichedSubmission
  category: CategoryConfig
  name: string
  position: PlacePosition
  switches: ReactNode
  busy?: boolean
  error?: string | null
  token: string
  /** "Leave it"; `reason`, why, for the sender's email. */
  onModerate: (id: string, status: 'rejected', reason?: string) => void
  onUpdated: (id: string) => void
  onEditing: (editing: boolean) => void
}) {
  const api = useAdminApi(token)
  const sent = s.payload as unknown as ResourceSubmission
  const [start] = useState(() => asListing(sent))
  const draft = useListingDraft(category, start)

  const control = useRef<EditorControl | null>(null)
  const [edit, setEdit] = useState({ ready: false, edited: false, sending: false })
  const edited = useRef(false)
  // What the card read for its Status and Map (board H6): goes in with Add.
  const links = useRef<Record<string, unknown>>({})
  const onLinks = useCallback((l: Record<string, unknown>) => void (links.current = l), [])
  const onControl = useCallback((c: EditorControl) => {
    control.current = c
    edited.current = c.edited
    setEdit((e) => (e.ready === c.changed && e.edited === c.edited && e.sending === c.sending ? e : { ready: c.changed, edited: c.edited, sending: c.sending }))
  }, [])
  useEffect(() => {
    onEditing(edit.edited)
    return () => onEditing(false)
  }, [edit.edited, onEditing])
  const { step, path, onStep, reopen, ask } = useEditorSteps()
  // An open row or a minyan in it has an address and an entry, as in
  // Places' editor: Back closes it rather than leaving the place, Forward
  // and a reload open it again. Its own, among the other things here.
  useStepsInAddress('step', path, ask, { owner: s.id.slice(0, 8) })
  const inStep = !!step?.title

  // A place the site drafted itself (placeDraftRun.ts): what to check and
  // what wasn't found, said in its own rows (DraftLook.tsx).
  const drafted = useMemo(() => readDraft((sent as { draft?: unknown }).draft), [sent])
  const rows = useMemo(() => (drafted ? editorRows(category, draft.details, { splitContact: true }) : []), [drafted, category, draft.details])
  const [settled, setSettled] = useState<ReadonlySet<string>>(new Set())
  const values: EditorValues = { name: draft.name, address: draft.address, phone: draft.phone, details: draft.details }
// As the editor first held it, so only the admin's own change answers one.
  const [startValues] = useState(values)
  const checks = drafted ? rowChecks(drafted, rows, startValues, values, settled) : null
  const datedTimes = category.detailFields.some((f) => f.type === 'minyanim' && readSchedules(draft.details[schedulesKey(f.key)]).some((p) => p.kind === 'week'))
  const toCheck = checks ? [...checks.values()].filter((c) => c.asks.length).length : 0

  const sending = busy || edit.sending
  const buttons: PlaceButton[] = [
    { label: 'Add to the guide', busy: edit.sending && 'Adding…', disabled: sending || !edit.ready, onClick: () => void control.current?.send() },
    { label: 'Leave it', busy: busy && !edit.sending && 'Saving…', disabled: sending, onClick: () => sayWhy.onNo() },
  ]
  const sayWhy = useSayWhy({ submission: s, whole: true, label: 'Leave it', busy: busy && 'Saving…', refuse: (reason) => onModerate(s.id, 'rejected', reason) })
  // An event found on the same day as one listed (V3d), or as one waiting
  // here from another source (Dec 7): the admin says which.
  const listed = alreadyListedOf(s)
  const waiting = listed ? null : alsoWaitingOf(s)
  const alreadyListed = listed ?? waiting
  const [different, setDifferent] = useState(false)
  const pageLine = eventPageLine(s, category)

  return (
    <PlaceFrame
      name={name}
      subline={placeSubline(`${eventSubline(s, category) ?? `New place · ${s.categoryLabel ?? category.label}`}${toCheck ? ` · ${toCheck} to check` : ''}`, null)}
      position={position}
      onBack={inStep ? step!.back : undefined}
      switches={inStep ? null : switches}
      source={
        !inStep && (
          <>
            <SubmissionSourceCard submission={s} details={sent.details} />
            <SuggestionLinksRead api={api} category={category} proposed={sent.details as Record<string, unknown>} onLinks={onLinks} />
          </>
        )
      }
      error={error}
      foot={!inStep && (sayWhy.foot ?? <PlaceButtons buttons={buttons} />)}
    >
      {alreadyListed && !different && !inStep && (
        <div className="flex flex-col gap-2.5 rounded-[10px] border border-amber-300 bg-amber-50 px-4 py-3" data-testid="already-listed">
          <p className="m-0 text-[0.9375rem] text-slate-900">
            <strong>{waiting ? 'Waiting already?' : 'Already listed?'}</strong> {alreadyListedLine(alreadyListed)}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={sending} onClick={() => onModerate(s.id, 'rejected', waiting ? 'Already waiting' : 'Already listed')} className="inline-flex min-h-10 cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-4 text-[0.9375rem] font-semibold text-slate-900 disabled:opacity-60">
              Same event
            </button>
            <button type="button" disabled={sending} onClick={() => setDifferent(true)} className="inline-flex min-h-10 cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-4 text-[0.9375rem] font-semibold text-slate-900 disabled:opacity-60">
              It’s a different one
            </button>
          </div>
        </div>
      )}
      {drafted?.said && !inStep && (
        <p data-testid="draft-added-said" className="m-0 rounded-[14px] border border-slate-200 bg-white px-4 py-3 text-[0.9375rem] text-slate-900">
          <span className="block text-[0.84375rem] text-slate-500">Said when it was added</span>
          {drafted.said}
        </p>
      )}
      <ListingEditor
        key={s.id}
        category={category}
        draft={draft}
        onClose={() => {}}
        onStep={onStep}
        reopen={reopen}
        hosted={{ onControl }}
        splitContact
        // A shul whose site posts each week's times has times: its usual
        // ones are not on it yet, not missing.
        rowCheck={checks ? (r, empty) => (empty && r.kind === 'minyans' && datedTimes ? null : checkLine(checks.get(r.id), r, empty)) : undefined}
        rowNote={
          drafted
            ? (r, close) => (
                <RowNote
                  check={checks?.get(r.id)}
                  row={r}
                  source={[...r.fields.map((f) => f.key), ...(r.part ? [r.part] : [])].map((k) => drafted.sources[k]).find((x) => x?.quote)}
                  values={values}
                  onRight={(looks) => {
                    setSettled((was) => new Set([...was, ...looks.map(lookId)]))
                    close()
                  }}
                />
              )
            : undefined
        }
        adminSave={{
          label: 'Add to the guide',
          // As it was sent unless something was changed in it.
          via: ({ payload }) => {
            const found = Object.keys(links.current).length > 0
            const out = edited.current ? withEdits(sent, payload) : sent
            return api.fetch(`/api/admin/submissions/${s.id}`, {
              method: 'PATCH',
              body: { status: 'approved', ...(edited.current || found ? { payload: found ? withLinks(sent.details as Record<string, unknown>, out, links.current) : out } : {}) },
            })
          },
          onSaved: () => onUpdated(s.id),
        }}
      />
      {pageLine && !inStep && (
        <p className="m-0 text-[0.9375rem] text-slate-600" data-testid="event-page-line">
          {pageLine}
        </p>
      )}
    </PlaceFrame>
  )
}
