import { describe, expect, it } from 'vitest'
import { blankFitnessDay, blankMember, blankWeek } from '@/lib/factory'
import { highlights, instagramForMonth, periodTotals, rate, scorecard, weeksOfMonth } from '@/lib/report'
import { datesInWeek } from '@/lib/dates'
import type { DayIndex, Member } from '@/lib/types'

const WEEK = '2026-11-23' // a Monday

function memberWithSteps(steps: Partial<Record<DayIndex, string>>): Member {
  const member = blankMember('Test')
  const week = blankWeek()
  for (const [day, value] of Object.entries(steps)) {
    week.fitness[Number(day) as DayIndex] = { ...blankFitnessDay(), steps: value }
  }
  member.weeks[WEEK] = week
  return member
}

describe('rating', () => {
  it('gives a star from 95 %, flags under 50 % as needing work', () => {
    expect(rate(95)).toBe('star')
    expect(rate(120)).toBe('star')
    expect(rate(94.9)).toBe('good')
    expect(rate(75)).toBe('good')
    expect(rate(60)).toBe('fair')
    expect(rate(49)).toBe('work')
    expect(rate(null)).toBe('none')
  })

  it('treats a limit the other way round', () => {
    expect(rate(90, true)).toBe('star')
    expect(rate(108, true)).toBe('good')
    expect(rate(140, true)).toBe('work')
  })
})

describe('scorecard', () => {
  it('uses 10,000 steps a day when no goal is set', () => {
    const member = memberWithSteps({ 1: '10000', 2: '10000', 3: '10000', 4: '10000', 5: '10000', 6: '9000', 7: '9000' })
    const steps = scorecard(member, 'weekly', WEEK, new Date(2026, 11, 31)).find((i) => i.id === 'steps')!
    expect(steps.target).toBe('70,000')
    expect(Math.round(steps.pct!)).toBe(97)
    expect(steps.rating).toBe('star')
    expect(steps.note).toMatch(/Default/)
  })

  it('judges a week in progress on the days lived so far', () => {
    const member = memberWithSteps({ 1: '6000', 2: '6000' })
    // Tuesday evening: two of seven days have happened.
    const steps = scorecard(member, 'weekly', WEEK, new Date(2026, 10, 24, 20)).find((i) => i.id === 'steps')!
    expect(steps.target).toBe('20,000')
    expect(steps.rating).toBe('fair')
  })

  it('uses the Goals target when there is one', () => {
    const member = memberWithSteps({ 1: '50000' })
    member.goals.weekly[WEEK] = { steps: { target: '50000' } }
    const steps = scorecard(member, 'weekly', WEEK, new Date(2026, 11, 31)).find((i) => i.id === 'steps')!
    expect(steps.rating).toBe('star')
    expect(steps.note).toBeUndefined()
  })

  it('puts stars under went well and misses under to improve', () => {
    const member = memberWithSteps({ 1: '70000' })
    const items = scorecard(member, 'weekly', WEEK, new Date(2026, 11, 31))
    const { wentWell, toImprove } = highlights(items, [], [])
    expect(wentWell.some((t) => t.startsWith('Steps'))).toBe(true)
    expect(toImprove.some((t) => t.startsWith('Food logged'))).toBe(true)
  })
})

describe('periods', () => {
  it('totals any range of days', () => {
    const member = memberWithSteps({ 1: '1000', 7: '2000' })
    const t = periodTotals(member, datesInWeek(WEEK), new Date(2026, 11, 31))
    expect(t.steps).toBe(3000)
    expect(t.daily).toHaveLength(7)
  })

  it('lists the weeks that touch a month', () => {
    // December 2026 starts on a Tuesday and ends on a Thursday.
    const weeks = weeksOfMonth('2026-12')
    expect(weeks[0]).toBe('2026-11-30')
    expect(weeks[weeks.length - 1]).toBe('2026-12-28')
    expect(weeks).toHaveLength(5)
  })

  it('sums Instagram over the weeks of a month', () => {
    const member = blankMember('Test')
    member.weeks['2026-11-30'] = { ...blankWeek(), instagram: { followers: '1000', reels: '5', stories: '10' } }
    member.weeks['2026-12-07'] = { ...blankWeek(), instagram: { followers: '1100', reels: '6', stories: '12' } }
    const ig = instagramForMonth(member, '2026-12')
    expect(ig.followersStart).toBe(1000)
    expect(ig.followersEnd).toBe(1100)
    expect(ig.reels).toBe(11)
    expect(ig.stories).toBe(22)
  })
})
