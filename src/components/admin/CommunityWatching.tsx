'use client'

import { useState } from 'react'
import { AdminSwitch } from './AdminUI'
import { useSiteAdminApi } from './useAdminApi'

// A community's watches, on the site owner's console (the user, Dec 24: a
// community's admin doesn't control them). Folded under the community: a
// switch for each, a stop for one that's misbehaving or costing too much.
// A watch is on unless it's turned off here.

type Watching = { id: string; name: string; on: boolean }

export default function CommunityWatching({ token, slug, name }: { token: string; slug: string; name: string }) {
  const api = useSiteAdminApi(token)
  const [open, setOpen] = useState(false)
  const [list, setList] = useState<Watching[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function toggle() {
    const next = !open
    setOpen(next)
    if (!next || list) return
    setError(null)
    try {
      setList((await api.get<{ watching: Watching[] }>(`/api/admin/communities/${slug}/watching`, 'Could not load its watches.')).watching)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load its watches.')
    }
  }

  async function flip(w: Watching, on: boolean) {
    setBusy(w.id)
    setError(null)
    try {
      setList((await api.post<{ watching: Watching[] }>(`/api/admin/communities/${slug}/watching`, { id: w.id, on }, 'Could not change it.')).watching)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change it.')
    } finally {
      setBusy(null)
    }
  }

  const off = list?.filter((w) => !w.on).length ?? 0
  return (
    <section aria-label={`${name}’s watches`} data-watching={slug} className="-mt-2 rounded-[14px] border border-slate-200 bg-white">
      <button type="button" aria-expanded={open} onClick={() => void toggle()} className="flex min-h-12 w-full cursor-pointer items-center gap-2 px-6 py-3 text-left text-[0.9375rem] font-semibold text-slate-900">
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="shrink-0 text-slate-500">
          <path d={open ? 'M4 6l4 4 4-4' : 'M6 4l4 4-4 4'} />
        </svg>
        <span className="flex-1">Watches</span>
        {list && <span className={`text-[0.8125rem] font-normal ${off ? 'font-semibold text-amber-800' : 'text-slate-600'}`}>{off ? `${off} off` : 'All on'}</span>}
      </button>
      {open && (
        <div className="border-t border-slate-200">
          {error && <p className="m-0 px-6 py-3 text-sm text-red-700">{error}</p>}
          {!list && !error && <p className="m-0 px-6 py-3 text-sm text-slate-600">Loading…</p>}
          {list && (
            <ul className="m-0 list-none divide-y divide-slate-100 p-0">
              {list.map((w) => (
                <li key={w.id} className="flex min-h-12 items-center gap-3 px-6 py-2">
                  <span className="min-w-0 flex-1 text-[0.9375rem] text-slate-900">{w.name}</span>
                  <span className={busy === w.id ? 'pointer-events-none opacity-60' : ''}>
                    <AdminSwitch checked={w.on} onChange={(on) => void flip(w, on)} label={`${w.name} on for ${name}`} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
