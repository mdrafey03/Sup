import { describe, expect, it } from 'vitest'
import { blankMember } from '@/lib/factory'
import { allDays, bodyFatGoal, bodyFatRoad, coverStory, dayTitle, headlineLift, lastDays, liftRows, roadProgress, topSet } from '@/lib/today-story'
import type { Exercise, FitnessDay, Member } from '@/lib/types'

const ex = (name: string, sets: [string, string][], kind?: 'cardio'): Exercise => ({ id: name, name, kind, sets: sets.map(([w, r]) => ({ w, r })) })
const day = (type: string, strength: Exercise[], extra: Partial<FitnessDay> = {}): FitnessDay => ({ type, burn: '', steps: '', notes: '', strength, cardio: [], ...extra })

function member(): Member {
  const m = blankMember('Rafey')
  const week = (key: string) => (m.weeks[key] ??= { fitness: {}, nutrition: {}, physique: {}, instagram: {}, photos: {}, content: {}, finalized: false, finalizedAt: null })
  // Mon 30 Nov: pull, 50 × 10. Mon 7 Dec: pull, 50 × 10 again. Mon 14 Dec: pull, 55 × 10.
  week('2026-11-30').fitness[1] = day('pull', [ex('Lat pulldown', [['45', '10'], ['50', '10']]), ex('Barbell curl', [['30', '10']])], { sleep: '6.5' })
  week('2026-12-07').fitness[1] = day('pull', [ex('Lat Pulldown ', [['50', '10']]), ex('Barbell curl', [['30', '10']])], { sleep: '5.7' })
  week('2026-12-14').fitness[1] = day('pull', [ex('lat pulldown', [['55', '10'], ['50', '12']]), ex('Barbell curl', [['30', '10']]), ex('Treadmill', [['', '']], 'cardio')], {
    sleep: '7.3',
    recovery: '78',
  })
  week('2026-12-14').fitness[2] = day('', [], { sleep: '8', recovery: '81', plan: { targets: {}, habits: [], session: 'legs' } })
  // Body fat falls 0.5 a week from 24.
  ;['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14'].forEach((k, i) => {
    week(k).physique = { bf: String(24 - i * 0.5) }
  })
  return m
}

describe('lifts', () => {
  it('finds the heaviest set with reps done', () => {
    expect(topSet(ex('x', [['40', '10'], ['50', '8'], ['50', '10'], ['', '12']]))).toEqual({ w: 50, r: 10 })
    expect(topSet(ex('x', [['', '']]))).toBeNull()
  })

  it('compares with the last time at the same reps, matching names loosely', () => {
    const days = allDays(member())
    const session = days.find((d) => d.date === '2026-12-14')!
    const rows = liftRows(days, session)
    expect(rows.map((r) => r.name)).toEqual(['lat pulldown', 'Barbell curl'])
    expect(rows[0].change).toBe(5)
    expect(rows[0].history.map((h) => `${h.w}x${h.r}@${h.sleep}`)).toEqual(['50x10@6.5', '50x10@5.7', '55x10@7.3'])
    expect(rows[1].change).toBe(0)
    expect(headlineLift(rows)?.name).toBe('lat pulldown')
  })
})

describe('cover line', () => {
  it('names the day from the session, the plan, or falls back to the greeting', () => {
    expect(dayTitle('pull')).toBe('Pull day')
    expect(dayTitle('Leg day')).toBe('Leg day')
    expect(dayTitle('  ')).toBeNull()
    const days = allDays(member())
    const onSessionDay = coverStory(days, '2026-12-14', 'Good evening')
    expect(onSessionDay).toMatchObject({ title: 'Pull day', isToday: true, sleep: 7.3, recovery: 78 })
    expect(onSessionDay.lift?.top).toEqual({ w: 55, r: 10 })
    expect(coverStory(days, '2026-12-15', 'Good morning')).toMatchObject({ title: 'Legs day', isToday: false })
    expect(coverStory(days, '2026-12-17', 'Good morning').title).toBe('Good morning')
    expect(coverStory([], '2026-12-17', 'Hi').session).toBeNull()
  })

  it('collects the last days of a field, gaps as null', () => {
    const days = allDays(member())
    expect(lastDays(days, '2026-12-15', 3, 'recovery')).toEqual([null, 78, 81])
  })
})

describe('road to the body-fat goal', () => {
  it('measures progress and forecasts the goal date from the recent pace', () => {
    const m = member()
    const road = bodyFatRoad(m, '2026-12-20')!
    expect(road).toMatchObject({ start: 24, current: 21, goal: 12, day: 49 })
    expect(roadProgress(road)).toBeCloseTo(0.25)
    // 9 points to go at 0.5 a week = 126 days after 14 Dec.
    expect(road.forecast).toBe('2027-04-19')
  })

  it('uses the latest body-fat target when one is set', () => {
    const m = member()
    m.goals.monthly['2026-12'] = { bf: { target: '10' } }
    expect(bodyFatGoal(m)).toBe(10)
  })

  it('has no forecast when not heading down, and nothing without measurements', () => {
    const m = member()
    m.weeks['2026-12-14'].physique = { bf: '25' }
    expect(bodyFatRoad(m, '2026-12-20')?.forecast).toBeNull()
    expect(bodyFatRoad(blankMember('X'), '2026-12-20')).toBeNull()
  })
})
