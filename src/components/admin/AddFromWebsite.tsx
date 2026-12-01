'use client'

import { useState, type ReactNode } from 'react'
import { isCategorySyncEligible, mapFieldOf, statusFieldOf, type CategoryConfig } from '@/lib/categories'
import { contactKeysOf, readEruvStatus, readMapLine } from '@/lib/eruvFieldTypes'
import type { MapSeen, Preview, PreviewAsk, StatusSeen } from '@/lib/eruvSiteRead'
import type { AdminApi } from '@/lib/adminApi'
import type { EditorRow } from '@/lib/editorRows'
import type { ListingDraft } from '@/components/resources/useListingDraft'
import { SUBMIT_PILL } from '@/components/resources/submitPill'
import { AdminBack } from './AdminUI'
import { AddStep } from './AddWhat'

// Add from its website (board H3, Dec 1): a page with no Address field has
// no Google to find a place on, so step 2 asks for its name and website,
// and Find it reads the website once for what the page has fields for: a
// status page, a map, the phone and the alerts link. It fills the form's
// rows, each saying where it came from; nothing is added until Add. What
// wasn't found opens asking for just that, and left empty the place is
// added without it. By field kinds, on any page: never a page's name.

type Find = NonNullable<PreviewAsk['find']>[number]

/** What Find it looks for on this page, by its fields' kinds, and the key
 *  each fills. Empty when the page has addresses (Google's Find the place
 *  is its step 2) or no website field to read. */
export function websiteFinds(category: CategoryConfig): { website: string; finds: { find: Find; key: string }[] } | null {
  if (isCategorySyncEligible(category)) return null
  const contact = contactKeysOf(category.detailFields ?? [])
  if (!contact.website) return null
  const status = statusFieldOf(category)
  const map = mapFieldOf(category)
  const finds = [
    ...(status ? [{ find: 'status' as const, key: status.key }] : []),
    ...(map ? [{ find: 'map' as const, key: map.key }] : []),
    ...(contact.hotline ? [{ find: 'phone' as const, key: contact.hotline }] : []),
    ...(contact.alerts ? [{ find: 'alerts' as const, key: contact.alerts }] : []),
  ]
  return finds.length ? { website: contact.website, finds } : null
}

/** What Find it read, by field key: shown on the rows it filled. */
export type SiteRead = { host: string; found: Record<string, { status?: StatusSeen; map?: MapSeen; url?: string }>; missing: string[] }

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}
const shown = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')
const withScheme = (url: string) => (/^https?:\/\//i.test(url) ? url : `https://${url}`)
const isMyMaps = (url: string) => /google\.[a-z.]+\/maps\/d\//i.test(url)

export default function AddFromWebsite({
  title,
  category,
  draft,
  api,
  onBack,
  onFound,
  onSelf,
}: {
  title: string
  category: CategoryConfig
  draft: ListingDraft
  api: AdminApi
  onBack: () => void
  /** Found: the draft's filled in, on to the form. */
  onFound: (read: SiteRead) => void
  onSelf: () => void
}) {
  const plan = websiteFinds(category)!
  const [website, setWebsite] = useState(typeof draft.details[plan.website] === 'string' ? (draft.details[plan.website] as string) : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const url = withScheme(website.trim())
  const ok = !!draft.name.trim() && /^https?:\/\/[^\s.]+\.[^\s]+$/i.test(url)

  async function find() {
    setBusy(true)
    setError(null)
    try {
      const r = await api.post<Preview>('/api/admin/watches/eruv', { action: 'preview', website: url, find: plan.finds.map((f) => f.find) }, 'Could not read it.')
      if (r.site && 'error' in r.site) {
        setError(`Couldn’t open ${shown(url)}: ${r.site.error}`)
        return
      }
      const site: Partial<Record<Find, string | null>> = r.site ?? {}
      draft.setDetail(plan.website, url)
      const found: SiteRead['found'] = {}
      const missing: string[] = []
      for (const { find: kind, key } of plan.finds) {
        if (kind === 'status' && r.status && !('error' in r.status) && r.status.status) {
          draft.setDetail(key, { ...(readEruvStatus(draft.details[key]) ?? {}), page: r.status.url })
          found[key] = { status: r.status }
        } else if (kind === 'map' && r.maps[0] && 'file' in r.maps[0]) {
          draft.setDetail(key, { ...(readMapLine(draft.details[key]) ?? {}), url: r.maps[0].url })
          found[key] = { map: r.maps[0] }
        } else if ((kind === 'phone' || kind === 'alerts') && site[kind]) {
          draft.setDetail(key, site[kind])
          found[key] = {}
        } else missing.push(key)
      }
      onFound({ host: hostOf(url), found, missing })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read it.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <AdminBack back={{ label: 'Back', onClick: onBack }} title={title} />
      <AddStep n={2} />
      {/* noValidate: a website typed without https:// is fine here. */}
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (ok && !busy) void find()
        }}
      >
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4">
          <label className="flex flex-col gap-1 text-sm font-semibold text-slate-700">
            Its name
            <input autoFocus value={draft.name} onChange={(e) => draft.setName(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-[0.9375rem] font-normal text-slate-900" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-slate-700">
            Its website
            <input type="url" inputMode="url" value={website} onChange={(e) => setWebsite(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-[0.9375rem] font-normal text-slate-900" />
          </label>
        </div>
        {error && (
          <p role="alert" className="m-0 text-[0.9375rem] font-bold text-red-700">
            {error}
          </p>
        )}
        <button type="submit" disabled={!ok || busy} className={SUBMIT_PILL}>
          {busy ? 'Reading its website…' : 'Find it'}
        </button>
      </form>
      <p className="text-center">
        <button type="button" onClick={onSelf} className="cursor-pointer text-[0.9375rem] font-bold text-primary hover:underline">
          Fill it in yourself
        </button>
      </p>
    </div>
  )
}

/** A filled row as Find it read it: the answer, and where from. */
export function siteRowValue(row: EditorRow, read: SiteRead | null, details: Record<string, unknown>): ReactNode | undefined {
  if (!read) return undefined
  const key = row.fields.find((f) => f.key in read.found)?.key
  if (!key) return undefined
  const { status, map } = read.found[key]
  // Changed since Find it: the row says what it holds now, as any row.
  if (status && readEruvStatus(details[key])?.page !== status.url) return undefined
  if (map && readMapLine(details[key])?.url !== map.url) return undefined
  if (status && !('error' in status)) {
    return (
      <span className="flex flex-col gap-0.5">
        <span className="flex items-center gap-1.5">
          <span className={`h-2 w-2 shrink-0 rounded-full ${status.status === 'up' ? 'bg-emerald-500' : 'bg-red-500'}`} />
          <span className="font-semibold">{status.status === 'up' ? 'Up' : 'Down'}</span>
          {status.words && <span>· “{status.words}”</span>}
        </span>
        <span className="text-xs text-teal-700">From {shown(status.url)}</span>
      </span>
    )
  }
  if (map && 'file' in map) {
    const n = map.file.lines.length
    return (
      <span className="flex flex-col gap-0.5">
        <span>{n === 1 ? 'A line' : `${n} lines`}</span>
        <span className="text-xs text-teal-700">{isMyMaps(map.url) ? `From the Google map on ${read.host}` : `From ${shown(map.url)}`}</span>
      </span>
    )
  }
  const value = details[key]
  if (typeof value !== 'string' || !value) return undefined
  return (
    <span className="flex flex-col gap-0.5">
      <span>{value}</span>
      <span className="text-xs text-teal-700">From its website</span>
    </span>
  )
}

/** A row Find it looked for and didn't find, opened: says so. */
export function siteRowMissing(row: EditorRow, read: SiteRead | null): ReactNode {
  if (!read || !row.fields.some((f) => read.missing.includes(f.key))) return null
  const map = row.fields.some((f) => f.type === 'mapLine')
  return <p className="m-0 text-[0.9375rem] text-slate-700">{map ? `We didn’t find a map on ${read.host}.` : `We didn’t find it on ${read.host}.`}</p>
}
