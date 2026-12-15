import { words } from './ask'
import { dayLabel } from './hours'
import type { Tefillah } from './davening'
import { readMinyanimSearch } from './minyanimSearch'
import { minyanimOn, type MinyanSlot } from './upcomingDavening'
import { dayKeysFor, type MinyanSchedule } from './useMinyanSchedule'

// ── The Minyanim view's own Filters (Oct 15, canvas "Synagogues & Minyanim
// sketch") ────────────────────────────────────────────────────────────────
// Day (Dec 14), Tefillah and How far, in the same Filters sheet as the page's own
// (Denomination, which narrows the shuls the view is given). Chips in the
// order a day goes, not A to Z.
//
// Mincha takes in Mincha & Maariv, and Maariv too: someone after either
// davens at a shul that does both together.

export const TEFILLAH_CHOICES: readonly { label: string; tefillos: readonly Tefillah[] }[] = [
  { label: 'Shacharis', tefillos: ['shacharis'] },
  { label: 'Mincha', tefillos: ['mincha', 'mincha_maariv'] },
  { label: 'Maariv', tefillos: ['maariv', 'mincha_maariv'] },
  { label: 'Kabbalas Shabbos', tefillos: ['kabbalas_shabbos'] },
  { label: 'Mussaf', tefillos: ['shabbos_mussaf'] },
]

/** How far, one at a time: from the visitor's location, else the
 *  community's centre, as every row measures it. Choices, not a slider: a
 *  thumb can't set one easily, and nobody wants 2.3 miles. Walking first,
 *  then 5 for a short drive (Oct 20). */
export const WITHIN_CHOICES: readonly { label: string; miles: number }[] = [
  { label: 'Within ½ mi', miles: 0.5 },
  { label: 'Within 1 mi', miles: 1 },
  { label: 'Within 3 mi', miles: 3 },
  { label: 'Within 5 mi', miles: 5 },
]

/** The tefillos the chosen chips take in; null when none is chosen. */
export function tefillosChosen(labels: readonly string[]): Tefillah[] | null {
  const chosen = TEFILLAH_CHOICES.filter((c) => labels.includes(c.label)).flatMap((c) => c.tefillos)
  return chosen.length > 0 ? [...new Set(chosen)] : null
}

/** The Tefillah chips a search ticks ("mincha", "kabbalas shabbos"), as a
 *  word an admin taught ticks its filter everywhere else (the user, Oct 15):
 *  each with the words unticking it takes out of the search. */
export function typedTefillahChoices(search: string): Map<string, string> {
  const out = new Map<string, string>()
  const tokens = search.split(/\s+/).filter(Boolean)
  tokens.forEach((token, i) => {
    const said = readMinyanimSearch(token)
    if (!said?.named || !said.tefillos) return
    const next = tokens[i + 1]
    for (const c of TEFILLAH_CHOICES) {
      if (!c.tefillos.every((t) => said.tefillos!.includes(t))) continue
      // "Kabbalas Shabbos" goes as one: left behind, "shabbos" is a day.
      const both = c.tefillos.includes('kabbalas_shabbos') && next && /^shabb?[oa][st]$/i.test(next)
      out.set(c.label, words(both ? `${token} ${next}` : token).join(' '))
    }
  })
  return out
}

const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const

/** Filters' Day (board M4, Dec 14): today and the six days after it, as
 *  the list can show them ("Today", "Tue", … "Shabbos", "Sun"), from the
 *  community's date ("2026-12-14"). Picking one shows only that day; none
 *  picked, the list runs from now into tomorrow. */
export function minyanDayChoices(today: string | null): { label: string; weekday: string }[] {
  if (!today) return []
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(`${today}T12:00:00Z`)
    d.setUTCDate(d.getUTCDate() + i)
    const weekday = WEEKDAY_KEYS[d.getUTCDay()]
    return { weekday, label: i === 0 ? 'Today' : weekday === 'sat' ? 'Shabbos' : dayLabel(weekday).slice(0, 3) }
  })
}

export function milesChosen(label: string | null): number | null {
  return WITHIN_CHOICES.find((c) => c.label === label)?.miles ?? null
}

/** A day's minyanim (0 today, 1 tomorrow…) as the Minyanim view lists
 *  them with no filters of its own: a Yom Tov's unposted regular times
 *  folded away. */
export function listedMinyanim(schedule: MinyanSchedule, dayIndex: number): MinyanSlot[] {
  const day = schedule.week[dayIndex]
  if (!day) return []
  const slots = minyanimOn(schedule.shuls, dayKeysFor(day), schedule.season, schedule.anchors)
  return day.yomTov ? slots.filter((s) => schedule.posting[s.shulId ?? '']?.[day.date]?.kind !== 'not-posted') : slots
}

/** What's still ahead today, and tomorrow's for when nothing is (a hotel's
 *  minyanim within a walk, Oct 15). */
export function minyanimAhead(schedule: MinyanSchedule): { today: MinyanSlot[]; tomorrow: MinyanSlot[] } {
  return {
    today: listedMinyanim(schedule, 0).filter((s) => s.minutes >= schedule.nowMinutes),
    tomorrow: listedMinyanim(schedule, 1),
  }
}
