'use client'

import type { ReactNode, Ref } from 'react'
import { CheckIcon, ChevronRightIcon, PlusIcon } from '@/components/icons'
import { SUBMIT_PILL } from './submitPill'

// ── The editor's look, shared (Oct 13) ──────────────────────────────────────
// What "Suggest an edit" looks like (agreed Oct 11, canvas pages "editor"
// and "editorlook"): the listing's boxes as white cards on the page's gray,
// each its heading, what it says now and a ›; a short one opens where it
// is with Done under it; boxes it doesn't have yet are + lines under "Not
// on the listing yet"; Send counts the changes; then Sent. ListingEditor
// draws it from here.

export const editorInputClass = 'h-11.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-[0.96875rem] text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none'
export const editorFieldLabel = 'mb-1.5 block text-[0.875rem] font-bold text-slate-700'

// ── How a change is marked, everywhere (board T3c, Dec 4) ──────────────────
// New is green, Changed yellow, Taken off red: the row is tinted and its tag
// says which. What a changed row said before is crossed out just before
// what it says now (OldValue); a row taken off stays, crossed out.

export type ChangeMark = 'New' | 'Changed' | 'Taken off'

/** A marked row's tint. */
export const MARK_ROW: Record<ChangeMark, string> = { New: 'bg-green-50', Changed: 'bg-yellow-50', 'Taken off': 'bg-red-50' }
/** A marked card's tint and border. */
export const MARK_CARD: Record<ChangeMark, string> = { New: 'border-green-200 bg-green-50', Changed: 'border-amber-200 bg-yellow-50', 'Taken off': 'border-red-200 bg-red-50' }
const MARK_TAG: Record<ChangeMark, string> = { New: 'bg-green-100 text-green-800', Changed: 'bg-amber-100 text-amber-800', 'Taken off': 'bg-red-100 text-red-800' }

export function MarkTag({ mark }: { mark: ChangeMark }) {
  return (
    <span data-mark-tag={mark} className={`shrink-0 rounded-full px-2.5 py-0.5 text-[0.78125rem] font-extrabold ${MARK_TAG[mark]}`}>
      {mark}
    </span>
  )
}

export function ChangedTag() {
  return <MarkTag mark="Changed" />
}

/** What it said before, crossed out, then what it says now. */
export function OldValue({ was, now }: { was: ReactNode; now: ReactNode }) {
  return (
    <>
      <del className="font-semibold text-slate-400">{was}</del> {now}
    </>
  )
}

/** A row, closed: its heading, what it says now, and a ›. */
export function EditorRowCard({
  title,
  summary,
  changed = false,
  check,
  tags,
  leading,
  aside,
  onOpen,
  testId,
  opens,
}: {
  title: ReactNode
  summary?: ReactNode
  changed?: boolean
  /** What a drafted place asks of an admin here, and what wasn't found. */
  check?: { ask?: string; missing?: string } | null
  /** Changed, Needed: after the text. */
  tags?: ReactNode
  /** The listing's picture, on its name row. */
  leading?: ReactNode
  /** On the right, for an admin: what checks the row. */
  aside?: ReactNode
  onOpen: () => void
  testId: string
  /** Where it opens, for tests; nothing on screen says (the user, Oct 11). */
  opens: 'here' | 'screen'
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      data-testid={testId}
      data-opens={opens}
      className={`flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-2xl border px-4 py-2.5 text-left ${changed ? MARK_CARD.Changed : check?.ask ? 'border-amber-400 bg-white' : 'border-slate-200 bg-white'}`}
      data-ask={check?.ask ? true : undefined}
    >
      {leading}
      <span className="min-w-0 flex-1">
        <span className="block text-[1rem] font-extrabold text-slate-900">{title}</span>
        {summary && <span className="mt-0.5 line-clamp-2 block text-[0.875rem] leading-snug text-muted">{summary}</span>}
        {check?.missing && <span className="mt-0.5 block text-[0.875rem] leading-snug text-slate-500">{check.missing}</span>}
        {check?.ask && <span className="mt-0.5 block text-[0.875rem] font-semibold leading-snug text-amber-800">{check.ask}</span>}
      </span>
      {tags}
      {aside}
      <ChevronRightIcon className="h-4 w-4 shrink-0 text-slate-400" />
    </button>
  )
}

/** A short row, open where it is: its fields inside its card, Done under
 *  them. Its heading closes it too. With `source` (admin's listing) the card
 *  holds its fields and, under a thin line, the one saying where they come
 *  from (board L2, Nov 25); a solid Done under the card, as on the row's
 *  own screen. */
export function EditorOpenCard({
  title,
  tags,
  onClose,
  onRemove,
  removeLabel = 'Remove',
  children,
  cardRef,
  testId,
  source,
  onDone,
  finishing = false,
  doneHidden = false,
}: {
  title: ReactNode
  tags?: ReactNode
  onClose: () => void
  /** Done, where it does more than close (saves a source field first). */
  onDone?: () => void
  finishing?: boolean
  /** No Done while a field in it has its own Done and Cancel (one Done
   *  at a time, the user, Nov 28). */
  doneHidden?: boolean
  /** A row opened from "Not on the listing yet": "Remove Kosher", a link
   *  under Done (Nov 25: beside it, it read as a second main button, and
   *  "Remove" alone as removing the place), takes what was put in back out
   *  and closes it. `removeLabel`: its words. */
  onRemove?: () => void
  removeLabel?: string
  children: ReactNode
  cardRef?: Ref<HTMLDivElement>
  testId: string
  source?: { line: ReactNode }
}) {
  const remove = onRemove && (
    <button type="button" onClick={onRemove} className="mx-auto block min-h-11 cursor-pointer px-3 text-[0.9375rem] font-bold text-red-700 hover:underline">
      {removeLabel}
    </button>
  )
  const card = 'space-y-4 rounded-2xl border-[1.5px] border-slate-400 bg-white px-4 pt-2.5 pb-4 shadow-sm'
  const inside = (
    <>
      <button type="button" onClick={onClose} aria-expanded="true" className="flex min-h-11 w-full cursor-pointer items-center gap-3 text-left">
        <span className="min-w-0 flex-1 text-[1rem] font-extrabold text-slate-900">{title}</span>
        {tags}
        <ChevronRightIcon className="h-4 w-4 shrink-0 -rotate-90 text-slate-500" />
      </button>
      {children}
    </>
  )
  if (source) {
    return (
      <div ref={cardRef} data-testid={testId} className="scroll-my-4 space-y-2 pb-2">
        <div className={card}>
          {inside}
          {source.line && <RowSourceFoot>{source.line}</RowSourceFoot>}
        </div>
        {!doneHidden && (
          <button type="button" disabled={finishing} onClick={onDone ?? onClose} className={`${SUBMIT_PILL} mt-2 w-full`}>
            {finishing ? 'Saving…' : 'Done'}
          </button>
        )}
        {remove}
      </div>
    )
  }
  return (
    <div ref={cardRef} data-testid={testId} className={`scroll-my-4 ${card}`}>
      {inside}
      {!doneHidden && (
        <button type="button" disabled={finishing} onClick={onDone ?? onClose} className="h-11 w-full cursor-pointer rounded-full border border-slate-300 bg-white text-[0.9375rem] font-bold text-ink">
          {finishing ? 'Saving…' : 'Done'}
        </button>
      )}
      {remove}
    </div>
  )
}

/** An opened row's source line, small, under a thin line inside its box
 *  (board L2, Nov 25). Nothing at all when there's nothing to say. */
export function RowSourceFoot({ children, sticker }: { children: ReactNode; sticker?: ReactNode }) {
  if (!children && !sticker) return null
  return (
    <div className="flex items-start gap-2 border-t border-slate-200 pt-3" data-testid="row-source-foot">
      {sticker}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

/** "Not on the listing yet": its heading, over its + lines. Plain lines on
 *  the gray, so they don't read as boxes the listing has. */
export function EditorEmptyRows({ children }: { children: ReactNode }) {
  return (
    <div data-testid="editor-empty">
      <p className="pb-1 text-[0.8125rem] font-semibold text-muted">Not on the listing yet</p>
      <ul className="space-y-1">{children}</ul>
    </div>
  )
}

/** A box the listing doesn't have yet, to add. */
export function EditorAddLine({ title, onOpen, testId, opens }: { title: ReactNode; onOpen: () => void; testId: string; opens: 'here' | 'screen' }) {
  return (
    <button type="button" onClick={onOpen} data-testid={testId} data-opens={opens} className="flex min-h-11 w-full cursor-pointer items-center gap-2 text-left text-[0.9375rem] font-bold text-ink">
      <PlusIcon className="h-4 w-4 shrink-0" />
      {title}
    </button>
  )
}

/** After Send. */
export function EditorSent({ message, onDone }: { message: string; onDone: () => void }) {
  return (
    <div className="flex flex-col items-center gap-2.5 py-8 text-center" role="status" data-testid="editor-sent">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50">
        <CheckIcon className="h-8 w-8 text-emerald-700" />
      </span>
      <p className="text-[1.375rem] font-extrabold text-ink">Sent</p>
      <p className="text-[0.96875rem] text-slate-700">{message}</p>
      <button type="button" onClick={onDone} className={`${SUBMIT_PILL} mt-6`}>
        Done
      </button>
    </div>
  )
}
