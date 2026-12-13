import { describe, expect, it } from 'vitest'
import { buddyMessage, goalHitMessage, type BuddyInput } from '@/lib/buddy'
import type { DayReview } from '@/lib/daily'

const review = (done: number, total: number): DayReview => ({ rows: [], basis: null, habits: [], done, total, score: null })
const base = (over: Partial<BuddyInput> = {}): BuddyInput => ({
  name: 'Rafey Ahmed',
  trainer: 'Akash',
  hour: 15,
  planSent: true,
  reportSent: false,
  review: review(3, 12),
  left: {},
  ...over,
})

describe('buddyMessage', () => {
  it('asks for the morning plan, by first name and trainer', () => {
    const m = buddyMessage(base({ hour: 8, planSent: false }))
    expect(m.pose).toBe('wave')
    expect(m.text).toMatch(/Good morning, Rafey!.*Akash/)
    expect(m.action?.to).toBe('/check-in')
  })

  it('cheers when every goal is done', () => {
    const m = buddyMessage(base({ review: review(12, 12) }))
    expect(m.pose).toBe('dance')
    expect(m.text).toMatch(/12 of 12/)
  })

  it('reminds about the report in the evening', () => {
    const m = buddyMessage(base({ hour: 21 }))
    expect(m.pose).toBe('watch')
    expect(m.text).toMatch(/9 pm.*report to Akash/)
  })

  it('turns steps left into minutes of walking', () => {
    const m = buddyMessage(base({ left: { steps: 3300 } }))
    expect(m.id).toBe('steps')
    expect(m.text).toBe('3,300 steps to go. A 30-minute walk gets you there.')
  })

  it('points at protein once steps are done', () => {
    const m = buddyMessage(base({ left: { steps: 0, protein: 26 } }))
    expect(m.text).toMatch(/Protein is 26 g short/)
  })

  it('goes to sleep late at night', () => {
    expect(buddyMessage(base({ hour: 23, reportSent: true })).pose).toBe('sleepy')
    expect(buddyMessage(base({ hour: 1 })).action?.label).toBe('Send report')
  })

  it('falls back to "your trainer" and a friendly default', () => {
    const m = buddyMessage(base({ hour: 11, trainer: '', review: review(1, 12) }))
    expect(m.text).toBe("You've got this, Rafey. One goal at a time.")
    expect(buddyMessage(base({ hour: 21, trainer: '' })).text).toMatch(/your trainer/)
  })
})

describe('goalHitMessage', () => {
  it('dances for a single goal with the running count', () => {
    const m = goalHitMessage(['Steps'], 7, 12, 'Rafey')
    expect(m.pose).toBe('dance')
    expect(m.text).toBe('Steps, done! 🎉 7 of 12 goals done.')
  })

  it('counts several at once and celebrates the full set', () => {
    expect(goalHitMessage(['Steps', 'Protein'], 8, 12, 'Rafey').text).toMatch(/^2 goals done!/)
    expect(goalHitMessage(['Water'], 12, 12, 'Rafey Ahmed').text).toMatch(/12 of 12\. Every goal done today\. You did great, Rafey!/)
  })
})
