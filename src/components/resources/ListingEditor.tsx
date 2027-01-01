'use client'

import { useUnsentInSheet } from '@/components/sheetUnsent'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import type { DirectoryResource } from '@/types'
import { PHOTO_FIELD_KEY, fieldIsVisible, hechsherFieldOf, resolveCapabilities, selectValues, type CategoryConfig, type CategoryField } from '@/lib/categories'
import { editorRows, laterWeeksIn, opensInPlace, rowChanged, rowHas, rowIsEmpty, rowSummary, type EditorRow, type EditorValues } from '@/lib/editorRows'
import { sameFieldValue } from '@/lib/listingDiff'
import { fmt } from '@/lib/submissionDiff'
import { isMinyanim, type Minyan } from '@/lib/davening'
import { mergeMinyanimBox, minyanimForBox } from '@/lib/minyanimBox'
import { readSchedules, schedulesKey, weekPostDays } from '@/lib/schedules'
import { isNoMinyan, weekDates, weekPostFor, weekRowsFor, withNoMinyan, withWeekTimes } from '@/lib/thisWeekEdit'
import { useEditWeek } from '@/lib/useEditWeek'
import { minyanWriting, timeText } from '@/lib/minyanText'
import { routes } from '@/lib/routes'
import { listingSlug } from '@/lib/listingSlug'
import { initialsOf } from '@/lib/listingRow'
import { useCommunitySlug, useContributions } from '@/lib/communityContext'
import { usePreviewSend } from '@/lib/previewSend'
import { formatPhone } from '@/lib/validation'
import { scrollingAncestor } from '@/lib/scrollingAncestor'
import CategoryIcon from '@/components/CategoryIcon'
import ImageUploadField from '@/components/ImageUploadField'
import AddressInput from '@/components/intake/AddressInput'
import Honeypot from '@/components/Honeypot'
import TurnstileWidget from '@/components/TurnstileWidget'
import RemovalRequest from './RemovalRequest'
import { DetailFieldInput } from './DetailFieldInput'
import { EruvSayInput } from './EruvStatus'
import { EruvMapInput } from './EruvMapInput'
import ContactsEditor from './ContactsEditor'
import ItemsEditor, { itemLists } from './ItemsEditor'
import MinyanBoxEditor from './MinyanBoxEditor'
import { useListingDraft, type ListingDraft } from './useListingDraft'
import { useListingSubmit, useTurnstileActive, type SendVia } from './useListingSubmit'
import { PlusIcon } from '@/components/icons'
import { ASK_REMOVE_PILL, SUBMIT_PILL } from './submitPill'
import { ChangedTag, EditorAddLine, EditorEmptyRows, EditorOpenCard, EditorRowCard, EditorSent, RowSourceFoot, editorFieldLabel, editorInputClass } from './editorParts'
import { CHOSEN } from '@/lib/chosen'

// ── Suggest an edit, the whole listing (agreed Oct 11, canvas page "editor") ─
// The listing's own boxes, in the listing's order, one row each: its
// heading, what it says now, and a tap to change it (editorRows). A row
// opens that one box, with the editor its own Edit opens (BoxEditor's
// fields, a shul's MinyanBoxEditor), and Done brings you back to the list
// with the row marked Changed. Send counts them. Boxes the listing doesn't
// show yet are one line each under "Not on the listing yet".
//
// The same list adds a place: started from Google, or empty, with what's
// needed marked Needed and Send waiting for it.
//
// One task per screen (the user, Oct 10), so nothing else on the list: no
// email box, no "Reviewed by a moderator" line (the Sent screen says it).
// Under Send, "Ask to remove it", outlined red, opens the removal in place
// of the list (board E6, Dec 6): it's an edit or a removal, never both.

/** A step inside the editor, for the host's header: a row open on its own
 *  screen (or a minyan, a person in one) has a title; a row open where it
 *  is has none, the header keeps its own, and Back closes the row. */
/** `depth`: how many screens in it is (a row 1, a minyan inside it 2), for
 *  a host that gives each its own entry in the history. `path`: which they
 *  are (the row's id, then the minyan's or the person's), for a host that
 *  puts them in the address and asks for them again (`reopen`). `id`: a
 *  minyan's or a person's own, from its field's editor. */
export type EditorStep = { title?: string; back: () => void; depth?: number; path?: string[]; id?: string }

/** A step asked for by the host, from the address: a row by its id, and a
 *  minyan or a person in it by theirs. `n` tells one ask from the next. */
export type StepAsk = { path: readonly string[]; n: number }
/** The same, for a field's own editor: the minyan or person to open, or
 *  none (back on its list). */
export type ChildAsk = { id: string | null; n: number }

/** A step in a box's own Edit, its row and what's open in it as one. */
const BOX_STEP = '#'
function splitBoxStep(step: string | undefined): [string | undefined, string | undefined] {
  if (step === undefined) return [undefined, undefined]
  const at = step.lastIndexOf(BOX_STEP)
  return at < 0 ? [step, undefined] : [step.slice(0, at), step.slice(at + 1)]
}

/** An editor whose host draws its way back (the desktop map's sidebar, in
 *  its search box): one step back, what that step is called, and whether
 *  anything's been changed and not yet sent. */
/** `title`: what the screen is called now ("Edit listing", an open row's
 *  name, "Ask to remove <name>"), for a host that draws the header. */
export type HostedEditor = { back: () => void; label: string; changed: boolean; title: string }

type Props = {
  /** The listing being edited. Omitted, the editor adds a new one, starting
   *  from `draft` (a Google pick, see ListingAdd) or empty. */
  item?: DirectoryResource
  category: CategoryConfig
  /** A draft the host already started (ListingAdd's, filled from Google). */
  draft?: ListingDraft
  /** Adding only: the draft came from a Google pick. */
  fromGoogle?: boolean
  /** Adding only: the category's listings, to say when what's being added
   *  looks like one that's already there. */
  existingListings?: DirectoryResource[]
  /** Leaves the editor: Done after sending. */
  onClose: () => void
  /** Where the foot's button goes when the host wants it outside the
   *  scrolling content (the desktop dialog floats it under the dialog). */
  sendSlot?: HTMLElement | null
  /** Where the title goes: the host's own header row, beside Back. */
  titleSlot?: HTMLElement | null
  /** Where a row open on its own screen puts its rowAside: the host's
   *  header, beside the screen's title, as a row has it beside its own. */
  asideSlot?: HTMLElement | null
  sharedTurnstile?: { token: string; reset: () => void }
  onRemovalOpenChange?: (open: boolean) => void
  /** Whether the Request removal screen is showing, when the host owns it
   *  (the edit bar's Request removal opens it). */
  removalOpen?: boolean
  /** A row opened (or a minyan, a person inside one): its title and the way
   *  back, for the host's header and Back; null on the list. */
  onStep?: (step: EditorStep | null) => void
  /** Opens a step (Back, Forward or a reload onto it, in the admin). */
  reopen?: StepAsk | null
  /** See useListingSubmit. */
  via?: SendVia
  onSent?: (body: unknown) => void
  /** See useListingSubmit. */
  onSubmitted?: () => void
  /** The admin console's Add a place (Places): Send puts it live straight away
   *  (/api/admin/listings, see useListingSubmit), with no challenge, and
   *  closes the editor once it's in, or hands `onAdded` the new listing. */
  adminSubmit?: { token: string; onAdded?: (listing: DirectoryResource) => void }
  /** Just these rows (editorRows ids), open, with Send under them: one
   *  box's own Edit (BoxEditSheet, Oct 15), the listing's other boxes
   *  left out. */
  onlyRows?: readonly string[]
  /** Whether anything's been changed and not yet sent, for a host that
   *  asks before something else takes the editor's place (the desktop map). */
  onHasChanges?: (has: boolean) => void
  /** Values to start from in place of the listing's own: the Dishes page's
   *  Edit starts from what its menu says (Oct 21). */
  preset?: Record<string, unknown>
  /** An admin saving straight to the listing (the Dishes page's Edit): no
   *  challenge, this button, sent this way, and `onSaved` once it's in. */
  adminSave?: { label: string; via: SendVia; onSaved: () => void; beside?: ReactNode }
  /** On the right of a row, for an admin: the job that keeps it. */
  rowAside?: (row: EditorRow) => ReactNode
  /** A closed row's line in place of what the field holds: the answer the
   *  field's source gave (an eruv's Up, its map), for an admin (board H5).
   *  Undefined keeps the usual line. */
  rowValue?: (row: EditorRow) => ReactNode | undefined
  /** A drafted place's own (TodoNewPlace): what a closed row asks or
   *  couldn't find, which keeps it in its place though empty. */
  rowCheck?: (row: EditorRow, empty: boolean) => { ask?: string; missing?: string } | null
  /** In a row, opened, over its fields; `close` closes it. */
  rowNote?: (row: EditorRow, close: () => void) => ReactNode
  /** In a row, opened, above Done: where it's read from. `changed`: the
   *  draft has changed it. */
  rowSource?: (row: EditorRow, changed: boolean) => ReactNode
  /** A row's Done, before it closes: saves what its source field holds
   *  (board N4, Nov 25). False keeps it open, the reason in its line. */
  rowDone?: (row: EditorRow) => Promise<boolean>
  /** A source field is open in the row, with its own Done and Cancel:
   *  the row's Done waits till it closes (the user, Nov 28). */
  rowHolding?: (row: EditorRow) => boolean
  /** An admin's own input for a field, where it has one (an eruv's Status
   *  and Map on Places, whose source the row's line changes). */
  adminInput?: (f: CategoryField, value: unknown, onChange: (v: unknown) => void) => ReactNode
  /** The contact box a row each (editorRows). */
  splitContact?: boolean
  /** editorRows' allSections. */
  allSections?: boolean
  /** Values to put in as if typed, each new object once: Use Google's. */
  patch?: Record<string, unknown>
  /** The row with this field (or 'address', 'phone') opens first: the category editor's preview
   *  beside a field, showing what people adding a place will be asked
   *  (the user, Nov 7: a "+ Denomination" link didn't show it). */
  startOpen?: string
  /** With `onlyRows`: each row in a white card of its own under its title,
   *  and no Send, the host's buttons sending (To do's place screen, boards
   *  R3Site, R2Menu); without it, the whole list with no Send (a new place
   *  on To do, L3NewPlace). `onControl` is told what they need after each render.
   *  `marks`: each field that differs from the listing says so, and what it
   *  was (a change on To do, boards R5Link, E1Times). `onlyFields`: of a
   *  row's fields, just these, and one alone titles its card (R1Women). */
  hosted?: { onControl: (c: EditorControl) => void; marks?: boolean; onlyFields?: readonly string[] }
}

/** What a host's own buttons need from the editor (`hosted`). `edited`:
 *  touched since it opened, a preset included (a change on To do opens
 *  already changed from the listing). */
export type EditorControl = { send: () => Promise<void>; changed: boolean; edited: boolean; sending: boolean; errors: readonly string[] }

type Lookalike = { listing: DirectoryResource; reason: string }

/** The first listing that looks like the one being added, and why: the
 *  same Google place (certain), the same link in one of its link fields
 *  (near-certain), or the same name (likely). Exported for its tests. */
export function findLookalike(
  listings: DirectoryResource[],
  draft: { name: string; placeId: string | null; details: Record<string, unknown> },
  fields: CategoryField[],
): Lookalike | null {
  if (draft.placeId) {
    const hit = listings.find((l) => l.placeId === draft.placeId)
    if (hit) return { listing: hit, reason: 'It’s the same place on Google.' }
  }
  for (const f of fields.filter((x) => x.type === 'url')) {
    const v = draft.details[f.key]
    if (typeof v !== 'string' || !v.trim()) continue
    const hit = listings.find((l) => typeof l[f.key] === 'string' && sameFieldValue('url', l[f.key], v))
    if (hit) return { listing: hit, reason: `It has the same ${f.label.toLowerCase()} link.` }
  }
  const name = draft.name.trim().toLowerCase()
  if (name) {
    const hit = listings.find((l) => l.name.trim().toLowerCase() === name)
    if (hit) return { listing: hit, reason: 'It has the same name.' }
  }
  return null
}

function AlreadyListed({ listing, reason, category }: { listing: DirectoryResource; reason: string; category: CategoryConfig }) {
  const community = useCommunitySlug()
  return (
    <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[0.875rem] text-amber-900">
      <span className="font-semibold">{listing.name} is already in the guide.</span> {reason}{' '}
      <Link href={routes.listing(community, category.id, listingSlug(listing))} className="font-semibold text-primary hover:underline">
        View it
      </Link>{' '}
      to suggest an edit instead, or carry on if this is a different place.
    </div>
  )
}

/** A field with nothing in it, in the shape it's stored in. */
export function clearedValue(f: CategoryField, was: unknown): unknown {
  if (f.type === 'boolean') return false
  if (f.type === 'when' || f.type === 'host') return null
  if (f.type === 'tags' || f.type === 'contacts' || f.type === 'minyanim' || Array.isArray(was)) return []
  return ''
}

/** No answer at all — the server's own test for a required field. */
function isBlank(v: unknown): boolean {
  if (v === undefined || v === null) return true
  if (Array.isArray(v)) return v.length === 0
  return String(v).trim() === ''
}

const inputClass = editorInputClass
const fieldLabel = editorFieldLabel

/** A choice of a few as big buttons ("Meat", "Dairy", "Parve"), the way
 *  the minyan editor's days are: one replaces the other for a single
 *  choice, several can be on for a multi-choice. */
export function ChoiceButtons({ field, value, onChange, labelHidden = false }: { field: CategoryField; value: unknown; onChange: (v: unknown) => void; labelHidden?: boolean }) {
  const chosen = selectValues(value)
  const known = new Set((field.options ?? []).map((o) => o.value))
  const options = [...(field.options ?? []), ...chosen.filter((v) => !known.has(v)).map((v) => ({ value: v, label: v }))]
  function pick(v: string) {
    const on = chosen.includes(v)
    if (field.multiSelect) onChange(on ? chosen.filter((x) => x !== v) : [...chosen, v])
    else onChange(on ? '' : v)
  }
  return (
    <div>
      {!labelHidden && <p className={fieldLabel}>{field.label}</p>}
      <div className="flex flex-wrap gap-2" role="group" aria-label={field.label}>
        {options.map((o) => {
          const on = chosen.includes(o.value)
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              onClick={() => pick(o.value)}
              // Picked, filled blue with a tick, as a picked filter is
              // (FilterChip; the user, Nov 9: "align that with blue of
              // filter select").
              className={`flex h-10 cursor-pointer items-center gap-1 rounded-full border-[1.5px] text-[0.90625rem] font-bold ${on ? `border-ink ${CHOSEN} pl-3 pr-4` : 'border-slate-300 bg-white px-4 text-slate-600'}`}
            >
              {on && (
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              )}
              {o.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** A few choices are buttons; a long list, or one that takes "Other", the
 *  ordinary picker. */
export const asButtons = (f: CategoryField) => f.type === 'select' && !f.allowOther && (f.options?.length ?? 0) > 0 && (f.options?.length ?? 0) <= 6

const article = (word: string) => (/^[aeiou]/i.test(word) ? 'an' : 'a')

const noMinyanText = (r: EditorRow) => `No minyan ${r.id === 'minyans:next_week' ? 'next week' : r.id === 'minyans:this_week' ? 'this week' : 'that week'}`

export default function ListingEditor({
  item: itemProp,
  category,
  draft: draftProp,
  fromGoogle = false,
  existingListings,
  onClose,
  sendSlot,
  titleSlot,
  asideSlot,
  sharedTurnstile,
  onRemovalOpenChange,
  removalOpen: removalOpenProp,
  onStep,
  reopen,
  via,
  onSent,
  onSubmitted,
  adminSubmit,
  onlyRows,
  onHasChanges,
  preset,
  adminSave,
  rowAside,
  rowDone,
  rowHolding,
  adminInput,
  rowSource,
  rowValue,
  rowCheck,
  rowNote,
  splitContact,
  allSections,
  patch,
  startOpen,
  hosted,
}: Props) {
  // Hooks first: the editor returns early further down.
  const contributions = useContributions()
  // Adding: a blank listing stands in for `item`, so the reads below don't
  // each need a guard; `creating` switches off what only makes sense for an
  // edit (Changed marks).
  const creating = !itemProp
  const item: DirectoryResource = itemProp ?? { id: '', category: category.id, name: '', anchorId: 'all', distance: 0, address: '' }
  const ownDraft = useListingDraft(category, itemProp)
  const draft = draftProp ?? ownDraft
  const { hasAddress, hasPhone, details, setDetail } = draft
  // What a time is marked New or Changed against: the listing, or, for a
  // place not on the guide yet, what it came with.
  const [cameWith] = useState(details)
  const before: Record<string, unknown> = itemProp ?? cameWith
  // A preset goes in once, as if typed (as BoxEditor's).
  const [presetDone, setPresetDone] = useState(false)
  const [patched, setPatched] = useState<Record<string, unknown> | undefined>(undefined)
  const typeIn = (values: Record<string, unknown>) => {
    // The phone is the listing's own, not a detail (a website's, Oct 22).
    for (const [k, v] of Object.entries(values)) {
      if (k === 'phone') draft.setPhone(formatPhone(typeof v === 'string' ? v : ''))
      // A new place a list has, added from Kosher certification (Oct 22).
      else if (k === 'name' || k === 'address') (k === 'name' ? draft.setName : draft.setAddress)(typeof v === 'string' ? v : '')
      else setDetail(k, v)
    }
  }
  if (!presetDone && preset) {
    setPresetDone(true)
    typeIn(preset)
  }
  if (patch && patch !== patched) {
    setPatched(patch)
    typeIn(patch)
  }
  const { ownTurnstileRef, setOwnTurnstileToken, ...sender } = useListingSubmit({
    mode: creating ? 'create' : 'edit',
    existing: itemProp,
    sharedTurnstile,
    via: adminSave?.via ?? via,
    onSent: adminSave ? () => adminSave.onSaved() : onSent,
    onSubmitted,
    adminSubmit,
    onAdminSubmitted: (body) => {
      const added = (body as { listing?: DirectoryResource } | null)?.listing
      if (adminSubmit?.onAdded && added) adminSubmit.onAdded(added)
      else onClose()
    },
  })
  // The category editor's Preview (previewSend.tsx): Send puts the listing
  // in the preview's list instead of sending it, and the address box
  // doesn't call Google.
  const preview = usePreviewSend()
  const turnstileActive = useTurnstileActive()
  // Nothing goes out from the admin console's two uses, so no challenge.
  const challenged = !adminSubmit && !adminSave && !preview
  const verifying = challenged && sender.verifying
  const [openId, setOpenId] = useState<string | null>(null)
  // The row last opened from "Not on the listing yet" (see `stays`).
  const [openedEmpty, setOpenedEmpty] = useState<string | null>(null)
  // What it held when opened, for its Remove (the user, Nov 25: a field
  // opened just to look was hard to take off again).
  const openedWith = useRef<{ details: Record<string, unknown>; address: string; phone: string } | null>(null)
  // A step inside a row (a minyan, a person): its title and Back, and
  // which field it belongs to, so the row shows only that one.
  const [child, setChild] = useState<(EditorStep & { key: string; row?: string }) | null>(null)
  const [revealed, setRevealed] = useState<Record<string, boolean>>({})
  const [removalOpenState, setRemovalOpenState] = useState(false)
  const removalControlled = removalOpenProp !== undefined
  const removalOpen = removalOpenProp ?? removalOpenState

  const values: EditorValues = { name: draft.name, address: hasAddress ? draft.address : '', phone: hasPhone ? draft.phone : '', details }
  // A shul's "This week's schedule" row (thisWeekEdit.ts), and for an admin
  // next week's too, a place not on the guide yet included: a found shul's
  // dated times are often all it has. One box's own Edit has them only if
  // it's that box.
  const thisWeek = useEditWeek((!creating || !!rowSource || !!adminSave) && category.detailFields.some((f) => f.type === 'minyanim') && (!onlyRows || onlyRows.some((id) => id === 'minyans:this_week' || id === 'minyans:next_week')))
  const rows = editorRows(category, details, { week: thisWeek?.week, nextWeek: adminSave ? thisWeek?.next : null, laterWeeks: laterWeeksIn(onlyRows), splitContact, allSections })
  // Once, on the first render that has its row.
  const [startTaken, setStartTaken] = useState(false)
  if (startOpen && !startTaken) {
    // The address or phone: its own row, or the contact row it's part of.
    const first =
      rows.find((r) => r.fields.some((f) => f.key === startOpen)) ??
      (startOpen === 'address' || startOpen === 'phone' ? rows.find((r) => rowHas(r, startOpen)) : undefined)
    if (first) {
      setStartTaken(true)
      setOpenId(first.id)
    }
  }
  // A step the host asks for, once its row is there (a week's rows load
  // after the rest).
  const [childAsk, setChildAsk] = useState<(ChildAsk & { row: string; key: string | undefined }) | null>(null)
  const [askTaken, setAskTaken] = useState<number | null>(null)
  if (reopen && reopen.n !== askTaken) {
    // A box's own Edit: the row and what's in it are one step (see stepPath).
    const [first, inBox] = splitBoxStep(reopen.path[0])
    const want = first ?? null
    const wanted = want === null ? null : rows.find((r) => r.id === want)
    if (want === null || wanted) {
      setAskTaken(reopen.n)
      // A box's own Edit has its rows open already.
      if (!onlyRows?.includes(want ?? '')) setOpenId(want)
      const key = wanted?.fields.find((f) => f.type === 'contacts' || f.type === 'minyanim')?.key
      if (want) setChildAsk({ row: want, key, id: inBox ?? reopen.path[1] ?? null, n: reopen.n })
      // A box's own Edit stays open with its rows: what's open in one is
      // closed by asking it to, as closing a row would have.
      else setChildAsk(child ? { row: child.row ?? openId ?? '', key: child.key, id: null, n: reopen.n } : null)
    }
  }
  const childAskFor = (rowId: string | null, key: string) => (childAsk && childAsk.key === key && (rowId === null || childAsk.row === rowId) ? childAsk : null)
  const row = rows.find((r) => r.id === openId) ?? null
  // A box's own Edit: its rows, in the listing's order.
  const boxRows = onlyRows ? rows.filter((r) => onlyRows.includes(r.id)) : null
  /** A row's fields narrowed to `hosted.onlyFields`, when it has any of them. */
  const narrowed = (r: EditorRow, fs: CategoryField[]) => {
    const keep = hosted?.onlyFields
    if (!keep || (r.kind !== 'fields' && r.kind !== 'audience')) return fs
    const kept = fs.filter((f) => keep.includes(f.key))
    return kept.length > 0 ? kept : fs
  }
  /** Its one field, when narrowing left one of several: it titles the card. */
  const loneField = (r: EditorRow) => {
    const fs = narrowed(r, r.fields)
    return fs.length === 1 && fs.length < r.fields.length ? fs[0] : null
  }
  const rowTitle = (r: EditorRow) => {
    if (r.kind === 'name') return draft.name.trim() || 'Name'
    const f = loneField(r)
    // "Women’s Notes" titles it as "Women’s notes".
    return f ? f.label.replace(/ (\S+)/g, (_, w: string) => ` ${w.toLowerCase()}`) : r.title
  }

  // ── What the host's header shows ──────────────────────────────────────
  // A short row opens where it is, inside its own card; a row holding a
  // list (the dishes, a week of hours, the minyanim) on its own screen
  // (agreed Oct 11, canvas page "editorlook").
  const inPlace = row !== null && opensInPlace(row)
  const closeRow = () => {
    setOpenId(null)
    setOpenedEmpty(null)
  }
  // Done: the row's source field saved first, when there is one.
  const [finishing, setFinishing] = useState(false)
  async function finishRow(r: EditorRow) {
    if (rowDone) {
      setFinishing(true)
      const ok = await rowDone(r).catch(() => false)
      setFinishing(false)
      if (!ok) return
    }
    closeRow()
  }
  const step: EditorStep | null = removalOpen ? null : (child ?? (row ? (inPlace ? { back: closeRow } : { title: rowTitle(row), back: closeRow }) : null))
  // The host asks for Back through a function that stays the same, so
  // the latest step's own Back is kept in a ref, set after each render.
  const stepBack = useRef<() => void>(() => {})
  useLayoutEffect(() => {
    stepBack.current = step?.back ?? (() => {})
  })
  const stepTitle = step?.title ?? null
  const stepKey = step === null ? null : (stepTitle ?? `in-place:${openId}`)
  const stepDepth = step === null ? 0 : child ? 1 + (child.depth ?? 1) : 1
  // Which it is: the row, then the minyan or person in it (a box's own
  // Edit has no row open, but the step is still in one).
  const childRow = child ? (child.row ?? openId ?? rows.find((r) => r.fields.some((f) => f.key === child.key))?.id ?? null) : null
  // In a box's own Edit the row is open all along, so it's no step of its
  // own: an entry for it would show the same screen as the one behind.
  const stepPath =
    step === null ? '' : child ? (childRow === null ? '' : onlyRows?.includes(childRow) ? `${childRow}${BOX_STEP}${child.id ?? 'open'}` : [childRow, child.id ?? 'open'].join('\n')) : (openId ?? '')
  useEffect(() => {
    onStep?.(stepKey === null ? null : { title: stepTitle ?? undefined, back: () => stepBack.current(), depth: stepDepth, path: stepPath ? stepPath.split('\n') : [] })
  }, [stepKey, stepTitle, stepDepth, stepPath, onStep])
  // The open card into view, the rows around it where they were.
  const openCard = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (inPlace) openCard.current?.scrollIntoView?.({ block: 'nearest' })
  }, [inPlace, openId])
  // A row's own screen swaps out the list inside the same scroll region,
  // which kept its offset: opened from low in the list, Main dishes
  // started at its last dish, "Add a dish" out of sight. It starts at its
  // top; back on the list, the row it came from is in view. Before paint,
  // so the wrong offset never shows.
  const rootRef = useRef<HTMLDivElement>(null)
  const cameFrom = useRef<string | null>(null)
  const screenOpen = row !== null && !inPlace
  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root) return
    if (screenOpen) {
      cameFrom.current = openId
      const region = scrollingAncestor(root)
      if (region) region.scrollTop = 0
      else if (root.getBoundingClientRect().top < 0) root.scrollIntoView?.({ block: 'start' })
    } else if (cameFrom.current) {
      // A filled row, or its line under "Not on the listing yet".
      const ids = [`editor-row-${cameFrom.current}`, `editor-add-${cameFrom.current}`]
      cameFrom.current = null
      const rowButton = [...root.querySelectorAll<HTMLElement>('[data-opens]')].find((el) => ids.includes(el.dataset.testid ?? ''))
      rowButton?.scrollIntoView?.({ block: 'nearest' })
    }
  }, [screenOpen, openId])
  useEffect(() => () => onStep?.(null), [onStep])
  // Each field's own way to report its step, the same function every time.
  const stepFor = useMemo(
    () => Object.fromEntries(category.detailFields.map((f) => [f.key, (s: EditorStep | null) => setChild(s ? { ...s, key: f.key } : null)])),
    [category.detailFields],
  )
  // The same, for a field in a given row: a shul's minyanim are in a row
  // per box, two of them open at once in a box's own Edit.
  // (A Map kept for the component's life, filled as rows ask: the same
  // function for a row's field every render, so its effect doesn't rerun.)
  const [stepForRows] = useState(() => new Map<string, (s: EditorStep | null) => void>())
  const stepForRow = (rowId: string, key: string) => {
    const at = `${rowId}\n${key}`
    let report = stepForRows.get(at)
    if (!report) {
      report = (s: EditorStep | null) => setChild(s ? { ...s, key, row: rowId } : null)
      stepForRows.set(at, report)
    }
    return report
  }

  // ── A shul's minyanim: ids for the rows stored without one ────────────
  // The box editor opens a minyan by its id. Given once, by position, to
  // the stored rows and to the draft's while it still has them unchanged.
  const [ids] = useState(() => {
    const f = category.detailFields.find((x) => x.type === 'minyanim')
    const n = f && isMinyanim(itemProp?.[f.key]) ? (itemProp![f.key] as Minyan[]).length : 0
    return Array.from({ length: n }, () => crypto.randomUUID())
  })
  const withIds = (list: Minyan[]) => list.map((m, i) => (m.id || !ids[i] ? m : { ...m, id: ids[i] }))
  const storedMinyanim = (key: string) => withIds(isMinyanim(before[key]) ? (before[key] as Minyan[]) : [])
  const draftMinyanim = (key: string) => withIds(isMinyanim(details[key]) ? (details[key] as Minyan[]) : [])

  // Only an edit counts: an empty Add has nothing of anyone's to lose.
  const hasChanges = !creating && !sender.done && rows.some((r) => rowChanged(r, item, values))
  useEffect(() => {
    onHasChanges?.(hasChanges)
  }, [hasChanges, onHasChanges])
  // In a phone's sheet: it asks before a stray tap closes it over these.
  useUnsentInSheet(hasChanges && !sender.submitting)
  // Adding: what a listing can't go without, the same rules the server
  // applies (resourceStore's validateSubmission), so Send is never on for
  // something that would be refused.
  const visible = (f: CategoryField) => fieldIsVisible(f, details)
  const requiredMissing = creating ? category.detailFields.filter((f) => f.required && visible(f) && isBlank(details[f.key])) : []
  const missing = creating
    ? [!draft.name.trim() && 'Name', hasAddress && !draft.address.trim() && 'Address', ...requiredMissing.map((f) => f.label)].filter((x): x is string => !!x)
    : []
  // A host's own buttons send what's changed, as Send would; a new place
  // (L3NewPlace) once nothing it needs is missing.
  const opened = useRef<string | null>(null)
  const valuesKey = hosted ? JSON.stringify(values) : ''
  useLayoutEffect(() => {
    if (!hosted) return
    opened.current ??= valuesKey
    const ready = creating ? missing.length === 0 : hasChanges
    hosted.onControl({
      send: async () => {
        if (!ready || sender.submitting) return
        sender.setErrors([])
        await sender.submit(draft.buildSubmission())
      },
      changed: ready,
      edited: valuesKey !== opened.current,
      sending: sender.submitting,
      errors: sender.errors,
    })
  })

  // ── Sent ──────────────────────────────────────────────────────────────
  // A host's own buttons say what happened next.
  if (sender.done && !hosted) {
    return <EditorSent message={sender.doneKind === 'removal' ? 'An admin checks a removal before anything changes.' : 'An admin checks it, usually within a day.'} onDone={onClose} />
  }

  // ── What's changed, and what's still needed ───────────────────────────
  const changed = new Set(creating ? [] : rows.filter((r) => rowChanged(r, item, values)).map((r) => r.id))

  // A field a change on To do changed (`hosted.marks`): Changed by its
  // label, and what the listing said under it, crossed out (R5Link, T3c). A long one's own
  // editor marks it (a minyan, a dish); a note marks its new words.
  const marks = !!hosted?.marks && !creating
  function marked(type: CategoryField['type'] | 'name' | 'address' | 'phone', was: unknown, now: unknown, field?: CategoryField): { was: string | null; old?: boolean } | null {
    if (!marks || sameFieldValue(type, was, now)) return null
    if (type === 'textarea' || type === 'contacts' || type === 'minyanim' || type === 'mapLine') return { was: null }
    const before = field ? fmt(was, field) : String(was ?? '').trim() || '—'
    // A link as it's read: "keystone-k.org" (R5Link).
    const shown = type === 'url' ? before.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') : before
    return before === '—' ? { was: 'Wasn’t on the listing' } : { was: shown, old: true }
  }
  const markedLabel = (text: string, htmlFor: string | undefined, m: { was: string | null } | null) => (
    <div className="mb-1.5 flex items-center gap-2">
      <label htmlFor={htmlFor} className={`${fieldLabel} mb-0`}>
        {text}
      </label>
      {m && <ChangedTag />}
    </div>
  )
  const wasLine = (m: { was: string | null; old?: boolean } | null) =>
    m?.was && (m.old ? <del className="mt-1 block whitespace-pre-line text-[0.84375rem] text-slate-400">{m.was}</del> : <p className="mt-1 whitespace-pre-line text-[0.84375rem] text-muted">{m.was}</p>)
  /** The field whose label the row's title says (a one-field row). */
  const titleField = (r: EditorRow): CategoryField | null => {
    const only = r.fields.filter(visible)
    const same = (a?: string) => !!a && a.trim().toLowerCase() === r.title.trim().toLowerCase()
    return r.kind === 'fields' && only.length === 1 && (same(only[0].label) || same(only[0].shortLabel)) ? only[0] : null
  }

  const needed = (r: EditorRow) =>
    creating &&
    ((r.kind === 'name' && !draft.name.trim()) || (rowHas(r, 'address') && hasAddress && !draft.address.trim()) || r.fields.some((f) => requiredMissing.includes(f)))
  const nothingToSend = creating ? missing.length > 0 : changed.size === 0

  async function send() {
    if (nothingToSend || sender.submitting || verifying) return
    sender.setErrors([])
    await sender.submit(draft.buildSubmission())
  }

  const sendLabel = sender.submitting
    ? 'Sending…'
    : nothingToSend
      ? creating
        ? `Still needed: ${missing.join(', ')}`
        : 'No changes yet'
      : verifying
        ? 'Verifying…'
        : creating
          ? adminSave
            ? adminSave.label
            : adminSubmit
              ? 'Add listing'
              : 'Send'
          : adminSave
            ? adminSave.label
            : `Send ${changed.size} change${changed.size === 1 ? '' : 's'}`
  const foot = (button: ReactNode) => (sendSlot ? !removalOpen && createPortal(button, sendSlot) : button)
  const errors = sender.errors.length > 0 && (
    <ul className="list-inside list-disc space-y-0.5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
      {sender.errors.map((err, i) => (
        <li key={i}>{err}</li>
      ))}
    </ul>
  )

  const canRequestRemoval = !creating && contributions.report && resolveCapabilities(category.capabilities).report
  const setRemovalOpen = (open: boolean) => {
    setRemovalOpenState(open)
    onRemovalOpenChange?.(open)
  }

  const title = <h2 className="truncate font-semibold text-slate-900">{removalOpen ? `Ask to remove ${item.name}` : (stepTitle ?? (creating ? '' : 'Edit listing'))}</h2>
  const photo = String(details[PHOTO_FIELD_KEY] ?? '').trim()

  // ── The list ──────────────────────────────────────────────────────────
  // Each row its own white card (Oct 11, canvas page "editorlook"): flat on
  // the page's gray, the rows read as more of the listing rather than
  // things to tap. The same › on every row, whatever it opens.
  const tags = (r: EditorRow) => (
    <>
      {changed.has(r.id) && <ChangedTag />}
      {needed(r) && <span className="shrink-0 rounded-full bg-red-100 px-2.5 py-0.5 text-[0.78125rem] font-extrabold text-red-700">Needed</span>}
    </>
  )
  // A short row, open: its fields inside its card, Done under them. Its
  // heading closes it too.
  const openInPlace = (r: EditorRow) => (
    <EditorOpenCard
      cardRef={openCard}
      testId={`editor-open-${r.id}`}
      title={rowTitle(r)}
      tags={
        <>
          {tags(r)}
          {rowAside?.(r)}
        </>
      }
      onClose={closeRow}
      onDone={() => void finishRow(r)}
      finishing={finishing}
      doneHidden={!!rowHolding?.(r)}
      onRemove={r.id === stays ? () => removeRow(r) : removable(r) && !rowIsEmpty(r, values) ? () => clearRow(r) : undefined}
      removeLabel={`Remove ${rowTitle(r)}`}
      source={rowSource ? { line: rowSource(r, changed.has(r.id)) } : undefined}>
      {rowNote?.(r, closeRow)}
      {rowBody(r)}
    </EditorOpenCard>
  )
  // A row opened from "Not on the listing yet" stays there while it's open
  // (the user, Nov 25: picking a Store Type jumped the card up the list
  // under their finger). Done puts it where it now belongs.
  const stays = inPlace && openId === openedEmpty ? openId : null
  // A row whose every field waits on another answer has nothing to fill
  // in yet ("+ Delivery" opened empty until Store Type is Scheduled
  // Deliveries, Nov 25): it isn't offered until that answer is given.
  const waiting = (r: EditorRow) =>
    r.kind === 'fields' && !r.part && !rowHas(r, 'address') && !rowHas(r, 'phone') && r.fields.length > 0 && !r.fields.some(visible)
  // Remove: the row back as it was when its + line was opened, and closed.
  function removeRow(r: EditorRow) {
    const was = openedWith.current
    if (was) {
      for (const f of r.fields) setDetail(f.key, was.details[f.key])
      if (rowHas(r, 'address')) draft.setAddress(was.address)
      if (rowHas(r, 'phone')) draft.setPhone(was.phone)
    }
    closeRow()
  }
  // Remove on a row that has something (the user, Nov 25: "why don't the
  // other boxes have remove?"): it empties the row, which goes under "Not
  // on the listing yet" once closed. Never the name, the address or a
  // field the category requires.
  // Where an eruv's status is read from isn't a visitor's to take off: they
  // say Up or Down (board G2).
  const removable = (r: EditorRow) => r.kind !== 'name' && !rowHas(r, 'address') && !r.fields.some((f) => f.required || ((f.type === 'eruvStatus' || f.type === 'mapLine') && !creating && !adminSubmit && !adminSave))
  function clearRow(r: EditorRow) {
    for (const f of r.fields) setDetail(f.key, clearedValue(f, details[f.key]))
    if (rowHas(r, 'phone')) draft.setPhone('')
    closeRow()
  }
  const checkOf = (r: EditorRow) => rowCheck?.(r, rowIsEmpty(r, values)) ?? null
  const filled = rows.filter((r) => r.id !== stays && (!rowIsEmpty(r, values) || needed(r) || !!checkOf(r)))
  const empty = rows.filter((r) => r.id === stays || (rowIsEmpty(r, values) && !needed(r) && !waiting(r) && !checkOf(r)))
  const listScreen = (
    <div className="space-y-4" data-testid="editor-list">
      {creating && fromGoogle && !adminSubmit && <p className="-mt-1 text-[0.875rem] text-muted">Filled in from Google</p>}
      {adminSubmit && <p className="-mt-1 text-[0.875rem] text-muted">Goes live as soon as you add it, with no review.</p>}
      {creating && existingListings && <Lookalike existing={existingListings} draft={draft} category={category} />}
      <ul className="space-y-2">
        {filled.map((r) => {
          if (inPlace && r.id === openId) return <li key={r.id}>{openInPlace(r)}</li>
          const isChanged = changed.has(r.id)
          const summary = (isChanged ? undefined : rowValue?.(r)) ?? (r.kind === 'name' ? rowSummary(r, values, timeText) : rowSummary(r, values, timeText) || (needed(r) ? 'Not added yet' : ''))
          return (
            <li key={r.id}>
              <EditorRowCard
                onOpen={() => {
                  setOpenedEmpty(null)
                  setOpenId(r.id)
                }}
                testId={`editor-row-${r.id}`}
                opens={opensInPlace(r) ? 'here' : 'screen'}
                changed={isChanged}
                check={checkOf(r)}
                leading={
                  r.kind === 'name' && (
                    <CategoryIcon
                      icon={category.icon}
                      categoryId={category.id}
                      iconImageUrl={photo || undefined}
                      initials={draft.name.trim() ? initialsOf(draft.name) : undefined}
                      color="#94a3b8"
                      className="h-11 w-11 shrink-0 text-lg"
                      sizePx={44}
                    />
                  )
                }
                title={rowTitle(r)}
                summary={summary}
                tags={tags(r)}
                aside={rowAside?.(r)}
              />
            </li>
          )
        })}
      </ul>
      {empty.length > 0 && (
        <EditorEmptyRows>
          {empty.map((r) => (
            <li key={r.id}>
              {inPlace && r.id === openId ? (
                openInPlace(r)
              ) : (
                <EditorAddLine
                  onOpen={() => {
                    openedWith.current = { details, address: draft.address, phone: draft.phone }
                    setOpenedEmpty(r.id)
                    setOpenId(r.id)
                  }}
                  testId={`editor-add-${r.id}`} opens={opensInPlace(r) ? 'here' : 'screen'} title={r.title} />
              )}
            </li>
          ))}
        </EditorEmptyRows>
      )}
      {errors}
      {/* A host's own buttons send it (a new place on To do). */}
      {!hosted &&
        foot(
          adminSave?.beside ? (
            <div className="flex items-center gap-2.5">
              <button type="button" onClick={send} disabled={nothingToSend || sender.submitting || verifying} className={`${SUBMIT_PILL} min-w-0 flex-1`}>
                {sendLabel}
              </button>
              {adminSave.beside}
            </div>
          ) : (
            <button type="button" onClick={send} disabled={nothingToSend || sender.submitting || verifying} className={SUBMIT_PILL}>
              {sendLabel}
            </button>
          ),
        )}
      {/* The last thing in the form, never in a host's foot with Send: a
          rare thing to ask, and beside Send in a phone sheet's foot the two
          took a third of the screen (Dec 29). */}
      {!hosted && canRequestRemoval && !adminSave && (
        <button type="button" onClick={() => setRemovalOpen(true)} className={ASK_REMOVE_PILL} data-testid="ask-to-remove">
          Ask to remove it
        </button>
      )}
    </div>
  )

  // ── One row ───────────────────────────────────────────────────────────
  // Declarations, not consts: the list above opens a short row in place,
  // so it calls these before they're reached.
  function fieldInput(f: CategoryField, label?: string, labelHidden = false) {
    // A note's new words are marked in it instead (R1Women).
    const m = f.type === 'contacts' || f.type === 'textarea' ? null : marked(f.type, item[f.key], details[f.key], f)
    if (m) {
      return (
        <div key={f.key}>
          {!labelHidden && markedLabel(`${label ?? f.label}${f.required ? ' *' : ''}`, undefined, m)}
          {plainInput(f, label, true)}
          {wasLine(m)}
        </div>
      )
    }
    return plainInput(f, label, labelHidden)
  }

  function plainInput(f: CategoryField, label?: string, labelHidden = false) {
    const own = adminInput?.(f, details[f.key], (v) => setDetail(f.key, v))
    if (own) return <div key={f.key}>{own}</div>
    return f.type === 'contacts' ? (
      <ContactsEditor key={f.key} field={f} value={details[f.key]} onChange={(v) => setDetail(f.key, v)} onStep={stepFor[f.key]} reopen={childAskFor(null, f.key)} place={item.name || draft.name} was={marks ? item[f.key] : undefined} />
    ) : f.type === 'eruvStatus' && !creating && !adminSubmit && !adminSave ? (
      <EruvSayInput key={f.key} itemId={item.id} label={label ?? f.label} labelHidden={labelHidden} initial={item[f.key]} value={details[f.key]} onChange={(v) => setDetail(f.key, v)} />
    ) : f.type === 'mapLine' && !creating && !adminSubmit && !adminSave ? (
      <EruvMapInput key={f.key} itemId={item.id} name={item.name} initial={item[f.key]} value={details[f.key]} onChange={(v) => setDetail(f.key, v)} />
    ) : asButtons(f) ? (
      <ChoiceButtons key={f.key} field={f} value={details[f.key]} onChange={(v) => setDetail(f.key, v)} labelHidden={labelHidden} />
    ) : (
      <DetailFieldInput
        key={f.key}
        field={f}
        labelOverride={label}
        labelHidden={labelHidden}
        value={details[f.key]}
        onChange={(v) => setDetail(f.key, v)}
        marksFrom={marks && f.type === 'textarea' && !sameFieldValue(f.type, item[f.key], details[f.key]) ? String(item[f.key] ?? '') : undefined}
      />
    )
  }

  function rowBody(r: EditorRow): ReactNode {
    const shown = allSections && r.kind === 'audience' ? r.fields : r.fields.filter(visible)
    // A minyan or a person open: just that.
    const only = child ? shown.filter((f) => f.key === child.key) : narrowed(r, shown)
    const lone = loneField(r)
    if (r.kind === 'name') {
      return (
        <>
          <div>
            {markedLabel('Name', 'edit-name', marked('name', item.name, draft.name))}
            <input id="edit-name" value={draft.name} onChange={(e) => draft.setName(e.target.value)} autoFocus={creating && !draft.name} className={inputClass} />
            {wasLine(marked('name', item.name, draft.name))}
          </div>
          {shown.map((f) =>
            f.type === 'image' ? (
              <div key={f.key}>
                <p className={fieldLabel}>{f.label}</p>
                <ImageUploadField value={photo} onChange={(v) => setDetail(f.key, v)} uploadUrl="/api/submissions/photo" challenge shape="circle" showRepositionHint={false} collapseUrlInput />
              </div>
            ) : (
              fieldInput(f)
            ),
          )}
        </>
      )
    }
    if (r.kind === 'contact') {
      return (
        <>
          {hasAddress && rowHas(r, 'address') && (
            <div>
              {markedLabel('Address', 'edit-address', marked('address', item.address, draft.address))}
              <AddressInput
                id="edit-address"
                value={draft.address}
                onChange={draft.setAddress}
                onCoords={draft.setCoords}
                onPlaceSelect={draft.handlePlaceSelect}
                disableAutocomplete={!!preview}
                placeholder={draft.syncEligible ? 'Search by business name or address…' : 'Start typing an address…'}
              />
              {wasLine(marked('address', item.address, draft.address))}
            </div>
          )}
          {hasPhone && rowHas(r, 'phone') && (
            <div>
              {markedLabel('Phone', 'edit-phone', marked('phone', item.phone, draft.phone))}
              <input id="edit-phone" type="tel" value={draft.phone} onChange={(e) => draft.setPhone(formatPhone(e.target.value))} placeholder="(555) 555-0100" className={inputClass} />
              {wasLine(marked('phone', item.phone, draft.phone))}
            </div>
          )}
          {shown.map((f) => fieldInput(f))}
        </>
      )
    }
    if (r.kind === 'items') {
      const f = r.fields[0]
      const now = itemLists(details, f.key)
      return (
        <>
          <ItemsEditor
            field={f}
            original={itemLists(item as Record<string, unknown>, f.key)}
            always={now.always}
            sometimes={now.sometimes}
            onChange={(next) => {
              setDetail(f.key, next.always)
              setDetail(`${f.key}_sometimes`, next.sometimes)
            }}
          />
        </>
      )
    }
    if (r.kind === 'minyans' && r.week && thisWeek) {
      // The times the guide has dated in the week, never the usual ones; a
      // new week only once it has one (withWeekTimes).
      const f = r.fields[0]
      const sk = schedulesKey(f.key)
      const week = r.week
      const post = weekPostFor(readSchedules(details[sk]), week)
      return (
        <MinyanBoxEditor
          original={weekRowsFor(readSchedules(before[sk]), week)}
          initial={weekRowsFor(readSchedules(details[sk]), week)}
          box="this_week"
          boxTitle={r.title}
          heading={weekDates(week)}
          empty={isNoMinyan(post) ? noMinyanText(r) : undefined}
          place={item.name || draft.name}
          writing={minyanWriting}
          dayChoices={weekPostDays(week)}
          onStep={stepForRow(r.id, f.key)}
          reopen={childAskFor(r.id, f.key)}
          off={f.minyanOff}
          onChange={(list) => setDetail(sk, withWeekTimes(readSchedules(details[sk]), readSchedules(item[sk]), week, list, { id: crypto.randomUUID(), now: new Date().toISOString() }))}
          send={() => null}
        />
      )
    }
    if (r.kind === 'minyans') {
      const f = r.fields[0]
      const all = draftMinyanim(f.key)
      return (
        <MinyanBoxEditor
          original={minyanimForBox(storedMinyanim(f.key), r.box!)}
          initial={minyanimForBox(all, r.box!)}
          box={r.box!}
          boxTitle={r.title}
          place={item.name || draft.name}
          nameShown={!!hosted}
          writing={minyanWriting}
          onStep={stepForRow(r.id, f.key)}
          reopen={childAskFor(r.id, f.key)}
          off={f.minyanOff}
          onChange={(list) => setDetail(f.key, mergeMinyanimBox(all, r.box!, list))}
          send={() => null}
        />
      )
    }
    if (r.kind === 'audience') {
      // The section's hours and note, written or not; anything else (a
      // phone, an email) once it's there, or once someone adds it.
      const always = (f: CategoryField) => f.type === 'hours' || f.type === 'textarea'
      const has = (f: CategoryField) => String(details[f.key] ?? '').trim() !== '' || (item[f.key] !== undefined && String(item[f.key]).trim() !== '')
      const on = only.filter((f) => always(f) || has(f) || revealed[f.key])
      const off = only.filter((f) => !on.includes(f))
      return (
        <>
          {on.map((f) => fieldInput(f, f.shortLabel, f === lone))}
          {off.length > 0 && (
            <div className="flex flex-wrap gap-x-5">
              {off.map((f) => {
                const word = (f.shortLabel ?? f.label).toLowerCase()
                return (
                  <button key={f.key} type="button" onClick={() => setRevealed((x) => ({ ...x, [f.key]: true }))} className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 text-[0.9375rem] font-bold text-ink">
                    <PlusIcon className="h-4 w-4" />
                    Add {article(word)} {word}
                  </button>
                )
              })}
            </div>
          )}
        </>
      )
    }
    // A row of one field whose label is the row's own title ("Hours",
    // "Denomination") says it once, in the title (the user, Oct 11).
    const same = (a?: string) => !!a && a.trim().toLowerCase() === r.title.trim().toLowerCase()
    return <>{only.map((f) => fieldInput(f, undefined, f === lone || (only.length === 1 && (same(f.label) || same(f.shortLabel)))))}</>
  }

  // A row holding a list, open on its own screen, in the same white card.
  const rowScreen = row && !inPlace ? (
    <div className="space-y-4" data-testid={`editor-open-${row.id}`}>
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
        {!child && rowNote?.(row, closeRow)}
        {rowBody(row)}
        {/* Where it's kept from, small, under a thin line in the same box
            (board L2, Nov 25); the sticker beside it, as the screen's
            heading is the row's title. */}
        {!child && rowSource && <RowSourceFoot sticker={asideSlot === undefined ? rowAside?.(row) : null}>{rowSource(row, changed.has(row.id))}</RowSourceFoot>}
      </div>
      {!child &&
        foot(
          <div className="space-y-1">
            {!rowHolding?.(row) && (
              <button type="button" disabled={finishing} onClick={() => void finishRow(row)} className={SUBMIT_PILL}>
                {finishing ? 'Saving…' : 'Done'}
              </button>
            )}
            {noMinyanLink(row)}
          </div>,
        )}
    </div>
  ) : null

  // Under a week's Done, the rare case, quietly (the user, Oct 23): the
  // week set to none, and back to the list, where its row says so.
  function noMinyanLink(r: EditorRow): ReactNode {
    if (!r.week) return null
    const sk = schedulesKey(r.fields[0].key)
    if (isNoMinyan(weekPostFor(readSchedules(details[sk]), r.week))) return null
    return (
      <button
        type="button"
        onClick={() => {
          setDetail(sk, withNoMinyan(readSchedules(details[sk]), r.week!, { id: crypto.randomUUID(), now: new Date().toISOString() }))
          setOpenId(null)
        }}
        className="min-h-11 w-full cursor-pointer text-center text-[0.9375rem] font-bold text-ink hover:underline"
      >
        {noMinyanText(r)}
      </button>
    )
  }

  // One box's rows, open, and Send: what its Edit opens. A row's own step
  // (a minyan, a person) shows just that, without Send, as on the list.
  const boxScreen = boxRows && hosted ? (
    <div className="space-y-3" data-testid="editor-box">
      {boxRows.map((r) => (
        <section key={r.id} aria-label={rowTitle(r)} className="space-y-3 rounded-[14px] border border-slate-200 bg-white p-4" data-testid={`editor-open-${r.id}`}>
          {!child && (
            <h2 className="m-0 flex items-center gap-2 text-[1.0625rem] font-bold text-slate-900">
              {rowTitle(r)}
              {/* A one-field row says its field in the title: Changed goes there. */}
              {(() => {
                const f = loneField(r) ?? titleField(r)
                return f && f.type !== 'textarea' && marked(f.type, item[f.key], details[f.key], f) && <ChangedTag />
              })()}
            </h2>
          )}
          {rowBody(r)}
        </section>
      ))}
      {errors}
    </div>
  ) : boxRows ? (
    <div className="space-y-4" data-testid="editor-box">
      {boxRows.map((r) => (
        <div key={r.id} className="space-y-4" data-testid={`editor-open-${r.id}`}>
          {boxRows.length > 1 && !child && <h3 className="text-[0.9375rem] font-extrabold text-slate-900">{rowTitle(r)}</h3>}
          {rowBody(r)}
        </div>
      ))}
      {!child && (
        <>
          {errors}
          {foot(
            <button type="button" onClick={send} disabled={nothingToSend || sender.submitting || verifying} className={SUBMIT_PILL}>
              {sendLabel}
            </button>,
          )}
        </>
      )}
    </div>
  ) : null

  return (
    // Room under the last thing in the form where Send is pinned in a
    // host's foot, so "Ask to remove it" never sits flush against it.
    <div ref={rootRef} className={`space-y-4 ${sendSlot ? 'pb-6' : ''}`}>
      {challenged && <Honeypot value={sender.honeypot} onChange={sender.setHoneypot} />}
      {titleSlot && (!creating || stepTitle || removalOpen) && createPortal(title, titleSlot)}
      {asideSlot && rowScreen && !child && !removalOpen && rowAside && row && createPortal(rowAside(row), asideSlot)}
      {!titleSlot && !creating && !onStep && <div className="text-base">{title}</div>}
      <div className={removalOpen ? 'hidden' : ''}>{boxScreen ?? rowScreen ?? listScreen}</div>
      {/* In place of the list, from its Ask to remove it. */}
      {canRequestRemoval && removalOpen && (
        <div>
          <RemovalRequest
            listing={{ id: item.id, name: item.name }}
            turnstileToken={sender.turnstileToken}
            canSubmit={!turnstileActive || !!sender.turnstileToken}
            resetTurnstile={sender.resetTurnstile}
            honeypot={sender.honeypot}
            hechsher={!!hechsherFieldOf(category)}
            onCancel={removalControlled ? undefined : () => setRemovalOpen(false)}
            onDone={sender.markRemovalDone}
            submitSlot={sendSlot}
          />
        </div>
      )}
      {/* One challenge for Send and a removal request, kept mounted across
          the screens so a pending challenge isn't lost. */}
      {challenged && !sharedTurnstile && <TurnstileWidget ref={ownTurnstileRef} onVerify={setOwnTurnstileToken} />}
    </div>
  )
}

function Lookalike({ existing, draft, category }: { existing: DirectoryResource[]; draft: ListingDraft; category: CategoryConfig }) {
  const hit = findLookalike(existing, { name: draft.name, placeId: draft.placeId, details: draft.details }, category.detailFields)
  return hit ? <AlreadyListed listing={hit.listing} reason={hit.reason} category={category} /> : null
}
