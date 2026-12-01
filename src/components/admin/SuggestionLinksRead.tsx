'use client'

import { useEffect, useRef, useState } from 'react'
import type { CategoryConfig, CategoryField } from '@/lib/categories'
import { mapFieldOf, statusFieldOf } from '@/lib/categories'
import { contactKeysOf, readEruvStatus, readMapLine } from '@/lib/eruvFieldTypes'
import type { MapSeen, Preview, PreviewAsk, StatusSeen } from '@/lib/eruvSiteRead'
import type { AdminApi } from '@/lib/adminApi'
import EruvMapPreview from './EruvMapPreview'

// A suggestion's Status and Map, read on its card (board H6, Dec 1): the
// links a visitor gave, or, for a new place that gave none, what its
// website has. The admin sees whether it says up or down and the line as
// the guide would draw it before saying yes; a change to a map shows it
// before and after. What wasn't found asks for a link, read here too.
//
// What's found or pasted goes in with the approval (`onLinks`): the place
// is added with it, or without it if there's none. Found by the fields'
// kinds, never a page's name: any page with a Status or Map field.

type Details = Record<string, unknown>
type Links = Record<string, unknown>

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}
const isMyMaps = (url: string) => /google\.[a-z.]+\/maps\/d\//i.test(url)
const shown = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')

/** What a card reads: for a new place, what it gave and else its website;
 *  for a change, only the Status or Map it changes. Null when neither. */
export function suggestionAsk(category: Pick<CategoryConfig, 'detailFields'>, proposed: Details, current?: Details | null): (PreviewAsk & { mapBefore: boolean }) | null {
  const statusF = statusFieldOf(category)
  const mapF = mapFieldOf(category)
  if (!statusF && !mapF) return null
  const status = statusF ? readEruvStatus(proposed[statusF.key]) : null
  const map = mapF ? readMapLine(proposed[mapF.key]) : null
  if (current) {
    const was = { status: statusF ? readEruvStatus(current[statusF.key]) : null, map: mapF ? readMapLine(current[mapF.key]) : null }
    const statusChanged = !!status?.page && status.page !== was.status?.page
    const mapChanged = !!map?.url && map.url !== was.map?.url
    if (!statusChanged && !mapChanged) return null
    return {
      ...(statusChanged && { status: status!.page }),
      maps: mapChanged ? [...(was.map?.url ? [was.map.url] : []), map!.url] : [],
      mapBefore: mapChanged && !!was.map?.url,
    }
  }
  const websiteKey = contactKeysOf(category.detailFields ?? []).website
  const website = websiteKey && typeof proposed[websiteKey] === 'string' ? (proposed[websiteKey] as string).trim() : ''
  const find = [...(statusF && !status ? (['status'] as const) : []), ...(mapF && !map ? (['map'] as const) : [])]
  return {
    ...(status?.page && { status: status.page }),
    maps: map ? [map.url] : [],
    ...(website && find.length > 0 && { website, find: [...find] }),
    mapBefore: false,
  }
}

export default function SuggestionLinksRead({
  api,
  category,
  proposed,
  current,
  onLinks,
}: {
  api: AdminApi
  category: CategoryConfig
  /** The details as sent. */
  proposed: Details
  /** The listing as it is, for a change. */
  current?: Details | null
  /** The links to go in with the approval, by field key. */
  onLinks: (links: Links) => void
}) {
  const [ask] = useState(() => suggestionAsk(category, proposed, current))
  // Nothing to read (no link and no website): each field says so at once.
  const nothing = !!ask && !ask.status && !ask.maps?.length && !ask.find?.length
  const [read, setRead] = useState<Preview | 'reading' | { error: string } | null>(!ask ? null : nothing ? { status: null, maps: [], site: null } : 'reading')
  const [pasted, setPasted] = useState<{ status?: StatusSeen; map?: MapSeen }>({})
  const statusF = statusFieldOf(category)
  const mapF = mapFieldOf(category)

  useEffect(() => {
    if (!ask || nothing) return
    const { mapBefore: _, ...body } = ask
    let live = true
    api
      .post<Preview>('/api/admin/watches/eruv', { action: 'preview', ...body }, 'Could not read it.')
      .then((r) => live && setRead(r))
      .catch((err: unknown) => live && setRead({ error: err instanceof Error ? err.message : 'Could not read it.' }))
    return () => {
      live = false
    }
  }, [api, ask, nothing])

  // What goes in with the approval: what the website gave for a field the
  // place didn't, or a link pasted here.
  const links = useRef('')
  const ready = read && read !== 'reading' && !('error' in read) ? read : null
  useEffect(() => {
    const out: Links = {}
    const statusUrl = pasted.status && !('error' in pasted.status) ? pasted.status.url : ready?.site && 'status' in ready.site ? ready.site.status : null
    const mapUrl = pasted.map && !('error' in pasted.map) ? pasted.map.url : ready?.site && 'map' in ready.site ? ready.site.map : null
    if (statusF && statusUrl) out[statusF.key] = { ...(readEruvStatus(proposed[statusF.key]) ?? {}), page: statusUrl }
    if (mapF && mapUrl) out[mapF.key] = { ...(readMapLine(proposed[mapF.key]) ?? {}), url: mapUrl }
    const key = JSON.stringify(out)
    if (key === links.current) return
    links.current = key
    onLinks(out)
  }, [ready, pasted, statusF, mapF, proposed, onLinks])

  if (!ask || !read) return null
  const website = ask.website
  const reading = read === 'reading'

  async function readPasted(kind: 'status' | 'map', url: string) {
    const r = await api.post<Preview>('/api/admin/watches/eruv', kind === 'status' ? { action: 'preview', status: url } : { action: 'preview', maps: [url] }, 'Could not read it.')
    setPasted((p) => ({ ...p, [kind]: kind === 'status' ? r.status! : r.maps[0] }))
  }

  // The status: as pasted, as given, or as found on the website.
  const statusRow = (() => {
    if (!statusF) return null
    const given = readEruvStatus(proposed[statusF.key])
    if (given?.email && !pasted.status) return null
    if (current && !ask.status && !pasted.status) return null
    if (reading) return <Row field={statusF}><Muted>{website && !ask.status ? 'Reading its website…' : 'Reading its status page…'}</Muted></Row>
    const seen = pasted.status ?? (ready?.status ?? null)
    const fromSite = !pasted.status && !ask.status && !!seen
    const missing = !seen ? (website ? `Not found on ${host(website)}` : 'No link given') : 'error' in seen ? `Couldn’t read ${shown(seen.url)}: ${seen.error}` : !seen.status ? `${shown(seen.url)} doesn’t say up or down` : null
    return (
      <Row field={statusF}>
        {seen && !('error' in seen) && seen.status && (
          <>
            <p className="m-0 flex items-center gap-1.5 text-[0.9375rem] text-slate-900" data-testid="suggestion-status">
              <span className={`h-2 w-2 shrink-0 rounded-full ${seen.status === 'up' ? 'bg-emerald-500' : 'bg-red-500'}`} />
              <span className="font-semibold">{seen.status === 'up' ? 'Up' : 'Down'}</span>
              {seen.words && <span className="text-slate-700">· “{seen.words}”</span>}
            </p>
            <Source>{fromSite ? `From ${shown(seen.url)}, found on its website` : `From ${shown(seen.url)}`}</Source>
          </>
        )}
        {missing && <Paste say={missing} placeholder="Its status page" onRead={(u) => readPasted('status', u)} />}
      </Row>
    )
  })()

  // The map: as pasted, as given or found; a change's before and after.
  const mapRow = (() => {
    if (!mapF) return null
    if (current && !ask.maps?.length && !pasted.map) return null
    if (reading) return <Row field={mapF}><Muted>{website && !ask.maps?.length ? 'Reading its website…' : 'Reading its map…'}</Muted></Row>
    const after = readMapLine(proposed[mapF.key])
    const leaveOut = after?.leaveOut ?? []
    const maps = ready?.maps ?? []
    if (current && !pasted.map) {
      const before = ask.mapBefore ? maps[0] : undefined
      const now = maps[ask.mapBefore ? 1 : 0]
      const was = readMapLine(current[mapF.key])
      return (
        <Row field={mapF}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Drawn label="Now" seen={before} leaveOut={was?.leaveOut ?? []} hideMarks={!!was?.hidePoints} none="No map yet" />
            <Drawn label="Suggested" seen={now} leaveOut={leaveOut} hideMarks={!!after?.hidePoints} none="No map" />
          </div>
          {now && 'error' in now && <Paste say={`Couldn’t read ${shown(now.url)}: ${now.error}`} placeholder="A Google My Maps link, or the map file’s address" onRead={(u) => readPasted('map', u)} />}
        </Row>
      )
    }
    const seen = pasted.map ?? maps[0]
    const fromSite = !pasted.map && !ask.maps?.length && !!seen
    const missing = !seen ? (website ? `No map found on ${host(website)}` : 'No link given') : 'error' in seen ? `Couldn’t read ${shown(seen.url)}: ${seen.error}` : null
    return (
      <Row field={mapF}>
        {seen && !('error' in seen) && (
          <>
            <EruvMapPreview file={seen.file} leaveOut={pasted.map ? [] : leaveOut} hideMarks={!!after?.hidePoints} />
            {!pasted.map && <LeftOut names={leaveOut} />}
            <Source>{fromSite ? `From the ${isMyMaps(seen.url) ? 'Google map' : 'map'} on ${host(website!)}` : `From ${isMyMaps(seen.url) ? 'its Google map' : shown(seen.url)}`}</Source>
          </>
        )}
        {missing && <Paste say={missing} placeholder="A Google My Maps link, or the map file’s address" onRead={(u) => readPasted('map', u)} />}
      </Row>
    )
  })()

  if (!statusRow && !mapRow && !(typeof read === 'object' && 'error' in read)) return null
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3" data-testid="suggestion-links-read" aria-busy={reading}>
      {typeof read === 'object' && read && 'error' in read ? <p className="m-0 text-sm text-red-700">{read.error}</p> : null}
      {statusRow}
      {mapRow}
    </section>
  )
}

function Row({ field, children }: { field: CategoryField; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="m-0 text-sm font-semibold text-slate-900">{field.label}</h3>
      {children}
    </div>
  )
}

const Muted = ({ children }: { children: React.ReactNode }) => <p className="m-0 text-sm text-slate-500">{children}</p>
const Source = ({ children }: { children: React.ReactNode }) => <p className="m-0 text-xs text-teal-700">{children}</p>

/** A part left off the map, named: it's drawn dashed. */
function LeftOut({ names }: { names: string[] }) {
  if (names.length === 0) return null
  return <p className="m-0 text-xs text-slate-600">Left off (dashed): {names.join(', ')}</p>
}

function Drawn({ label, seen, leaveOut, hideMarks, none }: { label: string; seen: MapSeen | undefined; leaveOut: string[]; hideMarks: boolean; none: string }) {
  return (
    <figure className="m-0 flex flex-col gap-1" data-testid={`map-${label.toLowerCase()}`}>
      <figcaption className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</figcaption>
      {!seen ? <Muted>{none}</Muted> : 'error' in seen ? <Muted>Couldn’t read it</Muted> : <EruvMapPreview file={seen.file} leaveOut={leaveOut} hideMarks={hideMarks} />}
      {seen && !('error' in seen) && <LeftOut names={leaveOut} />}
      {seen && <Source>From {isMyMaps(seen.url) ? 'its Google map' : shown(seen.url)}</Source>}
    </figure>
  )
}

/** "Not found", and a box for the link. Read here before it counts. */
function Paste({ say, placeholder, onRead }: { say: string; placeholder: string; onRead: (url: string) => Promise<void> }) {
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ok = /^https?:\/\/\S+$/i.test(url.trim())
  return (
    <div className="flex flex-col gap-1.5">
      <p className="m-0 text-sm text-slate-700">{say}</p>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!ok || busy) return
          setBusy(true)
          setError(null)
          onRead(url.trim())
            .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not read it.'))
            .finally(() => setBusy(false))
        }}
      >
        <input type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-[0.9375rem]" />
        <button type="submit" disabled={!ok || busy} className="shrink-0 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? 'Reading…' : 'Read it'}
        </button>
      </form>
      {error && <p className="m-0 text-sm text-red-700">{error}</p>}
    </div>
  )
}

/** The approval's details with what the card found or was given: a link
 *  goes in unless the admin changed that field in the editor themself. */
export function withLinks<T extends { details?: Record<string, unknown> }>(sent: Details, payload: T, links: Links): T {
  const keys = Object.keys(links).filter((k) => JSON.stringify(payload.details?.[k] ?? null) === JSON.stringify(sent[k] ?? null))
  if (keys.length === 0) return payload
  return { ...payload, details: { ...payload.details, ...Object.fromEntries(keys.map((k) => [k, links[k]])) } }
}
