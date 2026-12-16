import { describe, expect, it } from 'vitest'
import { vcard, vcardFileName, vcardHref } from './vcard'

describe('vcard', () => {
  it('is a card a phone can add: name, number, address, CRLF lines', () => {
    const v = vcard({ name: 'Hatzolah of Philadelphia', phone: '(215) 555-1234', address: '123 Main St, Philadelphia, PA' })
    expect(v.split('\r\n')).toEqual([
      'BEGIN:VCARD',
      'VERSION:3.0',
      'FN:Hatzolah of Philadelphia',
      'ORG:Hatzolah of Philadelphia',
      'TEL;TYPE=WORK,VOICE:(215) 555-1234',
      'ADR;TYPE=WORK:;;123 Main St\\, Philadelphia\\, PA;;;;',
      'END:VCARD',
      '',
    ])
  })

  it('escapes what would break a field', () => {
    expect(vcard({ name: 'Bikur Cholim; Penn', phone: '215' })).toContain('FN:Bikur Cholim\; Penn')
  })

  it('opens as a contact card', () => {
    const href = vcardHref({ name: 'A', phone: '1' })
    expect(href.startsWith('data:text/vcard;charset=utf-8,')).toBe(true)
    expect(decodeURIComponent(href.split(',').slice(1).join(','))).toContain('TEL;TYPE=WORK,VOICE:1')
  })

  it('names the file after the place', () => {
    expect(vcardFileName('Mekor Habracha / Center City')).toBe('Mekor Habracha Center City.vcf')
    expect(vcardFileName('///')).toBe('contact.vcf')
  })
})
