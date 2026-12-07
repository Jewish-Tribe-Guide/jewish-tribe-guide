'use client'

import { useEffect, useId, useState } from 'react'
import type { DirectoryResource } from '@/types'
import { guideMatches } from '@/components/FindPlace'
import { CloseIcon } from '@/components/icons'
import { useOptionalCommunitySlug } from '@/lib/communityContext'
import { withCommunity } from '@/lib/useCommunityData'
import { readHost, type When } from '@/lib/whenField'

// The inputs for the two field types that make a page's listings dated
// things (whenField.ts, boards N1–N8): a When (a day, and when it starts
// and ends) and a Hosted by (a place in the guide, or none).

const inputClass =
  'w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary'

/** A When as it's being typed: kept as typed, checked when it's sent
 *  (prepareSubmission reads it through readWhen). Nothing typed is none. */
export function WhenInput({ id, label, labelClass, value, onChange }: { id: string; label: string; labelClass: string; value: unknown; onChange: (v: unknown) => void }) {
  const v = (value && typeof value === 'object' ? value : {}) as Partial<When>
  const set = (part: keyof When, to: string) => {
    const next = { ...v, [part]: to || undefined }
    onChange(next.date || next.start || next.end ? next : null)
  }
  const small = 'mb-1 block text-xs font-medium text-muted'
  return (
    <fieldset>
      <legend className={labelClass}>{label}</legend>
      <div className="grid grid-cols-[1.4fr_1fr_1fr] gap-2">
        <div>
          <label htmlFor={id} className={small}>Day</label>
          <input id={id} type="date" value={v.date ?? ''} onChange={(e) => set('date', e.target.value)} className={inputClass} data-testid="when-date" />
        </div>
        <div>
          <label htmlFor={`${id}-start`} className={small}>Starts</label>
          <input id={`${id}-start`} type="time" value={v.start ?? ''} onChange={(e) => set('start', e.target.value)} className={inputClass} data-testid="when-start" />
        </div>
        <div>
          <label htmlFor={`${id}-end`} className={small}>Ends</label>
          <input id={`${id}-end`} type="time" value={v.end ?? ''} onChange={(e) => set('end', e.target.value)} className={inputClass} data-testid="when-end" />
        </div>
      </div>
    </fieldset>
  )
}

/** Every approved listing, once per community and page load: the places a
 *  host can be. Kept as a promise so two inputs share one read. */
const everyListing = new Map<string, Promise<DirectoryResource[]>>()
function listingsOf(community: string): Promise<DirectoryResource[]> {
  let p = everyListing.get(community)
  if (!p) {
    p = fetch(withCommunity('/api/resources', community))
      .then((r) => r.json())
      .then((b) => (b?.ok ? (b.resources as DirectoryResource[]) : []))
      .catch(() => [])
    everyListing.set(community, p)
    // A failed read is asked again next time.
    p.then((l) => l.length === 0 && everyListing.delete(community))
  }
  return p
}

/** Hosted by: the place picked, with × to take it off, or a search of the
 *  guide's places by name. Left empty, it has no host. */
export function HostInput({ id, label, labelClass, value, onChange }: { id: string; label: string; labelClass: string; value: unknown; onChange: (v: unknown) => void }) {
  const community = useOptionalCommunitySlug()
  const host = readHost(value)
  const [typed, setTyped] = useState('')
  const [listings, setListings] = useState<DirectoryResource[] | null>(null)
  const listId = useId()
  useEffect(() => {
    if (host || listings || !community) return
    let live = true
    listingsOf(community).then((l) => live && setListings(l))
    return () => {
      live = false
    }
  }, [community, host, listings])

  if (host) {
    return (
      <div>
        <p className={labelClass}>{label}</p>
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-label={`${host.name}, take off`}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-primary/10 px-3 text-sm font-semibold text-primary hover:bg-primary/15"
          data-testid="host-chosen"
        >
          {host.name}
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>
    )
  }
  const matches = guideMatches(listings ?? [], typed)
  return (
    <div>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <input
        id={id}
        type="search"
        dir="auto"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        placeholder="A place in the guide"
        role="combobox"
        aria-expanded={matches.length > 0}
        aria-controls={listId}
        autoComplete="off"
        className={inputClass}
        data-testid="host-search"
      />
      {matches.length > 0 && (
        <ul id={listId} role="listbox" className="mt-1 divide-y divide-slate-100 overflow-hidden rounded-md border border-slate-200 bg-white">
          {matches.map((l) => (
            <li key={l.id} role="option" aria-selected={false}>
              <button
                type="button"
                onClick={() => {
                  setTyped('')
                  onChange({ id: l.id, name: l.name })
                }}
                className="flex min-h-11 w-full items-center px-3 text-left text-sm hover:bg-slate-50"
              >
                <span className="font-semibold text-slate-900">{l.name}</span>
                {l.address && <span className="ml-2 truncate text-muted">{l.address.split(',')[0]}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
