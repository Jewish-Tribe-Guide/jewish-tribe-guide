'use client'

import { useCallback, useState } from 'react'
import { useRouter } from 'next/navigation'
import { adminBase } from '@/lib/adminNav'
import { useCommunitySlug } from '@/lib/communityContext'
import type { PageChoice } from '@/lib/communityPages'
import { useLoadOnMount } from '@/lib/useLoadOnMount'
import { ADMIN_CARD, AdminBack, AdminSwitch, MakeOwnLink } from './AdminUI'
import { useAdminApi } from './useAdminApi'

// Choose your categories (board W2): each ready-made category on or off,
// saved as it's switched, and Done, which ticks the step. One it hasn't got
// is made on Site's own screen for it, under set-up's address (the owner,
// Dec 31).

export const SETUP_BUTTON =
  'w-full min-h-12 inline-flex items-center justify-center rounded-full bg-primary px-6 text-[0.9375rem] font-bold text-white cursor-pointer disabled:opacity-60 disabled:cursor-default'

export function SetupError({ children }: { children: string | null }) {
  return children ? <p role="alert" className="m-0 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{children}</p> : null
}

export default function SetupCategories({ token }: { token: string }) {
  const api = useAdminApi(token)
  const router = useRouter()
  const base = adminBase(useCommunitySlug())
  const [choices, setChoices] = useState<(PageChoice & { found: number })[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(0)
  const say = (e: unknown) => setError(e instanceof Error ? e.message : 'Could not save that.')

  const load = useCallback(() => {
    api.get<{ choices: (PageChoice & { found: number })[] }>('/api/admin/setup/categories').then((r) => setChoices(r.choices), say)
  }, [api])
  useLoadOnMount(load)

  const turn = (id: string, on: boolean) => {
    const set = (to: boolean) => setChoices((all) => all?.map((c) => (c.id === id ? { ...c, on: to } : c)) ?? all)
    set(on)
    setError(null)
    setSaving((n) => n + 1)
    api
      .post('/api/admin/setup/categories', { id, on })
      .catch((e) => {
        set(!on)
        say(e)
      })
      .finally(() => setSaving((n) => n - 1))
  }
  const done = async () => {
    setSaving((n) => n + 1)
    try {
      await api.post('/api/admin/setup/categories', { done: true })
      router.push(base)
    } catch (e) {
      say(e)
      setSaving((n) => n - 1)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <AdminBack back={{ label: 'To do', href: base }} title="Choose your categories" />
      <SetupError>{error}</SetupError>
      {!choices ? (
        !error && <p className="text-sm text-muted">Loading…</p>
      ) : (
        <>
          <ul className={`m-0 list-none p-0 ${ADMIN_CARD}`}>
            {choices.map((c) => (
              <li key={c.id} className="flex min-h-[54px] items-center gap-3 border-b border-slate-100 px-4 py-2.5 last:border-b-0">
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-[0.9375rem] font-semibold text-slate-900">{c.label}</span>
                  {c.found > 0 && <span className="text-[0.8125rem] text-slate-600">{c.found} found</span>}
                </span>
                <AdminSwitch checked={c.on} onChange={(on) => turn(c.id, on)} label={c.label} />
              </li>
            ))}
          </ul>
          <MakeOwnLink onClick={() => router.push(`${base}/setup/categories/new`)}>Make your own category</MakeOwnLink>
          <button type="button" onClick={() => void done()} disabled={saving > 0} className={SETUP_BUTTON}>
            Done
          </button>
        </>
      )}
    </div>
  )
}
