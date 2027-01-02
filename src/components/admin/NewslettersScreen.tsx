'use client'

import { useCallback, useState } from 'react'
import { adminBase } from '@/lib/adminNav'
import { useCommunitySlug } from '@/lib/communityContext'
import type { NewsletterLine } from '@/lib/nightKinds'
import { useLoadOnMount } from '@/lib/useLoadOnMount'
import { AdminList, ListRow } from './AdminList'
import { useAdminApi } from './useAdminApi'

// Settings › Newsletters (page E, board 12, Jan 2): how to add one, and the
// ones coming in. Adding one is signing up with the community's own address
// on the newsletter's website: nothing tells the site beforehand, as its
// first email says whose it is, and To do asks when it can't tell.

export default function NewslettersScreen({ token }: { token: string }) {
  const api = useAdminApi(token)
  const base = adminBase(useCommunitySlug())
  // The address is null where no receiving domain is set (a local run).
  const [email, setEmail] = useState<string | null>(null)
  const [lines, setLines] = useState<NewsletterLine[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const load = useCallback(() => {
    api.get<{ email: string | null }>('/api/admin/community-email').then((r) => setEmail(r.email), () => {})
    api.get<{ newsletters: NewsletterLine[] }>('/api/admin/watches/newsletters', 'Could not load the newsletters.').then(
      (r) => setLines(r.newsletters),
      (e) => setError(e instanceof Error ? e.message : 'Could not load the newsletters.'),
    )
  }, [api])
  useLoadOnMount(load)

  return (
    <div className="flex flex-col gap-5">
      {email && (
        <section aria-label="Add a newsletter" className="flex flex-col gap-2.5 rounded-xl bg-[#f2f2f7] p-4">
          <h2 className="m-0 text-[1.0625rem] font-bold text-slate-900">Add a newsletter</h2>
          <div className="flex items-center gap-3">
            <p className="m-0 flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[0.875rem] text-slate-600">Sign up on its website with</span>
              <span className="text-[0.9375rem] leading-5 font-semibold text-slate-900 [overflow-wrap:anywhere]">{email}</span>
            </p>
            <button
              type="button"
              onClick={() => void navigator.clipboard?.writeText(email).then(() => setCopied(true), () => {})}
              className="inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-full bg-primary px-5 text-[0.9375rem] font-semibold text-white hover:bg-primary-dark"
            >
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <p className="m-0 text-[0.875rem] leading-5 text-slate-600">If it asks you to confirm, we’ll forward that email to you.</p>
        </section>
      )}
      {error && <p className="m-0 text-sm text-red-700">{error}</p>}
      {lines === null ? (
        !error && <p className="text-sm text-muted">Loading…</p>
      ) : lines.length === 0 ? (
        <p className="m-0 text-[0.9375rem] text-slate-600">None coming in yet.</p>
      ) : (
        <AdminList title="Coming in">
          {lines.map((l) => (
            // One we can't place is asked about in To do.
            <ListRow key={l.watchId} href={l.page || (l.shul ? undefined : base)} name={l.shul ?? l.email} line={l.bad ? (l.shul ? l.status : 'Whose is it? See To do') : undefined} warn={l.bad} aside={l.last ?? undefined} />
          ))}
        </AdminList>
      )}
    </div>
  )
}
