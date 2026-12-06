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
