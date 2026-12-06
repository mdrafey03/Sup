import { describe, expect, it } from 'vitest'
import { projectTo, trendWord } from '@/lib/insights'

describe('insights', () => {
  it('reads 7-day against 28-day averages in words', () => {
    expect(trendWord(11000, 10000)).toBe('steady')
    expect(trendWord(11500, 10000)).toBe('above usual')
    expect(trendWord(8000, 10000)).toBe('below usual')
    expect(trendWord(null, 10000)).toBe('new')
  })

  it('projects when a falling trend reaches the goal', () => {
    const points = ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23'].map((week, i) => ({ week, value: 16 - i * 0.5 }))
    const p = projectTo(points, 12)!
    expect(p.perWeek).toBeCloseTo(-0.5)
    // 14.5 % on 23 Nov, 2.5 points to go at 0.5 a week: five weeks later.
    expect(p.eta?.toDateString()).toBe(new Date(2026, 11, 28).toDateString())
  })

  it('gives no date when moving away from the goal', () => {
    const points = ['2026-11-02', '2026-11-09', '2026-11-16'].map((week, i) => ({ week, value: 14 + i * 0.3 }))
    expect(projectTo(points, 12)?.eta).toBeNull()
  })
})

describe('recovery', () => {
  it('flags a raised resting heart rate after a short night', async () => {
    const { blankMember, blankWeek, blankFitnessDay } = await import('@/lib/factory')
    const { recovery } = await import('@/lib/insights')
    const { weekKeyOf, dayIndexOf, addDays } = await import('@/lib/dates')
    const member = blankMember('T')
    const today = new Date(2026, 11, 6)
    for (let i = 0; i < 28; i++) {
      const d = addDays(today, -i)
      const w = (member.weeks[weekKeyOf(d)] ??= blankWeek())
      w.fitness[dayIndexOf(d)] = { ...blankFitnessDay(), sleep: i === 0 ? '5.5' : '7.5', rhr: i === 0 ? '66' : '58' }
    }
    const r = recovery(member, today)
    expect(r.rhrTrend).toBe('above usual')
    expect(r.note).toMatch(/lighter/)
  })
})

describe('sleep in the scorecard', () => {
  it('rates average sleep against 7 hours', async () => {
    const { blankMember, blankWeek, blankFitnessDay } = await import('@/lib/factory')
    const { scorecard } = await import('@/lib/report')
    const member = blankMember('T')
    member.weeks['2026-11-23'] = blankWeek()
    for (const d of [1, 2, 3, 4, 5, 6, 7] as const) member.weeks['2026-11-23'].fitness[d] = { ...blankFitnessDay(), sleep: '7' }
    const sleep = scorecard(member, 'weekly', '2026-11-23', new Date(2026, 11, 31)).find((i) => i.id === 'sleep')!
    expect(sleep.actual).toBe('7 h a night')
    expect(sleep.rating).toBe('star')
  })
})
