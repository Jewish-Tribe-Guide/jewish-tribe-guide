// The computer home's "Coming up" box (board T6, Dec 16): what's ahead on
// the calendar, from the zmanim the site already fetches. A fast, a Yom
// Tov, this week's candles and when Shabbos ends; each only while it's
// still ahead.
import type { ZmanEntry, ZmanimData } from '@/types'
import { addDays, dayInTimezone } from '@/lib/isoDay'

export type ComingUpRow = { key: string; at: number; over: string; title: string; under?: string }

const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Shabbos'] as const

/** "Today", "Tomorrow", then the weekday ("Shabbos" for Saturday). */
function dayLabel(iso: string, now: number, timezone: string): string {
  const day = dayInTimezone(timezone, iso)
  const today = dayInTimezone(timezone, now)
  if (day === today) return 'Today'
  if (day === addDays(today, 1)) return 'Tomorrow'
  return WEEKDAY[new Date(`${day}T12:00:00Z`).getUTCDay()]!
}

const at = (e: ZmanEntry | null | undefined) => (e?.iso ? Date.parse(e.iso) : NaN)

export function comingUpRows(z: ZmanimData, now: number, timezone: string): ComingUpRow[] {
  const rows: ComingUpRow[] = []
  const fast = z.fastPeriod
  if (fast?.begins.iso && (at(fast.ends) || at(fast.begins)) > now) {
    rows.push({
      key: 'fast',
      at: at(fast.begins),
      over: `${dayLabel(fast.begins.iso, now, timezone)} · Fast day`,
      title: fast.name,
      under: fast.ends ? `${fast.begins.time} to ${fast.ends.time}` : `Begins ${fast.begins.time}`,
    })
  }
  const yomTov = z.holidayPeriod
  if (yomTov?.begins.iso && at(yomTov.ends) > now) {
    rows.push({
      key: 'yom-tov',
      at: at(yomTov.begins),
      over: `${dayLabel(yomTov.begins.iso, now, timezone)} · Yom Tov`,
      title: yomTov.name,
      under: `Candle lighting ${yomTov.begins.time}`,
    })
  }
  const { candleLighting: candles, havdalah } = z.shabbos
  if (candles?.iso && at(candles) > now) {
    rows.push({ key: 'candles', at: at(candles), over: dayLabel(candles.iso, now, timezone), title: `Candle lighting ${candles.time}`, under: z.parsha })
  }
  if (havdalah?.iso && at(havdalah) > now) {
    rows.push({ key: 'havdalah', at: at(havdalah), over: dayLabel(havdalah.iso, now, timezone), title: `Shabbos ends ${havdalah.time}` })
  }
  return rows.sort((a, b) => a.at - b.at)
}
