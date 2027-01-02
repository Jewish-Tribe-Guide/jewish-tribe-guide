'use client'

import { AdminList, ListRow } from './AdminList'

// Settings: how the guide stays current, in three lines (Dec 24). All an
// admin is told of the watches, which they don't tend (the user: "maybe in
// settings we can explain how watches work… not just putting what we have
// currently but how we'd say it now… watches should just be something that
// works"). Nothing here switches anything: the switches are the site
// owner's (CommunityWatching), and a list or a calendar is added with Add.

export const STAYS_CURRENT: readonly { title: string; text: string }[] = [
  { title: 'When a place is added', text: 'We find it on Google, then read its own website.' },
  { title: 'Every night', text: 'We check each place again, and the lists and calendars you’ve added.' },
  { title: 'When something changes', text: 'It waits in To do for you. Nothing else needs you.' },
]

export default function StaysCurrent() {
  return (
    <div className="max-w-[720px]">
      <AdminList label="How it works" testId="stays-current">
        {STAYS_CURRENT.map((s) => (
          <ListRow key={s.title} name={s.title} line={s.text} />
        ))}
      </AdminList>
    </div>
  )
}
