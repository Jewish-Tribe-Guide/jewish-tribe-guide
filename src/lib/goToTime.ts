// ── The Minyan view's Go to (board F12, Dec 16) ─────────────────────────────
// "From now ˅" opens Go to: Now, Morning, Afternoon, Evening, and a wheel.
// The quick buttons only turn the wheel; Go moves the list. None of them is
// a tefillah (the user, Dec 16: "is this turning into a filter?"), so each is
// a time early enough that no minyan of that part of the day is before it:
//
// - Morning, 4:00 am all year: no Shacharis is earlier.
// - Afternoon, 12:00 pm all year: Mincha Gedolah is after midday.
// - Evening, 30 minutes before sunset, down to the half hour: the sunset
//   Minchas just below it (4:00 pm in December, about 8:00 pm in June). A
//   Plag Maariv can sit above it; the user accepted that (Dec 16).
// - Now, the time now.
//
// The wheel turns in five-minute steps, as a phone's time wheel does.

export type GoToPreset = 'now' | 'morning' | 'afternoon' | 'evening'

export const GO_TO_PRESETS: readonly { id: GoToPreset; label: string }[] = [
  { id: 'now', label: 'Now' },
  { id: 'morning', label: 'Morning' },
  { id: 'afternoon', label: 'Afternoon' },
  { id: 'evening', label: 'Evening' },
]

export const MORNING = 4 * 60
export const AFTERNOON = 12 * 60
/** Without a sunset (the calendar not loaded): a winter evening. */
const EVENING_WITHOUT_SUNSET = 16 * 60

/** Thirty minutes before sunset, rounded down to :00 or :30. */
export function eveningFrom(sunsetMinutes: number | null): number {
  if (sunsetMinutes == null) return EVENING_WITHOUT_SUNSET
  return Math.floor((sunsetMinutes - 30) / 30) * 30
}

/** Where a quick button turns the wheel to, in minutes after midnight. */
export function presetMinutes(preset: GoToPreset, nowMinutes: number, sunsetMinutes: number | null): number {
  if (preset === 'morning') return MORNING
  if (preset === 'afternoon') return AFTERNOON
  if (preset === 'evening') return eveningFrom(sunsetMinutes)
  return onWheel(nowMinutes)
}

/** A time as the wheel can show it: down to five minutes. */
export function onWheel(minutes: number): number {
  return Math.floor(minutes / 5) * 5
}

export type WheelTime = { hour: number; minute: number; pm: boolean }

export function toWheel(minutes: number): WheelTime {
  const m = onWheel(((minutes % 1440) + 1440) % 1440)
  const h = Math.floor(m / 60)
  return { hour: h % 12 || 12, minute: m % 60, pm: h >= 12 }
}

export function fromWheel({ hour, minute, pm }: WheelTime): number {
  return ((hour % 12) + (pm ? 12 : 0)) * 60 + minute
}

/** "12:00 pm", as the sheet says it (board F12). */
export function goToText(minutes: number): string {
  const { hour, minute, pm } = toWheel(minutes)
  return `${hour}:${String(minute).padStart(2, '0')} ${pm ? 'pm' : 'am'}`
}

/** "18:15", as the address carries it (`?at=`). */
export function hhmm(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

/** How long before now a minyan that has started stays on the list,
 *  marked "started 4 min ago": someone walking in late still can. */
export const STARTED_GRACE_MIN = 10
