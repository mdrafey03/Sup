import { describe, expect, it } from 'vitest'
import { muscleLevels, muscleVolume, musclesFor } from '@/lib/muscles'
import type { DayEntry } from '@/lib/today-story'

describe('exercise to muscles', () => {
  it('reads common gym names', () => {
    expect(musclesFor('Lat Pulldown').primary).toEqual(['lats'])
    expect(musclesFor('Seated cable row').primary).toEqual(['lats', 'upperBack'])
    expect(musclesFor('Face pull').primary).toEqual(['rearDelts'])
    expect(musclesFor('Incline DB bench press').primary).toEqual(['chest'])
    expect(musclesFor('Barbell curl').primary).toEqual(['biceps'])
    expect(musclesFor('Leg curl').primary).toEqual(['hamstrings'])
    expect(musclesFor('Squat (Smith machine)').primary).toEqual(['quads', 'glutes'])
    expect(musclesFor('Rope tricep pushdown').primary).toEqual(['triceps'])
    expect(musclesFor('Romanian deadlift').primary).toEqual(['hamstrings', 'glutes'])
    expect(musclesFor('Standing calf raise').primary).toEqual(['calves'])
    expect(musclesFor('Lateral raise').primary).toEqual(['sideDelts'])
    expect(musclesFor('Leg extension').primary).toEqual(['quads'])
    expect(musclesFor('Something new').primary).toEqual([])
  })
})

describe('weekly volume to levels', () => {
  const day = (date: string, names: [string, string, string][]): DayEntry => ({
    date,
    week: '2026-12-14',
    day: 1,
    fitness: { type: 'pull', burn: '', steps: '', notes: '', cardio: [], strength: names.map(([name, w, r]) => ({ id: name, name, sets: [{ w, r }, { w, r }] })) },
  })

  it('lights the muscles trained hardest, within the dates asked', () => {
    const days = [day('2026-12-14', [['Lat pulldown', '55', '10'], ['Barbell curl', '30', '10']]), day('2026-12-01', [['Squat', '100', '5']])]
    const v = muscleVolume(days, '2026-12-08', '2026-12-14')
    expect(v.lats).toBe(1100)
    expect(v.biceps).toBe(550 + 600)
    expect(v.quads).toBe(0)
    const levels = muscleLevels(v)
    expect(levels).toMatchObject({ lats: 2, biceps: 2, rearDelts: 2, forearms: 1, quads: 0, chest: 0 })
    expect(Object.values(muscleLevels(muscleVolume([], '2026-01-01', '2026-12-31'))).every((l) => l === 0)).toBe(true)
  })
})
