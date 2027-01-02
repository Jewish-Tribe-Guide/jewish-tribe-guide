'use client'

import { useCallback, useState } from 'react'
import type { SiteSettings } from '@/lib/siteSettings'
import { useLoadOnMount } from '@/lib/useLoadOnMount'
import ImageUploadField from '@/components/ImageUploadField'
import { AdminField, adminInputClass } from './AdminUI'
import SaveBar, { useLeaveGuard } from './SaveBar'
import { useAdminApi } from './useAdminApi'

// Settings › Name and logo, and set-up's Your logo (page E, Jan 2): the two
// things at the top of every page. The site owner's Home page editor has
// them too, with everything else on that page.

type Draft = Pick<SiteSettings, 'name' | 'logoUrl'>

export default function NameAndLogo({ token }: { token: string }) {
  const api = useAdminApi(token)
  const [saved, setSaved] = useState<Draft | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [original, setOriginal] = useState<File | string | null>(null)
  const say = (e: unknown) => setError(e instanceof Error ? e.message : 'Something went wrong.')

  const take = (s: SiteSettings) => {
    setSaved({ name: s.name, logoUrl: s.logoUrl })
    setDraft({ name: s.name, logoUrl: s.logoUrl })
  }
  const load = useCallback(() => {
    api.get<{ settings: SiteSettings }>('/api/admin/site-settings').then((r) => take(r.settings), say)
  }, [api])
  useLoadOnMount(load)

  const changed: Partial<Draft> = {}
  if (saved && draft) {
    if (draft.name !== saved.name) changed.name = draft.name
    if (draft.logoUrl !== saved.logoUrl) changed.logoUrl = draft.logoUrl
  }
  const changes = Object.keys(changed).length
  useLeaveGuard(changes > 0)

  const set = (part: Partial<Draft>) => {
    setDraft((d) => d && { ...d, ...part })
    setDone(false)
    setError(null)
  }
  async function save() {
    setSaving(true)
    setError(null)
    try {
      take((await api.send<{ settings: SiteSettings }>('PATCH', '/api/admin/site-settings', changed, 'Could not save that.')).settings)
      setDone(true)
    } catch (e) {
      say(e)
    } finally {
      setSaving(false)
    }
  }

  if (!draft) return error ? <p className="m-0 text-sm text-red-700">{error}</p> : <p className="text-sm text-muted">Loading…</p>
  return (
    <div className="flex flex-col gap-5">
      <div className="flex max-w-[720px] flex-col gap-5">
        <AdminField label="Name">
          <input value={draft.name} onChange={(e) => set({ name: e.target.value })} className={adminInputClass} />
        </AdminField>
        <div>
          <span className="mb-1.5 block text-[0.8125rem] font-semibold text-slate-700">Logo</span>
          <ImageUploadField
            value={draft.logoUrl ?? ''}
            onChange={(url) => set({ logoUrl: url || null })}
            uploadUrl={api.url('/api/admin/site-settings/logo')}
            token={token}
            shape="square"
            showRepositionHint={false}
            collapseUrlInput
            originalSource={original}
            onOriginalSourceChange={setOriginal}
          />
        </div>
      </div>
      <SaveBar changes={changes} saving={saving} saved={done} error={error} onUndo={() => setDraft(saved)} onSave={() => void save()} />
    </div>
  )
}
