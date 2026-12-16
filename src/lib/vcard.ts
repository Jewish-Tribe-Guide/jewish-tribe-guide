/** A contact card (vCard 3.0) for one place, so a phone can keep its
 *  number before it's needed (job 8, Dec 16: help numbers are saved
 *  ahead, like the iPhone's emergency contacts). iOS and Android both
 *  offer "Add to Contacts" when a .vcf opens. */

/** vCard text values escape backslash, comma, semicolon and newlines. */
function esc(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\;')
}

export function vcard(place: { name: string; phone: string; address?: string | null; url?: string | null }): string {
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${esc(place.name)}`, `ORG:${esc(place.name)}`, `TEL;TYPE=WORK,VOICE:${place.phone.trim()}`]
  if (place.address) lines.push(`ADR;TYPE=WORK:;;${esc(place.address)};;;;`)
  if (place.url) lines.push(`URL:${place.url}`)
  lines.push('END:VCARD')
  // vCard lines end in CRLF (RFC 2426).
  return lines.join('\r\n') + '\r\n'
}

export function vcardHref(place: Parameters<typeof vcard>[0]): string {
  return `data:text/vcard;charset=utf-8,${encodeURIComponent(vcard(place))}`
}

/** A file name a phone will show: the place's name, safe characters only. */
export function vcardFileName(name: string): string {
  return `${name.replace(/[^\p{L}\p{N} '’-]+/gu, ' ').replace(/\s+/g, ' ').trim() || 'contact'}.vcf`
}
