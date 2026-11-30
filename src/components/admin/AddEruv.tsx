'use client'

import { useState, type ReactNode } from 'react'
import IconAction from './IconAction'
import type { AdminEruv } from '@/lib/eruvStore'
import { useSetScreenHeader } from '@/lib/headerVisibility'
import { useStepsInAddress } from './useStepsInAddress'
import { useAdminApi } from './useAdminApi'
import type { CategoryConfig } from '@/lib/categories'
import { sourceKind, sourceProblem, type WatchPurpose } from '@/lib/watchPurposes'
import { EditorAddLine, EditorEmptyRows, EditorOpenCard, EditorRowCard, editorFieldLabel, editorInputClass } from '@/components/resources/editorParts'
import { SignUpLine } from './SignUpLine'
import { SUBMIT_PILL } from '@/components/resources/submitPill'
import { AdminBack } from './AdminUI'
import { RowJob, SourceWords } from './PlaceListing'
import { useSourceFields, type FieldSpec } from './useSourceFields'
import type { EditorRow } from '@/lib/editorRows'
import { shortUrl } from './watchText'
import { ownEruvFields, readEruvDetails, withEruvFields } from '@/lib/eruvFields'
import { ownWords } from '@/lib/eruvSuggestion'
import { DetailFieldInput } from '@/components/resources/DetailFieldInput'

// Add a place, an eruv, until it's Add a place's own (tracker 110, H1).
// An eruv once added opens on the shared place screen (PlaceListing).

const LINE_LINK = 'cursor-pointer font-semibold text-primary hover:underline disabled:opacity-60'

type AddEruvRow = 'name' | 'status' | 'map' | 'hotline' | 'alertsUrl' | 'website' | `own-${string}`

type StatusRead =
  | { state: 'reading' | 'failed' }
  | { state: 'done'; words: string; on?: string }
  | { state: 'no-email'; account: string | null }
  | { state: 'unclear'; on: string }

/** Add a place, an eruv (boards AddEruv12, EruvStatusField12, AddEruvFilled12):
 *  the same Add screen, with no Google step. What's given goes on as it's added.
 *  After its own rows, one for each field an admin made on the Eruv page
 *  (`category`), as Places has once it's added (Nov 9). */
export function AddEruv({ token, category, onBack, onAdded }: { token: string; category?: CategoryConfig; onBack: () => void; onAdded: () => Promise<void> | void }) {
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
