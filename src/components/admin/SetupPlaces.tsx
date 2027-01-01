'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import type { EnrichedSubmission } from '@/types'
import { adminBase } from '@/lib/adminNav'
import type { CategoryConfig } from '@/lib/categories'
import type { FoundGroup, FoundRow } from '@/lib/citySetup'
import { useCommunitySlug } from '@/lib/communityContext'
import { useLoadOnMount } from '@/lib/useLoadOnMount'
import { ADMIN_CARD, AdminBack, AdminEmpty, AdminRow, useFullPane } from './AdminUI'
import { SETUP_BUTTON, SetupError } from './SetupCategories'
import TodoNewPlace from './TodoNewPlace'
import { useAdminApi } from './useAdminApi'

// Add places (boards W3, W4 and W5): what the site found for a new
// community, a row for each category; one opened, its places ticked; one of
// those opened, as To do opens a new place. Kept out of To do itself.

type Found = { rows: FoundRow[]; groups: FoundGroup[]; finding: boolean; /** It has looked, and finished. */ looked: boolean; city: string }

/** While the site is still looking, what it has is asked for again. */
const AGAIN_MS = 20_000

function useFound(token: string) {
  const api = useAdminApi(token)
  const [found, setFound] = useState<Found | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(
    () =>
      api.get<Found>('/api/admin/setup/found').then(
        (r) => {
          setFound({ rows: r.rows, groups: r.groups, finding: r.finding, looked: r.looked, city: r.city })
          setError(null)
        },
        (e) => setError(e instanceof Error ? e.message : 'Could not load what was found.'),
      ),
    [api],
  )
  useLoadOnMount(load)
  const finding = !!found?.finding
  useEffect(() => {
    if (!finding) return
    const t = setInterval(() => void load(), AGAIN_MS)
    return () => clearInterval(t)
  }, [finding, load])
  return { api, found, error, setError, load }
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h2 className="m-0 mx-1 mt-1 text-[0.8125rem] font-semibold text-slate-600">{title}</h2>
      <div className={`overflow-hidden ${ADMIN_CARD}`}>{children}</div>
    </section>
  )
}

const LOOKING = 'Still looking. More may be added here.'

/** Whether the site is still looking, or has finished, before anything else
 *  (the owner, Dec 31: neither was clear). */
function Progress({ found }: { found: Found }) {
  if (!found.finding && !found.looked) return null
  const n = found.rows.length
  const line = found.finding ? 'Usually under 15 minutes. You can leave and come back.' : n ? `${n} ${n === 1 ? 'place' : 'places'} found. Open each kind to add them.` : ''
  return (
    <div role="status" className={`flex items-start gap-3 px-4 py-3 ${ADMIN_CARD}`}>
      {found.finding ? (
        <span aria-hidden="true" className="mt-0.5 size-5 shrink-0 animate-spin rounded-full border-2 border-slate-300 border-t-primary motion-reduce:animate-none" />
      ) : (
        <span aria-hidden="true" className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-green-700">
          <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="white" strokeWidth="2.4">
            <path d="M3.5 8.5l3 3 6-7" />
          </svg>
        </span>
      )}
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-[0.9375rem] font-semibold text-slate-900">{`${found.finding ? 'Finding places' : 'Finished looking'}${found.city ? ` in ${found.city}` : ''}`}</span>
        {line && <span className="text-[0.8125rem] text-slate-600">{line}</span>}
      </span>
    </div>
  )
}

export default function SetupPlaces({ token }: { token: string }) {
  const base = adminBase(useCommunitySlug())
  const { found, error } = useFound(token)
  return (
    <div className="flex flex-col gap-4">
      <AdminBack back={{ label: 'To do', href: base }} title="Add places" />
      <SetupError>{error}</SetupError>
      {!found ? (
        !error && <p className="text-sm text-muted">Loading…</p>
      ) : (
        <>
          <Progress found={found} />
          {found.groups.length > 0 ? (
            <Group title="Found for you">
              {found.groups.map((g) =>
                g.count === 0 ? (
                  <div key={g.category} className="flex min-h-[56px] flex-col justify-center gap-0.5 border-b border-slate-100 px-4 py-2.5 last:border-b-0">
                    <span className="text-[0.9375rem] font-semibold text-slate-600">{g.label}</span>
                    <span className="text-[0.8125rem] text-slate-600">{g.line}</span>
                  </div>
                ) : (
                <AdminRow key={g.category} href={`${base}/setup/places/${encodeURIComponent(g.category)}`} name={g.label} line={g.line} aside={<b className="text-[0.9375rem] text-slate-900">{g.count}</b>} />
                ),
              )}
            </Group>
          ) : (
            <AdminEmpty>Nothing left to add.</AdminEmpty>
          )}
          <Group title="Not here?">
            <AdminRow
              href={`${base}/places?add=&setup=1`}
              name={
                <span className="flex items-center gap-3 text-primary">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                  Add a place
                </span>
              }
            />
          </Group>
        </>
      )}
    </div>
  )
}

// What was ticked or unticked by hand, kept while a place is opened and
// come back from (a screen of its own, so this one is made afresh).
const byHand = new Map<string, boolean>()

function Tick({ checked, name, onChange }: { checked: boolean; name: string; onChange: (on: boolean) => void }) {
  return (
    <label className="flex shrink-0 cursor-pointer items-center self-stretch pl-4 pr-1">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={`Add ${name}`} className="peer sr-only" />
      <span
        aria-hidden="true"
        className={`grid h-[22px] w-[22px] place-items-center rounded-md border-2 peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-white ${checked ? 'border-primary bg-primary text-white' : 'border-slate-400 bg-white'}`}
      >
        {checked && (
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.4">
            <path d="M3.5 8.5l3 3 6-7" />
          </svg>
        )}
      </span>
    </label>
  )
}

export function SetupFound({ token, category }: { token: string; category: string }) {
  const router = useRouter()
  const places = `${adminBase(useCommunitySlug())}/setup/places`
  const { api, found, error, setError, load } = useFound(token)
  const [busy, setBusy] = useState<'add' | 'out' | null>(null)
  const [, redraw] = useState(0)

  const rows = found?.rows.filter((r) => r.category === category) ?? []
  const group = found?.groups.find((g) => g.category === category)
  const ticked = (r: FoundRow) => byHand.get(r.id) ?? !r.ask
  const adding = rows.filter(ticked)
  // One card for each list they're from, the rest after.
  const froms = [...new Set(rows.map((r) => r.from))].sort((a, b) => Number(a === null) - Number(b === null))

  const work = async (what: 'add' | 'out', body: unknown) => {
    setBusy(what)
    setError(null)
    try {
      const r = await api.post<{ failed?: string[] }>('/api/admin/setup/found', body)
      if (what === 'add' && !r.failed?.length && adding.length === rows.length) return router.push(places)
      await load()
      if (r.failed?.length) setError(`Not added: ${r.failed.join(', ')}. Open it to see why.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not do that.')
    }
    setBusy(null)
  }
  const notOurs = (from: string, list: string, count: number) => {
    if (window.confirm(`Take out the ${count} ${count === 1 ? 'place' : 'places'} from ${from}?`)) void work('out', { notOurs: list })
  }
  const out = (from: string | null) => {
    const mine = rows.filter((r) => r.from === from)
    const list = mine.find((r) => r.list)?.list
    return (
      from &&
      list && (
        <button type="button" disabled={!!busy} onClick={() => notOurs(from, list, mine.length)} className="min-h-11 cursor-pointer self-center px-4 text-[0.9375rem] font-semibold text-primary hover:underline disabled:opacity-60">
          Not our certifier
        </button>
      )
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <AdminBack back={{ label: 'Add places', href: places }} title={group?.label ?? ''} />
      <SetupError>{error}</SetupError>
      {!found ? (
        !error && <p className="text-sm text-muted">Loading…</p>
      ) : rows.length === 0 ? (
        <AdminEmpty>Nothing left to add.</AdminEmpty>
      ) : (
        <>
          {froms.map((from) => (
            <div key={from ?? ''} className="flex flex-col gap-1">
              <Group title={from ? `From ${from}` : froms.length > 1 ? 'From their own websites' : (group?.line ?? 'Found for you')}>
                {rows
                  .filter((r) => r.from === from)
                  .map((r) => (
                    <div key={r.id} className="flex items-center border-b border-slate-100 last:border-b-0 hover:bg-slate-100 [&>a]:border-b-0">
                      <Tick
                        checked={ticked(r)}
                        name={r.name}
                        onChange={(on) => {
                          byHand.set(r.id, on)
                          redraw((n) => n + 1)
                        }}
                      />
                      <AdminRow href={`${places}/${encodeURIComponent(category)}/${r.id}`} name={r.name} line={r.ask ? [r.line, 'Has a question'].filter(Boolean).join(' · ') : r.line} />
                    </div>
                  ))}
              </Group>
              {froms.length > 1 && out(from)}
            </div>
          ))}
          <button type="button" disabled={!!busy || adding.length === 0} onClick={() => void work('add', { add: adding.map((r) => r.id) })} className={SETUP_BUTTON}>
            {busy === 'add' ? 'Adding…' : `Add ${adding.length} to the guide`}
          </button>
          {froms.length === 1 && out(froms[0])}
          {found.finding && <p role="status" className="m-0 mx-1 text-sm text-slate-600">{LOOKING}</p>}
        </>
      )}
    </div>
  )
}

/** One found place, opened: as To do opens a new place, back to its list. */
export function SetupPlace({ token, category, id }: { token: string; category: string; id: string }) {
  useFullPane(true)
  const api = useAdminApi(token)
  const router = useRouter()
  const list = `${adminBase(useCommunitySlug())}/setup/places/${encodeURIComponent(category)}`
  const [open, setOpen] = useState<{ submission: EnrichedSubmission; category: CategoryConfig } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => {
    api
      .get<{ submission: EnrichedSubmission; category: CategoryConfig }>(`/api/admin/setup/found?id=${encodeURIComponent(id)}`)
      .then((r) => setOpen({ submission: r.submission, category: r.category }), (e) => setError(e instanceof Error ? e.message : 'Could not load it.'))
  }, [api, id])
  useLoadOnMount(load)
  const back = () => router.push(list)
  if (!open)
    return (
      <div className="flex flex-col gap-4 md:p-8">
        <AdminBack back={{ label: 'Back', href: list }} title="" />
        {error ? <SetupError>{error}</SetupError> : <p className="text-sm text-muted">Loading…</p>}
      </div>
    )
  return (
    <TodoNewPlace
      submission={open.submission}
      category={open.category}
      name={(open.submission.payload as { name?: string }).name ?? ''}
      position={{ at: 0, total: 1, back, alone: true }}
      switches={null}
      busy={busy}
      error={error}
      token={token}
      onEditing={() => {}}
      onUpdated={back}
      onModerate={(sid, status, reason) => {
        setBusy(true)
        api.send('PATCH', `/api/admin/submissions/${sid}`, { status, ...(reason ? { reason } : {}) }).then(back, (e) => {
          setError(e instanceof Error ? e.message : 'Could not save that.')
          setBusy(false)
        })
      }}
    />
  )
}
