import { describe, expect, it } from 'vitest'
import { isFeedback, NOT_AN_UPDATE } from './sentFeedback'

// Tracker 115: Tell us takes feedback too; the read sorts it to Feedback.
describe('isFeedback', () => {
  it('is a message whose read left only "Not an update" lines and filed nothing', () => {
    expect(isFeedback({ left: [`${NOT_AN_UPDATE}: thanks`], submissionIds: [] })).toBe(true)
    expect(isFeedback({ left: [`${NOT_AN_UPDATE}: thanks`, `${NOT_AN_UPDATE}.`], submissionIds: [] })).toBe(true)
  })

  it('is not one that filed something, left something else, or left nothing', () => {
    expect(isFeedback({ left: [`${NOT_AN_UPDATE}: thanks`], submissionIds: ['s1'] })).toBe(false)
    expect(isFeedback({ left: [`${NOT_AN_UPDATE}: thanks`, 'Which place? A or B'], submissionIds: [] })).toBe(false)
    expect(isFeedback({ left: [], submissionIds: [] })).toBe(false)
  })
})
