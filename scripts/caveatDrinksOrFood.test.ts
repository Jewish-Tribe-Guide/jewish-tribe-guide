import { describe, expect, it } from 'vitest'
import { guessKind, planFields } from './caveat-drinks-or-food.mjs'
import { kindQuestion } from '../src/lib/kosherQuestions'

// The user, Dec 7: a row says "Some drinks not certified" or "Some food not
// certified", so live's Food page needs the question and its places a pick.
describe('caveat-drinks-or-food', () => {
  const cert = { key: 'kosherCert', label: 'Kosher Certification', type: 'select', caveat: { flagField: 'kosherPartial', noteField: 'kosherNote' } }
  const flag = { key: 'kosherPartial', label: 'Everything here is kosher', type: 'boolean', renderAs: 'hidden' }
  const note = { key: 'kosherNote', label: 'What isn’t kosher?', type: 'textarea', renderAs: 'hidden' }

  it('asks it right after the yes/no, as the app does, and ties it to the hechsher', () => {
    const plan = planFields([cert, flag, note])!
    expect(plan.fields.map((f: { key: string }) => f.key)).toEqual(['kosherCert', 'kosherPartial', 'kosherPartialKind', 'kosherNote'])
    expect(plan.fields[0].caveat).toEqual({ flagField: 'kosherPartial', noteField: 'kosherNote', kindField: 'kosherPartialKind' })
    expect(plan.fields[2]).toEqual(kindQuestion())
  })

  it('changes nothing that has it, or has no caveat', () => {
    expect(planFields(planFields([cert, flag, note])!.fields)).toBeNull()
    expect(planFields([{ ...cert, caveat: undefined }])).toBeNull()
  })

  it('guesses from the place’s own note, for a person to check', () => {
    expect(guessKind('Alcohol is not under supervision')).toBe('drinks')
    expect(guessKind('Sodas are not certified')).toBe('drinks')
    expect(guessKind('Only Plain/Salt Pretzels are kosher')).toBe('food')
    expect(guessKind(undefined)).toBe('food')
  })
})
