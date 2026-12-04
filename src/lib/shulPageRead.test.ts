import { describe, expect, it } from 'vitest'
import { keepUnread } from './shulPageRead'
import type { TimesUpdate, UpdateRow } from './scheduleUpdate'

const update = (rows: Partial<UpdateRow>[]): TimesUpdate => ({
  kind: 'schedule',
  complete: true,
  season: null,
  title: null,
  startsOn: null,
  from: null,
  to: null,
  otherSeason: 0,
  rows: rows.map((r, i) => ({ id: `r${i}`, day: 'sun', tefillah: 'mincha_maariv', time: '', status: 'gone', ...r }) as UpdateRow),
})

describe('keepUnread', () => {
  it("keeps a listed time in words the page can't be checked against (Chabad's Call to Confirm, Dec 4)", () => {
    const got = keepUnread(update([{ day: 'sun', time: 'Call to Confirm' }, { day: 'mon', time: 'Call to Confirm' }]), [])
    expect(got.rows.map((r) => r.status)).toEqual(['kept', 'kept'])
  })

  it('takes it off when the page gives that tefillah that day a time', () => {
    const got = keepUnread(update([{ day: 'sun', time: 'Call to Confirm' }, { day: 'sun', time: '4:30 PM', status: 'new' }]), [])
    expect(got.rows.map((r) => r.status)).toEqual(['gone', 'new'])
  })

  it('still takes off a listed clock time the page no longer gives', () => {
    expect(keepUnread(update([{ day: 'sun', time: '4:30 PM' }]), []).rows[0].status).toBe('gone')
  })

  it('keeps a minyan the page gives that day only in words', () => {
    const got = keepUnread(update([{ day: 'sun', time: '4:30 PM' }]), [{ tefillah: 'mincha_maariv', days: ['sun'] }])
    expect(got.rows[0].status).toBe('kept')
  })
})
