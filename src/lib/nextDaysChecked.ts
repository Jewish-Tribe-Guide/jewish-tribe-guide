import type { DirectoryResource } from '@/types'
import { boxDate } from './listingView'
import { THIS_WEEK_SECTION } from './boxDates'
import { isShabbosRow } from './minyanText'
import type { NextRow } from './nextSevenDays'
import type { SpecialSchedule } from './schedules'

/**
 * "Checked" and a date under a run of a shul's next seven days (board
 * "Checked only", Dec 16), or under one day of them (the day sheet, board
 * "Tapping a minyan", Dec 16): the OLDER of its parts' dates, so it never
 * says it's fresher than it is. A week's part is dated when it was posted,
 * or the date the shul's website last gave the week (THIS_WEEK_SECTION) or
 * a person the whole place, if later; the usual times by their own boxes.
 * Who gave each date is the admin's (boxDate's source), not said here.
 */
export function nextDaysChecked(item: DirectoryResource, { weekPosts, usual }: { weekPosts: readonly SpecialSchedule[]; usual: readonly NextRow['minyan'][] }): string | undefined {
  const weekDate = boxDate(item, THIS_WEEK_SECTION).confirmedAt
  const dates = [
    ...weekPosts.map((p) => (p.postedAt && (!weekDate || p.postedAt > weekDate) ? p.postedAt : weekDate)),
    ...(usual.some((m) => !isShabbosRow(m)) ? [boxDate(item, 'weekday').confirmedAt] : []),
    ...(usual.some((m) => isShabbosRow(m)) ? [boxDate(item, 'shabbos').confirmedAt] : []),
  ].filter((d): d is string => !!d)
  return dates.length ? dates.reduce((a, b) => (Date.parse(a) <= Date.parse(b) ? a : b)) : undefined
}

/** The same for one day's rows: its week's posts and its usual times. */
export function dayChecked(item: DirectoryResource, rows: readonly NextRow[]): string | undefined {
  const weekPosts = [...new Set(rows.filter((r) => r.source === 'week' && r.post).map((r) => r.post!))]
  return nextDaysChecked(item, { weekPosts, usual: rows.filter((r) => r.source === 'usual').map((r) => r.minyan) })
}
