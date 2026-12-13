import { describe, expect, it } from 'vitest'
import { blankFitnessDay, blankMember, blankWeek } from '@/lib/factory'
import { addDays, dayIndexOf, weekKeyOf } from '@/lib/dates'
import { nutritionTargets } from '@/lib/nutrition-targets'

const WEEK = '2026-12-14'

function rafey(weight = '78', bf = '14') {
  const m = blankMember('Rafey')
  m.weeks[WEEK] = { ...blankWeek(), physique: { weight, bf } }
  return m
}

describe('automatic nutrition targets', () => {
  it('works everything out from weight and body fat', () => {
    const t = nutritionTargets(rafey(), WEEK, new Date(2026, 11, 15))!
    // Lean mass 67.08 kg → BMR 1819 → maintenance ×1.55 ≈ 2820.
    expect(t.bmr).toBe(1819)
    expect(t.source).toBe('estimate')
    expect(t.calories).toBe(2250)
    expect(t.protein).toBe(180)
    // 25% of 2,250 kcal = 62.5 g fat → 65; carbs = (2250 − 180×4 − 65×9) / 4 ≈ 235.
    expect(t.fat).toBe(65)
    expect(t.carbs).toBe(235)
    expect(t.burn).toBe(2800)
  })

  it('follows the weight down', () => {
    const heavy = nutritionTargets(rafey('82', '18'), WEEK, new Date(2026, 11, 15))!
    const light = nutritionTargets(rafey('76', '12'), WEEK, new Date(2026, 11, 15))!
    expect(light.protein).toBeLessThan(heavy.protein)
  })

  it('uses WHOOP’s measured calories for maintenance when there are enough days', () => {
    const m = rafey()
    m.whoop = { linkId: 'x', authUrl: '', createdAt: '' }
    const today = new Date(2026, 11, 15)
    for (let i = 1; i <= 7; i++) {
      const d = addDays(today, -i)
      const w = (m.weeks[weekKeyOf(d)] ??= blankWeek())
      w.fitness[dayIndexOf(d)] = { ...blankFitnessDay(), burn: '3100' }
    }
    const t = nutritionTargets(m, WEEK, today)!
    expect(t.source).toBe('whoop')
    expect(t.maintenance).toBe(3100)
    expect(t.calories).toBe(2500)
  })

  it('waits for a weight', () => {
    expect(nutritionTargets(blankMember('New'), WEEK)).toBeNull()
  })
})
