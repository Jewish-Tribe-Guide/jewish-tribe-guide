import { JOB_OFF_CREATOR, isJobOff, jobOffUrl, jobsOff } from './jobOff'
import type { NightKindId } from './jobRuns'
import { WATCH_JOBS } from './watchList'
import { addWatch, listWatches, removeWatch } from './watchStore'

// A community's watches turned off and on (jobOff.ts): the site owner's to
// do, from the owner's console (the user, Dec 24: "that feels like
// something an admin shouldn't control"). Until then the switch was on
// each job's page in the community's own admin. Server-only.

/** Each watch, and whether it's on in this community: off when every
 *  nightly job in it is off, as the Watches list says it (watchState). */
export async function communityWatching(community: string): Promise<{ id: string; name: string; on: boolean }[]> {
  const off = jobsOff((await listWatches(community)).watches)
  return WATCH_JOBS.map((j) => ({ id: j.id, name: j.name, on: !j.kinds.every((k) => off.includes(k)) }))
}

/** Turns one nightly job off (a marker watch that's never read) or back on
 *  (the marker removed). */
export async function setKindOff(community: string, kind: NightKindId, off: boolean): Promise<void> {
  const { watches } = await listWatches(community)
  const marker = watches.find((w) => isJobOff(w) && w.url === jobOffUrl(kind))
  if (off && !marker) await addWatch(community, { kind: 'website', url: jobOffUrl(kind), resourceId: null, label: `${kind} turned off`, createdBy: JOB_OFF_CREATOR, active: false })
  if (!off && marker) await removeWatch(community, marker.id)
}

/** Turns a whole watch on or off: every nightly job in it. False for a
 *  watch there isn't. */
export async function setWatching(community: string, id: string, on: boolean): Promise<boolean> {
  const job = WATCH_JOBS.find((j) => j.id === id)
  if (!job) return false
  for (const kind of job.kinds) await setKindOff(community, kind, !on)
  return true
}
