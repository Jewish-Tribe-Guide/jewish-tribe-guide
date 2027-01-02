'use client'

import { useCallback, useState } from 'react'
import { useLoadOnMount } from '@/lib/useLoadOnMount'
import { parseOkJson } from '@/lib/fetchJson'
import { AdminSwitch, adminInputClass } from './AdminUI'
import { ADMIN_SMALL, AdminList, ListRow } from './AdminList'
import { useAdminApi } from './useAdminApi'

// Settings' Admins (Team until Jan 2): who can sign in to
// THIS community's admin, added and removed here by any of its admins, and
// the signed-in admin's own two emails. Nobody can remove themselves (see
// DELETE /api/admin/team), so the team can't be left with no one by
// mistake; your own row says "You" instead.
//
// The community's email address is on Newsletters, where it's used (Jan 2).
//
// The two switches only ever touch the signed-in admin's OWN preferences
// (PATCH /api/admin/team always writes admin.email from the verified token,
// never anything client-supplied).

const sameEmail = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export default function TeamManager({ token, me }: { token: string; me: string }) {
  const api = useAdminApi(token)
  const [adminEmails, setAdminEmails] = useState<string[] | null>(null)
  const [prefs, setPrefs] = useState<{ notify: boolean; reviewNotify: boolean } | null>(null)
  const [prefError, setPrefError] = useState<string | null>(null)
  const [savingPref, setSavingPref] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [newEmail, setNewEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [listError, setListError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const res = await api.fetch('/api/admin/team')
      const body = await parseOkJson<{ adminEmails: string[]; myNotify: boolean; myReviewNotify: boolean }>(
        res,
        'Failed to load the team list.',
      )
      setAdminEmails(body.adminEmails)
      setPrefs({ notify: body.myNotify, reviewNotify: body.myReviewNotify })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    }
  }, [api])

  useLoadOnMount(load)

  // Saved as soon as it's switched, put back if the save fails. The PATCH
  // carries only the one that changed, so it can't clobber the other.
  async function setPreference(field: 'notify' | 'reviewNotify', next: boolean) {
    if (!prefs || savingPref) return
    const previous = prefs
    const message = 'Could not update your notification preference.'
    setPrefs({ ...prefs, [field]: next })
    setPrefError(null)
    setSavingPref(true)
    try {
      await api.send('PATCH', '/api/admin/team', { [field]: next }, message)
    } catch (err) {
      setPrefs(previous)
      setPrefError(err instanceof Error ? err.message : message)
    } finally {
      setSavingPref(false)
    }
  }

  async function changeTeam(method: 'POST' | 'DELETE', email: string, message: string) {
    setBusy(true)
    setListError(null)
    try {
      const { adminEmails: next } = await api.send<{ adminEmails: string[] }>(method, '/api/admin/team', { email }, message)
      setAdminEmails(next)
      if (method === 'POST') setNewEmail('')
      setConfirming(null)
    } catch (err) {
      setListError(err instanceof Error ? err.message : message)
    } finally {
      setBusy(false)
    }
  }

  if (error) return <p className="bg-red-50 border border-red-200 rounded-md p-3 text-sm text-red-700">{error}</p>
  if (!adminEmails || !prefs) return <p className="text-sm text-muted">Loading team…</p>

  return (
    <div className="flex max-w-[720px] flex-col gap-6">
      <div className="flex flex-col gap-3">
        <AdminList label="Admins">
          {adminEmails.map((email) =>
            confirming === email ? (
              <ListRow
                key={email}
                name={`Remove ${email}?`}
                right={
                  <>
                    <button type="button" onClick={() => setConfirming(null)} className="min-h-11 shrink-0 cursor-pointer px-1 text-[0.9375rem] font-semibold text-slate-700">
                      Leave it
                    </button>
                    <button
                      type="button"
                      onClick={() => changeTeam('DELETE', email, 'Could not remove that admin.')}
                      disabled={busy}
                      className="min-h-11 shrink-0 cursor-pointer rounded-full bg-red-600 px-4 text-[0.9375rem] font-semibold text-white disabled:opacity-60"
                    >
                      {busy ? 'Removing…' : 'Remove'}
                    </button>
                  </>
                }
              />
            ) : (
              <ListRow
                key={email}
                name={email}
                aside={sameEmail(email, me) ? 'You' : undefined}
                right={
                  sameEmail(email, me) ? undefined : (
                    <button type="button" onClick={() => setConfirming(email)} aria-label={`Remove ${email}`} className="min-h-11 shrink-0 cursor-pointer text-[0.9375rem] font-semibold text-primary">
                      Remove
                    </button>
                  )
                }
              />
            ),
          )}
        </AdminList>
        <form
          noValidate
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (newEmail.trim()) changeTeam('POST', newEmail, 'Could not add that email.')
          }}
        >
          <input className={`${adminInputClass} min-w-0 flex-1`} value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="name@example.com" aria-label="Email" type="email" />
          <button type="submit" disabled={busy || !newEmail.trim()} className={ADMIN_SMALL}>
            {busy && !confirming ? 'Adding…' : 'Add admin'}
          </button>
        </form>
        {listError && <p className="m-0 text-[0.875rem] text-red-700">{listError}</p>}
      </div>

      <div className="flex flex-col gap-2">
        <AdminList title="Emails to you">
          {(
            [
              ['notify', 'Something new to decide'],
              ['reviewNotify', 'Another admin decided something'],
            ] as const
          ).map(([field, label]) => (
            <ListRow key={field} name={label} right={<AdminSwitch checked={prefs[field]} onChange={(on) => setPreference(field, on)} label={label} />} />
          ))}
        </AdminList>
        {prefError && <p className="m-0 text-[0.875rem] text-red-700">{prefError}</p>}
      </div>
    </div>
  )
}
