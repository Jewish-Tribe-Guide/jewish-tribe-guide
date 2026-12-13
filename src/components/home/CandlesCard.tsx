'use client'

import Link from 'next/link'
import { CandleIcon } from '@/components/icons'
import { formatStartsIn } from '@/lib/upcomingDavening'
import type { ShabbosMoment } from '@/lib/todayHome'

// ── The candles card ─────────────────────────────────────────────────────────

/** Friday: "Candles 6:12 PM, in 4 hr 42 min". Shabbos: "Havdalah 7:09 PM".
 *  The same dark card every week, the home's, under Right now (RightNow). */
export function CandlesCard({ moment, now, nowMinutes, links, children }: { moment: Exclude<ShabbosMoment, { kind: 'weekday' }>; now: number; nowMinutes: number; links: readonly (readonly [string, string | null])[]; /** Under the times, over the buttons: the phone home's eruv line. */ children?: React.ReactNode }) {
  const big = moment.kind === 'erev' ? `Candles ${moment.candles.time}` : moment.ends ? `${moment.yomTov ? 'Yom Tov ends' : 'Havdalah'} ${endsLabel(moment.ends, now, nowMinutes)}` : moment.yomTov ? 'Yom Tov' : 'Shabbos'
  // From the instants themselves, so it's right wherever the device is.
  const until = (iso: string | undefined) => {
    if (!iso) return null
    const minutes = Math.round((Date.parse(iso) - now) / 60000)
    return minutes > 0 && minutes < 24 * 60 ? formatStartsIn(0, minutes, false) : null
  }
  const sub =
    moment.kind === 'erev'
      ? [until(moment.candles.iso), moment.ends ? `${moment.yomTov ? 'ends' : 'havdalah'} ${whenEnds(moment.ends)}` : null]
      : [until(moment.ends?.iso)?.replace(/^In/, moment.yomTov ? 'Yom Tov ends in' : 'Shabbos ends in') ?? null]
  return (
    <section data-testid="today-candles" data-wide data-own-colours className="relative overflow-hidden rounded-2xl bg-[#13243a] px-4 py-3.5 text-white desktop:px-6 desktop:py-5">
      <div aria-hidden="true" className="pointer-events-none absolute -right-9 -top-9 h-36 w-36 rounded-full bg-[radial-gradient(circle,rgba(201,164,92,0.35),transparent_70%)]" />
      <p className="flex items-center gap-1.5 text-[0.8125rem] font-semibold text-slate-300">
        <CandleIcon className="h-4 w-4 text-[#c9a45c]" />
        {moment.name ?? (moment.yomTov ? 'Yom Tov' : 'Shabbos')}
      </p>
      <p className="mt-0.5 text-[1.75rem] font-extrabold tracking-tight">{big}</p>
      {sub.filter(Boolean).length > 0 && <p className="text-[0.84375rem] text-slate-300">{sub.filter(Boolean).join(' · ')}</p>}
      {children}
      {links.some(([, href]) => href) && (
        <div className="mt-3 flex gap-2">
          {links.map(([label, href]) =>
            href ? (
              <Link key={label} href={href} prefetch={false} className="flex-1 rounded-lg bg-white/10 py-2 text-center text-[0.84375rem] font-bold text-white hover:bg-white/20 desktop:max-w-40">
                {label}
              </Link>
            ) : null,
          )}
        </div>
      )}
    </section>
  )
}

/** "Saturday 7:09 PM"; a Yom Tov's end comes dated: "Sun, Oct 4, 7:18 PM". */
function whenEnds(z: { label: string; time: string }): string {
  return `${z.label}${z.label.includes(',') ? ',' : ''} ${z.time}`
}

/** "7:09 PM" today; "Saturday 7:09 PM" on Friday night. */
function endsLabel(z: { label: string; time: string; iso?: string }, now: number, nowMinutes: number): string {
  if (!z.iso) return z.time
  const ms = Date.parse(z.iso) - now
  const minutesLeftToday = 24 * 60 - nowMinutes
  return ms / 60000 < minutesLeftToday ? z.time : whenEnds(z)
}
