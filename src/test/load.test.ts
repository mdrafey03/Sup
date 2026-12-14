import { describe, expect, it } from 'vitest'
import { blankFitnessDay, blankMember, blankWeek } from '@/lib/factory'
import { addDays, dayIndexOf, weekKeyOf } from '@/lib/dates'
import { loadSummary, proteinSpread, sessionLoad, weightTrend } from '@/lib/load'
import type { Member } from '@/lib/types'

const today = new Date(2026, 11, 20, 12)

function withDays(fill: (daysAgo: number) => Partial<ReturnType<typeof blankFitnessDay>> | null): Member {
  const m = blankMember('Rafey')
  for (let i = 0; i < 28; i++) {
    const date = addDays(today, -i)
    const extra = fill(i)
    if (!extra) continue
    const w = (m.weeks[weekKeyOf(date)] ??= blankWeek())
    w.fitness[dayIndexOf(date)] = { ...blankFitnessDay(), ...extra }
  }
  return m
}

describe('training load', () => {
  it('is session RPE × minutes, using cardio minutes when none are typed', () => {
    expect(sessionLoad({ ...blankFitnessDay(), minutes: '60', checkIn: { ratings: { intensity: 7 } } })).toBe(420)
    expect(sessionLoad({ ...blankFitnessDay(), checkIn: { ratings: { intensity: 7 } } })).toBeNull()
  })

  it('reads a steady month as the sweet spot and a heavy last week as a spike', () => {
    const steady = withDays((i) => (i % 7 < 5 ? { minutes: '60', checkIn: { ratings: { intensity: 7 } } } : null))
    const s = loadSummary(steady, today)
    expect(s.zone).toBe('sweet')
    expect(s.ratio).toBeCloseTo(1, 1)

    const spike = withDays((i) => (i % 7 < 5 ? { minutes: i < 7 ? '150' : '60', checkIn: { ratings: { intensity: i < 7 ? 9 : 6 } } } : null))
    expect(loadSummary(spike, today).zone).toBe('spike')
  })

  it('waits for enough history before giving a ratio', () => {
    const fresh = withDays((i) => (i < 3 ? { minutes: '60', checkIn: { ratings: { intensity: 7 } } } : null))
    expect(loadSummary(fresh, today)).toMatchObject({ ratio: null, zone: 'building' })
  })
})

describe('weight trend', () => {
  it('averages the last 7 mornings against the 7 before', () => {
    const m = withDays((i) => (i < 14 ? { weight: String(i < 7 ? 81.8 : 82.4) } : null))
    expect(weightTrend(m, today)).toMatchObject({ avg: 81.8, prevAvg: 82.4, change: -0.6, count: 7 })
  })
})

describe('protein spread', () => {
  it('counts meals with about 0.25 g/kg and at least 20 g', () => {
    const day = {
      meals: {
        breakfast: [{ id: 'a', name: 'Eggs', cal: '300', pro: '24', carb: '2', fat: '20', fiber: '0' }],
        lunch: [{ id: 'b', name: 'Dal rice', cal: '600', pro: '14', carb: '90', fat: '10', fiber: '8' }],
        dinner: [{ id: 'c', name: 'Chicken', cal: '500', pro: '45', carb: '20', fat: '12', fiber: '3' }],
      },
      supplements: {},
    }
    expect(proteinSpread(day, 82)).toMatchObject({ threshold: 21, hits: 2 })
    expect(proteinSpread(day, 82).meals).toHaveLength(3)
  })
})
