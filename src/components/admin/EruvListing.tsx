'use client'

import { useState, type ReactNode } from 'react'
import IconAction from './IconAction'
import { statusPill } from '@/lib/eruvJob'
import type { AdminPlace } from '@/lib/adminPlaces'
import type { AdminEruv } from '@/lib/eruvStore'
import { adminBase } from '@/lib/adminNav'
import { useCommunitySlug } from '@/lib/communityContext'
import { useSetScreenHeader } from '@/lib/headerVisibility'
import { useStepsInAddress } from './useStepsInAddress'
import { useAdminApi } from './useAdminApi'
import type { CategoryConfig } from '@/lib/categories'
import { sourceKind, sourceProblem, type WatchPurpose } from '@/lib/watchPurposes'
import { EditorAddLine, EditorEmptyRows, EditorOpenCard, EditorRowCard, editorFieldLabel, editorInputClass } from '@/components/resources/editorParts'
import { SignUpLine } from './SignUpLine'
import { SUBMIT_PILL } from '@/components/resources/submitPill'
import { AdminBack } from './AdminUI'
import { Pill } from './JobBoxes'
import { eruvSources, type RowSource } from './listingSource'
import { ArchiveBin, ArchivedPlace, RowJob, SourceWords } from './PlaceListing'
import { useSourceFields, type FieldSpec } from './useSourceFields'
import { useWeekEmails } from './useWeekEmails'
import type { EditorRow } from '@/lib/editorRows'
import { sourceActions, type Attempt } from './sourceActions'
import type { Jobs } from './useWatchJobs'
import { shortUrl } from './watchText'
import EruvMapPreview from './EruvMapPreview'
import { partNames } from '@/lib/eruvLine'
import { ownEruvFields, readEruvDetails, withEruvFields } from '@/lib/eruvFields'
import { ownWords } from '@/lib/eruvSuggestion'
import { DetailFieldInput } from '@/components/resources/DetailFieldInput'

// An eruv as Places opens it (boards PlacesEruv4, EruvListing6, EruvStatus5,
// Nov 1), the same rows as any listing: each names the job that keeps it, and
// opened, says where it's read from. Its Map row also holds what only an
// eruv has: which parts of its map show, and whether its markers do (moved
// here from the Eruv page on Nov 9, when that page stopped listing eruvim).
// Its line colour is no longer an admin's: a too-pale one is darkened by
// itself (eruvLine.ts).
//
// After them, a row for each field an admin made on the Eruv page (Nov 9,
// eruvFields.ts), kept in the eruv's `details`.

const LINE_LINK = 'cursor-pointer font-semibold text-primary hover:underline disabled:opacity-60'

type Draft = { name: string; covers: string; hotline: string; alertsUrl: string; website: string }
type RowId = 'name' | 'status' | 'map' | 'hotline' | 'alertsUrl' | 'website' | `own-${string}`
type AddEruvRow = RowId
const draftOf = (e: AdminEruv): Draft => ({ name: e.name, covers: e.covers ?? '', hotline: e.hotline ?? '', alertsUrl: e.alertsUrl ?? '', website: e.website ?? '' })

export default function EruvListing({
  place,
  eruv,
  category,
  token,
  jobs,
  reload,
  now,
  onClose,
  onSaved,
  backLabel = 'Back',
}: {
  place: AdminPlace
  eruv: AdminEruv
  category: CategoryConfig | undefined
  token: string
  jobs: Jobs
  reload: () => Promise<void>
  now: number
  onClose: () => void
  onSaved: () => void
  backLabel?: string
}) {
  const api = useAdminApi(token)
  const [draft, setDraft] = useState<Draft>(() => draftOf(eruv))
  const [details, setDetails] = useState<Record<string, unknown>>(() => ({ ...eruv.details }))
  const [leaveOut, setLeaveOut] = useState<string[]>(eruv.lineLeaveOut)
  const [hideMarks, setHideMarks] = useState(eruv.lineHidePoints)
  const [openRow, setOpenRow] = useState<RowId | null>(null)
  const [busy, setBusy] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  // The address its emails would come to, and a sender waiting to be
  // linked: said on its Status row (Read from's job, item 95).
  const [emails, reloadEmails] = useWeekEmails(api, true)
  // A row's source given or changed in the row itself, saved by its Done
  // (board N4, as a place's rows; Nov 28 for an eruv).
  const fields = useSourceFields({ account: emails.loaded ? emails.account : null })

  const post = <T,>(path: string, body: Record<string, unknown>) => api.post<T>(path, body)
  const save = (edit: Record<string, unknown>) => post('/api/admin/eruvim', { action: 'save', id: eruv.id, edit })
  const actions = sourceActions(eruv.id, post)
  const sources = eruvSources(eruv.id, jobs, now)

  const title = place.name
  const back = openRow ? () => setOpenRow(null) : onClose
  useSetScreenHeader(true, title, back)
  // An open row has an address and an entry: Back closes it, Forward and a
  // reload open it again.
  useStepsInAddress('row', openRow ? [openRow] : [], ([row]) => setOpenRow((row as RowId | undefined) ?? null))

  if (!eruv.active) {
    return (
      <div className="flex flex-col gap-3">
        <AdminBack back={{ label: backLabel, onClick: onClose }} title={place.name} />
        <ArchivedPlace
          place={place}
          category={category}
          token={token}
          onDone={onSaved}
          send={{
            restore: async () => void (await save({ active: true })),
            remove: async () => void (await post('/api/admin/eruvim', { action: 'remove', id: eruv.id })),
          }}
        />
      </div>
    )
  }

  const was = draftOf(eruv)
  const textChanges = (Object.keys(draft) as (keyof Draft)[]).filter((k) => draft[k].trim() !== was[k].trim())
  const sameNames = (a: string[], b: string[]) => a.length === b.length && a.every((n) => b.includes(n))
  const mapChanges = {
    ...(!sameNames(leaveOut, eruv.lineLeaveOut) && { lineLeaveOut: leaveOut }),
    ...(hideMarks !== eruv.lineHidePoints && { lineHidePoints: hideMarks }),
  }
  // The Eruv page's own fields, each as it would be saved.
  const own = category ? ownEruvFields(withEruvFields(category).detailFields) : []
  const kept = (key: string) => readEruvDetails({ [key]: details[key] })?.[key] ?? null
  const ownChanges = own.filter((f) => ownWords(f, eruv.details?.[f.key]) !== ownWords(f, kept(f.key))).map((f) => `own-${f.key}` as const)
  const changes = [...textChanges, ...Object.keys(mapChanges), ...ownChanges]
  const changedRow = (id: RowId) => (id === 'name' ? changes.includes('name') || changes.includes('covers') : id === 'map' ? Object.keys(mapChanges).length > 0 : (changes as string[]).includes(id))

  async function update() {
    setBusy(true)
    setError(null)
    try {
      const nextDetails = { ...eruv.details }
      for (const f of own) {
        const v = kept(f.key)
        if (v === null) delete nextDetails[f.key]
        else nextDetails[f.key] = v
      }
      await save({ ...Object.fromEntries(textChanges.map((k) => [k, draft[k].trim()])), ...mapChanges, ...(ownChanges.length > 0 && { details: nextDetails }) })
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save that.')
      setBusy(false)
    }
  }

  async function archive() {
    setBusy(true)
    setError(null)
    try {
      await save({ active: false })
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not archive it.')
      setBusy(false)
    }
  }

  /** A line's own act (Remove, Read again); the page says if it failed. */
  async function lineAct(act: () => Promise<{ failed: boolean } | void>) {
    setBusy(true)
    setError(null)
    try {
      const result = await act()
      if (result?.failed) setError('Couldn’t read that page')
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not do that.')
    } finally {
      setBusy(false)
    }
  }

  const control = (words: string, onClick: () => void) => (
    <button type="button" onClick={onClick} className={LINE_LINK}>
      {words}
    </button>
  )
  /** A row as the source fields know it. */
  const rowOf = (id: RowId, title: string): EditorRow => ({ id, title, kind: 'fields', fields: [] })
  /** The fields a source line opens, by which control opens them; each reads
   *  the eruv again once it's tried. Its status can come from an email too. */
  function fieldSpecs(id: RowId, source: RowSource | null | undefined): Partial<Record<'change' | 'start' | 'add', FieldSpec>> {
    if (!source) return {}
    const { line } = source
    const emails = id === 'status'
    const placeholder = emails ? 'A page’s link or an email' : 'A page’s link'
    const then = (run: Attempt): Attempt => async (url) => {
      const result = await run(url)
      await Promise.all([reload(), reloadEmails()])
      return result
    }
    const c = line.change
    const s = line.start
    const a = line.add
    return {
      ...(c && {
        change: {
          key: 'change',
          value: c.value,
          placeholder,
          emails,
          attempt: then(async (url) => {
            await actions.change(c.act, url)
            return { failed: false }
          }),
        },
      }),
      ...(s && { start: { key: 'start', value: s.value, placeholder, emails, attempt: then(actions.startReading(s.again, s.value)) } }),
      ...(a && {
        add: {
          key: 'add',
          value: '',
          placeholder,
          emails,
          attempt: then(async (url) => {
            if ('kind' in a.run) await actions.change(a.run, url)
            else await actions.addSource(a.run, url)
            return { failed: false }
          }),
        },
      }),
    }
  }
  function lineOf(id: RowId, title: string, source: RowSource | null | undefined): ReactNode {
    if (!source) return null
    const { line } = source
    const row = rowOf(id, title)
    const specs = fieldSpecs(id, source)
    const controls: ReactNode[] = []
    // Change opens its field under the line; Remove beside it, and Read
    // again once removed (the user, Nov 28).
    if (specs.change && !fields.isOpen(row, 'change')) controls.push(<IconAction key="edit" kind="edit" of={title} onClick={() => fields.reveal(row, specs.change!)} />)
    const stop = line.change?.stop
    if (stop) controls.push(<IconAction key="remove" kind="remove" of={title} onClick={() => void lineAct(() => actions.stopSource(stop))} />)
    const start = specs.start
    if (start) {
      controls.push(control('Read again', () => void lineAct(() => start.attempt(start.value))))
      if (!fields.isOpen(row, 'start')) controls.push(<IconAction key="edit" kind="edit" of={title} onClick={() => fields.reveal(row, start)} />)
    }
    if (specs.add && !fields.isOpen(row, 'add')) controls.push(control(id === 'status' ? 'Add a page or an email' : 'Add a page', () => fields.reveal(row, specs.add!)))
    // Editing it, the line loses its buttons, as a kosher list's row does.
    return (
      <div className="space-y-1.5">
        <SourceWords line={line} controls={fields.holds(row) ? [] : controls} />
        {specs.change && fields.field(row, specs.change)}
        {specs.start && fields.field(row, specs.start)}
        {specs.add && fields.field(row, specs.add)}
        {id === 'status' && !eruv.statusEmail && emailLine(!!specs.add)}
      </div>
    )
  }

  /** No email gives its status: a sender waiting to be linked, or, while
   *  nothing gives it at all, the address to sign up with. */
  function emailLine(nothing: boolean): ReactNode {
    if (!emails.loaded) return null
    const { waiting, account } = emails
    if (waiting) {
      // The sender is the eruv's from now on: its emails are read for its status.
      const link = () =>
        void lineAct(async () => {
          await save({ statusEmail: waiting.sender })
          await post('/api/admin/watches', { action: 'remove', id: waiting.id })
          await reloadEmails()
        })
      return <SourceWords line={{ text: `An email from ${waiting.sender} came in` }} controls={[control('Link it', link)]} />
    }
    return nothing && account ? <SignUpLine account={account} /> : null
  }

  const pill = statusPill(eruv, new Date(now), jobs.eruvim?.timezone ?? 'America/New_York')
  const input = (key: keyof Draft, label: string, long = false) => (
    <div>
      <label htmlFor={`eruv-${key}`} className={editorFieldLabel}>
        {label}
      </label>
      {long ? (
        <textarea id={`eruv-${key}`} rows={3} value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} className={`${editorInputClass} h-auto py-2.5`} />
      ) : (
        <input id={`eruv-${key}`} type="text" value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} className={editorInputClass} />
      )}
    </div>
  )

  // Which parts of its map show (by name: Center City's borders, Elkins
  // Park's driving directions) and whether its markers do (Lower Merion's
  // crossings, yes; the shuls Northeast pins, no). Ticked is shown.
  // A marker is a part too (Lower Merion's old reroute alerts), but not while
  // its markers are hidden.
  const names = eruv.rawLine ? (hideMarks ? partNames({ lines: eruv.rawLine.lines }) : partNames(eruv.rawLine)) : []
  const mapBody: ReactNode = eruv.rawLine ? (
    <>
      <EruvMapPreview file={eruv.rawLine} leaveOut={leaveOut} hideMarks={hideMarks} />
      {eruv.lineMissing.length > 0 && (
        <p className="m-0 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900" data-testid="eruv-line-missing">
          No longer in its map: {eruv.lineMissing.map((n) => `“${n}”`).join(', ')}
        </p>
      )}
      {names.length > 1 && (
        <fieldset className="m-0 border-0 p-0">
          <legend className={editorFieldLabel}>Parts shown</legend>
          <div className="mt-1 flex flex-col gap-1.5">
            {names.map((n) => (
              <label key={n} className="flex items-center gap-2 text-[0.9375rem] text-slate-800">
                <input type="checkbox" checked={!leaveOut.includes(n)} onChange={(e) => setLeaveOut(e.target.checked ? leaveOut.filter((x) => x !== n) : [...leaveOut, n])} />
                {n}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {eruv.rawLine.marks?.length ? (
        <label className="flex items-center gap-2 text-[0.9375rem] text-slate-800">
          <input type="checkbox" checked={!hideMarks} onChange={(e) => setHideMarks(!e.target.checked)} />
          Its markers
        </label>
      ) : null}
    </>
  ) : null

  const rows: { id: RowId; title: string; summary: string; source: RowSource | null; body: ReactNode }[] = [
    { id: 'name', title: draft.name.trim() || 'Name', summary: draft.covers.trim(), source: null, body: <>{input('name', 'Name')}{input('covers', 'What it covers', true)}</> },
    {
      id: 'status',
      title: 'Status',
      summary: eruv.status ? pill.text : '',
      source: sources.status,
      body: (
        <>
          {eruv.status && (
            <div className="flex flex-col items-start gap-1.5">
              <Pill tone={pill.tone}>{pill.text}</Pill>
              {eruv.statusWords && <p className="m-0 text-sm text-slate-700">{eruv.statusWords}</p>}
            </div>
          )}
          {eruv.statusUrl && (
            <label className="flex items-center gap-2 text-[0.8125rem] text-slate-700">
              <input
                type="checkbox"
                checked={eruv.statusDated}
                onChange={(e) => {
                  const on = e.target.checked
                  void save({ statusDated: on }).then(reload)
                }}
              />
              Its page dates each week’s post
            </label>
          )}
        </>
      ),
    },
    { id: 'map', title: 'Map', summary: eruv.lineUrl ? (eruv.lineError ? 'As last read' : 'On the map') : 'None', source: sources.map, body: mapBody },
    { id: 'hotline', title: 'Hotline', summary: draft.hotline.trim() || 'None', source: sources.details, body: input('hotline', 'Hotline') },
    { id: 'alertsUrl', title: 'Alerts', summary: draft.alertsUrl.trim() ? shortUrl(draft.alertsUrl.trim()) : 'None', source: sources.details, body: input('alertsUrl', 'Alerts') },
    { id: 'website', title: 'Website', summary: draft.website.trim() ? shortUrl(draft.website.trim()) : 'None', source: sources.website, body: input('website', 'Website') },
    ...own.map((f) => ({
      id: `own-${f.key}` as const,
      title: f.label,
      summary: ownWords(f, kept(f.key)) || 'None',
      source: null,
      body: <DetailFieldInput field={f} labelHidden value={details[f.key]} onChange={(v) => setDetails({ ...details, [f.key]: v })} />,
    })),
  ]

  return (
    <div className="flex flex-col gap-4">
      <AdminBack back={{ label: openRow ? 'Back' : backLabel, onClick: back }} title={title} />
      <div className="space-y-4" data-testid="editor-list">
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id}>
              {openRow === r.id ? (
                <EditorOpenCard
                  testId={`editor-open-${r.id}`}
                  title={r.title}
                  tags={r.source ? <RowJob source={r.source} /> : null}
                  onClose={() => setOpenRow(null)}
                  // Done saves a source typed in its field first.
                  onDone={() => {
                    setFinishing(true)
                    void fields.done(rowOf(r.id, r.title)).then((ok) => {
                      setFinishing(false)
                      if (ok) setOpenRow(null)
                    })
                  }}
                  finishing={finishing}
                  doneHidden={fields.holds(rowOf(r.id, r.title))}
                  source={{ line: lineOf(r.id, r.title, r.source) }}
                >
                  {r.body}
                </EditorOpenCard>
              ) : (
                <EditorRowCard onOpen={() => setOpenRow(r.id)} testId={`editor-row-${r.id}`} opens="here" changed={changedRow(r.id)} title={r.title} summary={r.summary} aside={r.source ? <RowJob source={r.source} /> : null} />
              )}
            </li>
          ))}
        </ul>
        {error && <p className="m-0 rounded-md border border-red-200 bg-red-50 p-2.5 text-sm text-red-700">{error}</p>}
        <div className="flex items-center gap-2.5">
          <button type="button" disabled={busy || changes.length === 0} onClick={() => void update()} className={`${SUBMIT_PILL} min-w-0 flex-1`}>
            {changes.length === 0 ? 'No changes yet' : 'Update the listing'}
          </button>
          {!confirming && <ArchiveBin onClick={() => setConfirming(true)} />}
        </div>
        {confirming && (
          <div className="flex flex-col gap-2 rounded-lg border border-red-200 bg-red-50 p-3">
            <p className="m-0 text-sm text-red-800">Take {place.name} off the site? It stays under Archived.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => void archive()} className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-red-600 bg-red-600 px-4 text-sm font-semibold text-white disabled:opacity-60">
                {busy ? 'Archiving…' : 'Archive it'}
              </button>
              <button type="button" disabled={busy} onClick={() => setConfirming(false)} className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-900 disabled:opacity-60">
                Leave it
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

type StatusRead =
  | { state: 'reading' | 'failed' | 'no-gmail' }
  | { state: 'done'; words: string; on?: string }
  | { state: 'no-email'; account: string | null }
  | { state: 'unclear'; on: string }

/** Add a place, an eruv (boards AddEruv12, EruvStatusField12, AddEruvFilled12):
 *  the same Add screen, with no Google step. What's given goes on as it's added.
 *  After its own rows, one for each field an admin made on the Eruv page
 *  (`category`), as Places has once it's added (Nov 9). */
export function AddEruv({ token, category, onBack, onAdded }: { token: string; category?: CategoryConfig; onBack: () => void; onAdded: () => Promise<void> | void }) {
  const community = useCommunitySlug()
  const api = useAdminApi(token)
  const [draft, setDraft] = useState({ name: '', covers: '', status: '', map: '', hotline: '', alertsUrl: '', website: '' })
  const [details, setDetails] = useState<Record<string, unknown>>({})
  /** The open row, when it was opened from the empty ones. */
  const [openedEmpty, setOpenedEmpty] = useState<string | null>(null)
  const own = category ? ownEruvFields(withEruvFields(category).detailFields) : []
  const kept = readEruvDetails(Object.fromEntries(own.map((f) => [f.key, details[f.key]]))) ?? {}
  const [openRow, setOpenRow] = useState<AddEruvRow | null>(null)
  // Its status page or map, given in the row itself and kept by its Done
  // (board N4, as Add a place's rows; Nov 28 for an eruv).
  const fields = useSourceFields()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [statusRead, setStatusRead] = useState<StatusRead | null>(null)
  const title = 'Add a place'
  const back = openRow ? () => setOpenRow(null) : onBack
  useSetScreenHeader(true, title, back)
  // An open row has an address and an entry: Back closes it, Forward and a
  // reload open it again.
  useStepsInAddress('row', openRow ? [openRow] : [], ([row]) => setOpenRow((row as AddEruvRow | undefined) ?? null))
  const rowOf = (key: string): EditorRow => ({ id: key, title: key, kind: 'fields', fields: [] })
  const [finishing, setFinishing] = useState(false)
  /** The field a row's Change or Add opens: what's given goes on the draft,
   *  and is read when it's added. Its status can be an email too. */
  const specFor = (key: 'status' | 'map'): FieldSpec => ({
    key,
    value: draft[key],
    placeholder: key === 'status' ? 'A page’s link or an email' : 'A page’s link',
    emails: key === 'status',
    attempt: async (url) => {
      const problem = sourceProblem((key === 'status' ? 'eruv' : 'hours') as WatchPurpose, url)
      if (problem) throw new Error(problem)
      setDraft((d) => ({ ...d, [key]: url }))
      if (key === 'status') setStatusRead(null)
      return { failed: false }
    },
  })
  const reveal = (key: 'status' | 'map') => () => fields.reveal(rowOf(key), specFor(key))

  const post = <T,>(body: Record<string, unknown>) => api.post<T>('/api/admin/eruvim', body, 'Could not add it.')

  /** Read now (EruvRead13, EruvEmailNow14): what its page or its latest email
   *  says, and nothing's saved. */
  async function readStatusNow() {
    const email = sourceKind(draft.status) === 'email'
    setStatusRead({ state: 'reading' })
    const reply = await api
      .post<{ state?: string; status?: string; words?: string | null; on?: string; account?: string | null }>('/api/admin/read-now', { slot: email ? 'eruv-email' : 'eruv', url: draft.status.trim() }, 'Could not read that.')
      .catch(() => null)
    const says = reply?.words || (reply?.status === 'up' ? 'Up' : 'Down')
    if (reply?.state === 'done') setStatusRead({ state: 'done', words: says })
    else if (reply?.state === 'found') setStatusRead({ state: 'done', words: says, on: reply.on })
    else if (reply?.state === 'no-email') setStatusRead({ state: 'no-email', account: reply.account ?? null })
    else if (reply?.state === 'no-gmail') setStatusRead({ state: 'no-gmail' })
    else if (reply?.state === 'no-times') setStatusRead({ state: 'unclear', on: reply.on ?? '' })
    else setStatusRead({ state: 'failed' })
  }

  async function add() {
    setBusy(true)
    setError(null)
    try {
      const { eruv } = await post<{ eruv: AdminEruv }>({ action: 'add', name: draft.name.trim() })
      const statusAt = draft.status.trim() ? (sourceKind(draft.status) === 'email' ? { statusEmail: draft.status.trim() } : { statusUrl: draft.status.trim() }) : {}
      const edit = {
        ...statusAt,
        ...(draft.map.trim() ? { lineUrl: draft.map.trim() } : {}),
        ...Object.fromEntries((['covers', 'hotline', 'alertsUrl', 'website'] as const).filter((k) => draft[k].trim()).map((k) => [k, draft[k].trim()])),
        ...(Object.keys(kept).length > 0 && { details: kept }),
      }
      if (Object.keys(edit).length) await post({ action: 'save', id: eruv.id, edit })
      // A page or a map is read as it's added.
      if ('statusUrl' in statusAt || draft.map.trim()) await post({ action: 'check', id: eruv.id })
      await onAdded()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add it.')
      setBusy(false)
    }
  }

  const given = (v: string, key: 'status' | 'map', none: string) => {
    const link = (words: string, onClick: () => void) => (
      <button type="button" onClick={onClick} className={LINE_LINK}>
        {words}
      </button>
    )
    return {
      word: v.trim() ? 'Read when it’s added' : '',
      job: v.trim() ? (sourceKind(v) === 'email' ? 'Email' : 'Website') : 'Nothing',
      none,
      line: v.trim() ? <SourceWords line={{ text: shortUrl(v.trim()) }} controls={fields.isOpen(rowOf(key), key) ? [] : [<IconAction key="edit" kind="edit" onClick={reveal(key)} />]} /> : <SourceWords line={{ text: 'Nothing reads this' }} controls={fields.isOpen(rowOf(key), key) ? [] : [link(key === 'status' ? 'Add a page or an email' : 'Add a page', reveal(key))]} />,
    }
  }
  const input = (key: 'name' | 'covers' | 'hotline' | 'alertsUrl' | 'website', label: string, long = false) => (
    <div>
      <label htmlFor={`eruv-new-${key}`} className={editorFieldLabel}>
        {label}
      </label>
      {long ? (
        <textarea id={`eruv-new-${key}`} rows={3} value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} className={`${editorInputClass} h-auto py-2.5`} />
      ) : (
        <input id={`eruv-new-${key}`} autoFocus={key === 'name' && !draft.name} type="text" value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} className={editorInputClass} />
      )}
    </div>
  )
  const status = given(draft.status, 'status', 'No status yet')
  if (draft.status.trim()) {
    const source = draft.status.trim()
    const email = sourceKind(source) === 'email'
    const page = email ? source : shortUrl(source)
    const change = fields.isOpen(rowOf('status'), 'status') ? [] : [<IconAction key="edit" kind="edit" onClick={reveal('status')} />]
    const idle = <SourceWords line={{ text: page }} controls={change.length ? [<IconAction key="read" kind="read" onClick={() => void readStatusNow()} />, ...change] : []} />
    if (statusRead?.state === 'done') status.word = statusRead.words
    const r = statusRead
    status.line =
      r?.state === 'reading' ? (
        <SourceWords line={{ text: email ? 'Looking for its latest email…' : `Reading ${page}…` }} />
      ) : r?.state === 'done' ? (
        <SourceWords line={{ text: page, when: r.on ?? 'just now' }} controls={change} />
      ) : r?.state === 'no-email' ? (
        <>
          <SourceWords line={{ text: `No emails from ${source} yet` }} controls={change} />
          <SignUpLine account={r.account} />
        </>
      ) : r?.state === 'unclear' ? (
        <SourceWords line={{ text: `${source}’s ${r.on} email didn’t say` }} controls={change} />
      ) : r?.state === 'no-gmail' ? (
        <>
          <SourceWords line={{ text: 'The guide’s Gmail isn’t set up' }} controls={[<a key="gmail" href={`${adminBase(community)}/team/email`} target="_blank" rel="noopener noreferrer" className={LINE_LINK}>Set it up</a>]} />
          <SourceWords line={{ text: page, when: 'within the hour' }} controls={change} />
        </>
      ) : r?.state === 'failed' ? (
        <>
          <SourceWords line={{ text: email ? 'Couldn’t look for its email' : 'Couldn’t read that page', red: true }} />
          {idle}
        </>
      ) : (
        idle
      )
  }
  const map = given(draft.map, 'map', 'No map yet')
  const read = (job: string, line: ReactNode) => ({ source: { job, amber: job === 'Nothing' }, line })
  const websiteRead = draft.website.trim() ? read('Website', <SourceWords line={{ text: 'Its website' }} />) : read('Nothing', <SourceWords line={{ text: 'Nothing reads this' }} />)
  const rows: { id: AddEruvRow; title: string; summary: string; filled: boolean; source?: { job: string; amber: boolean }; line?: ReactNode; body: ReactNode }[] = [
    { id: 'name', title: draft.name.trim() || 'Name', summary: draft.covers.trim(), filled: true, body: <>{input('name', 'Name')}{input('covers', 'What it covers', true)}</> },
    { id: 'status', title: 'Status', summary: status.word, filled: !!draft.status.trim(), ...read(status.job, <>{status.line}{fields.field(rowOf('status'), specFor('status'))}</>), body: <p className="m-0 text-[0.9375rem] text-slate-500">{status.none}</p> },
    { id: 'map', title: 'Map', summary: map.word, filled: !!draft.map.trim(), ...read(map.job, <>{map.line}{fields.field(rowOf('map'), specFor('map'))}</>), body: <p className="m-0 text-[0.9375rem] text-slate-500">{map.none}</p> },
    { id: 'hotline', title: 'Hotline', summary: draft.hotline.trim(), filled: !!draft.hotline.trim(), ...websiteRead, body: input('hotline', 'Hotline') },
    { id: 'alertsUrl', title: 'Alerts', summary: draft.alertsUrl.trim() && shortUrl(draft.alertsUrl.trim()), filled: !!draft.alertsUrl.trim(), ...websiteRead, body: input('alertsUrl', 'Alerts') },
    { id: 'website', title: 'Website', summary: draft.website.trim() && shortUrl(draft.website.trim()), filled: !!draft.website.trim(), ...read('Nothing', <SourceWords line={{ text: 'Nothing reads this' }} />), body: input('website', 'Website') },
    ...own.map((f) => ({
      id: `own-${f.key}` as const,
      title: f.label,
      summary: ownWords(f, kept[f.key]),
      filled: f.key in kept,
      body: <DetailFieldInput field={f} labelHidden value={details[f.key]} onChange={(v) => setDetails((d) => ({ ...d, [f.key]: v }))} />,
    })),
  ]
  const opened = (r: (typeof rows)[number]) => (
    <EditorOpenCard
      testId={`editor-open-${r.id}`}
      title={r.title}
      tags={r.source ? <RowJob source={r.source} /> : null}
      onClose={() => setOpenRow(null)}
      // Done keeps a source typed in its field first.
      onDone={() => {
        setFinishing(true)
        void fields.done(rowOf(r.id)).then((ok) => {
          setFinishing(false)
          if (ok) setOpenRow(null)
        })
      }}
      finishing={finishing}
      doneHidden={fields.holds(rowOf(r.id))}
      source={r.line ? { line: r.line } : undefined}
    >
      {r.body}
    </EditorOpenCard>
  )
  // An open row stays where it was opened: the first letter typed in an
  // empty one would move it to the filled ones and draw it afresh there,
  // losing what's typed after.
  const inEmpty = (r: (typeof rows)[number]) => (r.id === openRow ? openedEmpty === r.id : !r.filled)
  const empty = rows.filter(inEmpty)

  return (
    <div className="flex flex-col gap-4">
      <AdminBack back={{ label: 'Back', onClick: back }} title={title} />
      <div className="space-y-4" data-testid="editor-list">
        <p className="-mt-1 text-[0.875rem] text-muted">Goes live as soon as you add it, with no review.</p>
        <ul className="space-y-2">
          {rows
            .filter((r) => !inEmpty(r))
            .map((r) => (
              <li key={r.id}>
                {openRow === r.id ? (
                  opened(r)
                ) : (
                  <EditorRowCard
                    onOpen={() => {
                      setOpenedEmpty(null)
                      setOpenRow(r.id)
                    }}
                    testId={`editor-row-${r.id}`}
                    opens="here"
                    title={r.title} summary={r.summary} aside={r.source ? <RowJob source={r.source} /> : undefined} />
                )}
              </li>
            ))}
        </ul>
        {empty.length > 0 && (
          <EditorEmptyRows>
            {empty.map((r) => (
              <li key={r.id}>{openRow === r.id ? opened(r) : <EditorAddLine
                    onOpen={() => {
                      setOpenedEmpty(r.id)
                      setOpenRow(r.id)
                    }} testId={`editor-add-${r.id}`} opens="here" title={r.title} />}</li>
            ))}
          </EditorEmptyRows>
        )}
        {error && <p className="m-0 rounded-md border border-red-200 bg-red-50 p-2.5 text-sm text-red-700">{error}</p>}
        <button type="button" disabled={busy || !draft.name.trim()} onClick={() => void add()} className={SUBMIT_PILL}>
          {busy ? 'Adding…' : draft.name.trim() ? 'Add listing' : 'Still needed: Name'}
        </button>
      </div>
    </div>
  )
}
