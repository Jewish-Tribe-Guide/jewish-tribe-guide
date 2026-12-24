import { formatPhone } from '@/lib/validation'

/** A note that sends you to the phone ("Confirm by phone", "Call the
 *  office") and gives no number of its own. */
export function asksToPhone(text: string): boolean {
  return /\b(?:phone|call|telephone)\b/i.test(text) && !/\d{3}\D{0,3}\d{3}\D?\d{4}/.test(text)
}

/** A minyan's note, with the shul's number after it when the note says to
 *  phone and gives none (Dec 19, the user on Young Israel of Hollywood
 *  Beach's "Confirm by phone": "can we put the phone number there?"). The
 *  number is the listing's own, read when drawn, so it never goes stale in
 *  the note. */
export default function NoteWithPhone({ text, phone }: { text: string; phone?: string | null }) {
  const digits = phone?.replace(/\D/g, '') ?? ''
  if (!asksToPhone(text) || digits.length < 10) return <>{text}</>
  return (
    <>
      {text}{' '}
      <a href={`tel:${digits}`} className="font-semibold whitespace-nowrap text-ink underline-offset-2 hover:underline">
        {formatPhone(phone!)}
      </a>
    </>
  )
}
