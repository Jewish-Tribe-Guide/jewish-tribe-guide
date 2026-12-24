'use client'

import Link from 'next/link'
import { minyanName, signUpAction } from '@/lib/davening'
import type { NextRow } from '@/lib/nextSevenDays'
import { noteText } from '@/lib/weekTable'
import { useIsMobile } from '@/lib/useIsMobile'
import { ChevronRightIcon, CloseIcon } from '@/components/icons'
import { SignUpButton } from './SignUp'
import MobileSheet from './MobileSheet'
import ActionDialog from './ActionDialog'
import { JoinLink } from './JoinLink'
import FreshnessFooter from './FreshnessFooter'
import NoteWithPhone from './NoteWithPhone'
import RowPopover, { PopoverHeading } from './RowPopover'

// ── A day's minyanim at one shul, in a sheet ────────────────────────────────
// Opened from a day in a shul's next seven days (board "Checked only", Dec
// 16), and from a minyan tapped on the minyan board (board "Tapping a
// minyan on the board", Dec 16). The same sheet both ways: the date, each
// time with its whole note, how to join online, where to sign up, and
// "Checked" with the date. From the board it also has the shul: its name,
// opening its page, how far and where, and Directions, with the minyan
// tapped shaded. The shul's own page has those already.
// On a computer it opens in a small box beside its row (RowPopover, take
// two, Dec 16), not the dialog or the panel in the map's place.

export type DaySheetDay = { date: string; rows: NextRow[] }

/** The shul, for a sheet opened away from its page (the board). */
export type DaySheetShul = {
  name: string
  /** Its own page. */
  href: string
  /** How far and where: "0.2 mi · Rittenhouse". */
  where: string | null
  directions: string | null
  /** Its number, after a note that says to phone. */
  phone?: string
}

export const dayTitle = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' })

/** The sheet's inside. `onClose` draws its own ✕ (the board's sheet and
 *  panel, whose header is the shul's name). */
export function DaySheetBody({
  day,
  resourceId,
  place,
  phone,
  shul,
  tapped,
  checked,
  onClose,
}: {
  day: DaySheetDay
  resourceId: string
  /** The shul's number, after a note that says to phone. */
  phone?: string
  /** The shul's name in grey under the date (its own page). */
  place?: string
  shul?: DaySheetShul
  /** The minyan tapped on the board: shaded. */
  tapped?: string | null
  checked?: string
  onClose?: () => void
}) {
  const signUps = [...new Map(day.rows.flatMap((r) => (r.minyan.signUp && signUpAction(r.minyan.signUp) ? [[signUpAction(r.minyan.signUp)!.href, r.minyan.signUp] as const] : []))).values()]
  // Two minyanim with a sign-up each: each button goes under its own
  // minyan. Stacked at the foot they were two "Say you're coming" with
  // nothing saying which was whose (the user, Dec 24). One sign-up for the
  // day's minyanim stays one button at the foot.
  const ownSignUps = signUps.length > 1
  return (
    <div data-testid="davening-day-sheet">
      {shul && (
        <div className="flex items-start justify-between gap-3">
          <Link href={shul.href} className="inline-flex min-w-0 items-center gap-1 text-[1.125rem] leading-tight font-bold text-slate-900 hover:underline" data-testid="day-sheet-shul">
            <span className="truncate">{shul.name}</span>
            <ChevronRightIcon className="h-5 w-5 shrink-0 text-slate-400" />
          </Link>
          {onClose && (
            <button type="button" onClick={onClose} aria-label="Close" className="-m-2 flex shrink-0 cursor-pointer items-center justify-center rounded-full p-2 text-muted hover:text-slate-700" data-testid="day-sheet-close">
              <CloseIcon className="h-5 w-5" />
            </button>
          )}
        </div>
      )}
      {(shul || place) && (
        <p className={`mb-2 text-[0.875rem] text-muted ${shul ? 'mt-1' : '-mt-1'}`} data-testid="day-sheet-line">
          {shul ? [shul.where, dayTitle(day.date)].filter(Boolean).join(' · ') : place}
        </p>
      )}
      {day.rows.map((r) => {
        // An "other" time is called by its note ("Yizkor"), not shown twice.
        const { name, note } = minyanName(r.minyan)
        const sub = [r.minyan.signUp ? 'Runs only if enough people sign up.' : null, noteText(note)].filter(Boolean).join(' ')
        const hit = !!tapped && r.minyan.id === tapped
        return (
          <div
            key={r.minyan.id}
            className={`py-2.5 text-[0.9375rem] text-slate-900 ${hit ? '-mx-2.5 rounded-[10px] bg-slate-100 px-2.5' : 'border-t border-slate-100'}`}
            data-testid="day-sheet-row"
            data-tapped={hit || undefined}
          >
            {name} <span className="font-semibold tabular-nums">{r.time}</span>
            {sub && (
              <span className="block text-[0.8125rem] leading-snug text-slate-600">
                <NoteWithPhone text={sub} phone={phone ?? shul?.phone} />
              </span>
            )}
            <JoinLink link={r.minyan.joinLink} what={name} className="mt-0.5 block text-[0.875rem]" />
            {ownSignUps && r.minyan.signUp && signUpAction(r.minyan.signUp) && (
              <div className="mt-2" data-testid="day-sheet-row-sign-up">
                <SignUpButton signUp={r.minyan.signUp} />
              </div>
            )}
          </div>
        )
      })}
      {!ownSignUps &&
        signUps.map((s, i) => (
          <div key={i} className="mt-2">
            <SignUpButton signUp={s} />
          </div>
        ))}
      {shul?.directions && (
        <a
          href={shul.directions}
          target="_blank"
          rel="noopener noreferrer"
          // The one button, when there's no sign-up to ask for, is blue (the
          // board's plain-minyan frame); beside Say you're coming, outlined.
          className={`mt-2.5 flex h-11 w-full items-center justify-center rounded-full text-[0.9375rem] ${signUps.length ? 'border-[1.5px] border-slate-200 font-semibold text-slate-900 hover:bg-slate-50' : 'bg-primary font-bold text-white hover:bg-primary-dark'}`}
          data-primary={!signUps.length || undefined}
          data-testid="day-sheet-directions"
        >
          Directions
        </a>
      )}
      {checked && (
        <div className="mt-3" data-testid="day-sheet-checked">
          <FreshnessFooter resourceId={resourceId} confirmedAt={checked} ask={false} />
        </div>
      )}
    </div>
  )
}

/** On a phone a sheet that drags down to close. On a computer a small box
 *  beside the row it opened from (`anchor`, RowPopover), or a dialog where
 *  there's no room beside it. */
export default function MinyanDaySheet({
  day,
  resourceId,
  place,
  phone,
  shul,
  tapped,
  checked,
  onClose,
  anchor,
}: {
  day: DaySheetDay | null
  resourceId: string
  place?: string
  phone?: string
  shul?: DaySheetShul
  tapped?: string | null
  checked?: string
  onClose: () => void
  /** The row it opened from, for the box beside it on a computer. */
  anchor?: () => HTMLElement | null
}) {
  const isMobile = useIsMobile()
  const title = shul ? shul.name : day ? dayTitle(day.date) : ''
  const inside = day && <DaySheetBody day={day} resourceId={resourceId} place={place} phone={phone} shul={shul} tapped={tapped} checked={checked} onClose={shul && isMobile ? onClose : undefined} />
  return isMobile ? (
    // With the shul, its name heads the sheet as a link, so the sheet's own
    // title row goes (titleHidden) and the ✕ is the body's.
    <MobileSheet isOpen={!!day} onClose={onClose} title={title} fit draggable titleHidden={!!shul}>
      {inside}
    </MobileSheet>
  ) : (
    (() => {
      const dialog = (
        <ActionDialog isOpen={!!day} onClose={onClose} title={shul && day ? dayTitle(day.date) : title}>
          {inside}
        </ActionDialog>
      )
      if (!anchor || !day) return dialog
      // The box: the shul's name and ✕ head it from the board; on a shul's
      // page the date does, and the page's own name isn't repeated.
      return (
        <RowPopover anchor={anchor} anchorKey={`${day.date}/${tapped ?? ''}`} title={shul ? `${shul.name}, ${dayTitle(day.date)}` : dayTitle(day.date)} onClose={onClose} fallback={dialog}>
          {!shul && <PopoverHeading title={dayTitle(day.date)} onClose={onClose} />}
          <DaySheetBody day={day} resourceId={resourceId} place={shul ? undefined : ''} phone={phone} shul={shul} tapped={tapped} checked={checked} onClose={shul ? onClose : undefined} />
        </RowPopover>
      )
    })()
  )
}
