'use client'

import { ADMIN_CARD } from './AdminUI'

// Settings: how the guide stays current, in three lines (Dec 24). All an
// admin is told of the watches, which they don't tend (the user: "maybe in
// settings we can explain how watches work… not just putting what we have
// currently but how we'd say it now… watches should just be something that
// works"). Nothing here switches anything: the switches are the site
// owner's (CommunityWatching), and a list or a calendar is added in Places.

export const STAYS_CURRENT: readonly { title: string; text: string }[] = [
  { title: 'When a place is added', text: 'We find it on Google, then read its own website.' },
  { title: 'Every night', text: 'We check each place again, and the lists and calendars you’ve added.' },
  { title: 'When something changes', text: 'It waits in To do for you. Nothing else needs you.' },
]

export default function StaysCurrent() {
  return (
    <div className="flex max-w-[640px] flex-col gap-4">
      <h1 className="m-0 text-[1.5rem] font-bold text-slate-900">How the guide stays current</h1>
      <ol className={`${ADMIN_CARD} m-0 list-none divide-y divide-slate-100 p-0`} data-testid="stays-current">
        {STAYS_CURRENT.map((s) => (
          <li key={s.title} className="flex flex-col gap-0.5 px-5 py-4">
            <span className="text-[0.9375rem] font-semibold text-slate-900">{s.title}</span>
            <span className="text-[0.9375rem] text-slate-700">{s.text}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}
