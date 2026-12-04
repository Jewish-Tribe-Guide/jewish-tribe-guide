import { describe, expect, it } from 'vitest'
import { changeAnswers, minyanAnswers } from './changeView'
import type { Minyan } from '@/lib/davening'
import type { CategoryField } from '@/lib/categories'
import type { FieldDiff } from '@/lib/submissionDiff'

const fields = [
  { key: 'kosherCertification', label: 'Kosher Certification', type: 'select' },
  { key: 'kosherCertificationUrl', label: 'Certification link', type: 'url' },
  { key: 'womensNotes', label: 'Women’s Notes', type: 'textarea' },
  { key: 'hours', label: 'Hours', type: 'hours' },
] as CategoryField[]

const diff = (key: string, before: string, after: string): FieldDiff => ({ key, label: key, before, after, changed: true })

// The user, Nov 2: buttons that name the change, as the boards draw them.
describe('a change’s answers on To do', () => {
  it('a short field: Change to the new, Keep the old (R5Link)', () => {
    const changed = [diff('kosherCertification', 'Keystone-K', 'IKC'), diff('kosherCertificationUrl', 'keystone-k.org', 'mekorhabracha.org/post/plnt-burger-1')]
    expect(changeAnswers({ changed, fields, rows: ['Kosher'] })).toEqual({ yes: 'Change to IKC', no: 'Keep Keystone-K' })
  })

  it('one minyan’s time: Change to it, Keep the old (E1Times)', () => {
    expect(changeAnswers({ changed: [diff('minyanim', 'a', 'b')], fields, rows: ['Usual weekday times'], minyan: { yes: 'Change to 6:35 AM', no: 'Keep 6:45 AM' } })).toEqual({ yes: 'Change to 6:35 AM', no: 'Keep 6:45 AM' })
  })

  it('new dishes: Add the 3 dishes, Don’t add them (R6After)', () => {
    expect(changeAnswers({ changed: [diff('dishes', '', 'x')], fields, rows: ['Main dishes'], items: { added: ['Pizza', 'Calzones', 'Salads'], removed: [], noun: 'dish' } })).toEqual({ yes: 'Add the 3 dishes', no: 'Don’t add them' })
    expect(changeAnswers({ changed: [diff('dishes', '', 'x')], fields, rows: ['Main dishes'], items: { added: ['Pizza'], removed: [], noun: 'dish' } })).toEqual({ yes: 'Add Pizza', no: 'Don’t add it' })
  })

  it('a long field: Update it by name, Don’t update (R1Women)', () => {
    expect(changeAnswers({ changed: [diff('womensNotes', 'To make an appointment', 'To make an appointment, call')], fields, rows: ['Women’s'] })).toEqual({ yes: 'Update Women’s notes', no: 'Don’t update' })
  })

  it('a short field added or taken off', () => {
    expect(changeAnswers({ changed: [diff('kosherCertification', '—', 'IKC')], fields, rows: ['Kosher'] })).toEqual({ yes: 'Add IKC', no: 'Don’t add it' })
    expect(changeAnswers({ changed: [diff('kosherCertification', 'IKC', '—')], fields, rows: ['Kosher'] })).toEqual({ yes: 'Remove IKC', no: 'Keep IKC' })
  })

  it('several fields over several rows: Update the listing', () => {
    const changed = [diff('hours', 'Sun 9–5', 'Sun 10–5'), diff('womensNotes', 'a', 'b')]
    expect(changeAnswers({ changed, fields, rows: ['Hours', 'Women’s'] })).toEqual({ yes: 'Update the listing', no: 'Don’t update' })
    expect(changeAnswers({ changed, fields, rows: ['Women’s'] })).toEqual({ yes: 'Update Women’s', no: 'Don’t update' })
    expect(changeAnswers({ changed, fields, rows: ['This week’s schedule'] }).yes).toBe('Update this week’s schedule')
  })
})

describe('a change to the usual minyanim, named (E1Times, T3c)', () => {
  const m = (id: string, time: string, days: Minyan['days'] = ['mon'], notes?: string): Minyan => ({ id, tefillah: 'shacharis', days, time, ...(notes ? { notes } : {}) })
  const was = [m('a', '6:45 AM'), m('b', '8:15 AM')]

  it('one time: Change to it, Keep the old', () => {
    expect(minyanAnswers(was, [m('a', '6:35 AM'), m('b', '8:15 AM')])).toEqual({ yes: 'Change to 6:35 AM', no: 'Keep 6:45 AM' })
  })

  it('one minyan’s days: Change to Mon–Thu, Keep Sun–Thu', () => {
    const sunThu = [m('a', '7 PM', ['sun', 'mon', 'tue', 'wed', 'thu'])]
    expect(minyanAnswers(sunThu, [m('a', '7 PM', ['mon', 'tue', 'wed', 'thu'])])).toEqual({ yes: 'Change to Mon–Thu', no: 'Keep Sun–Thu' })
  })

  it('taken off: Take it off, Keep it; two, Take the 2 off', () => {
    expect(minyanAnswers(was, [m('b', '8:15 AM')])).toEqual({ yes: 'Take it off', no: 'Keep it' })
    expect(minyanAnswers(was, [])).toEqual({ yes: 'Take the 2 off', no: 'Keep them' })
  })

  it('added: Add the minyan; two, Add the 2 minyanim', () => {
    expect(minyanAnswers(was, [...was, m('c', '9 AM', ['sun'])])).toEqual({ yes: 'Add the minyan', no: 'Don’t add it' })
    expect(minyanAnswers(was, [...was, m('c', '9 AM', ['sun']), m('d', '10 AM', ['sun'])])).toEqual({ yes: 'Add the 2 minyanim', no: 'Don’t add them' })
  })

  it('several changes: Make the 3 changes, Don’t change them', () => {
    expect(minyanAnswers(was, [m('a', '6:40 AM'), m('c', '9 AM', ['sun'])])).toEqual({ yes: 'Make the 3 changes', no: 'Don’t change them' })
  })

  it('none when nothing changed, or one minyan changed in more than one way', () => {
    expect(minyanAnswers(was, was)).toBeNull()
    expect(minyanAnswers(was, [m('a', '6:35 AM', ['tue']), m('b', '8:15 AM')])).toBeNull()
    expect(minyanAnswers(was, [m('a', '6:45 AM', ['mon'], 'Upstairs'), m('b', '8:15 AM')])).toBeNull()
  })
})
