import { describe, expect, it } from 'vitest'
import { blankFitnessDay, blankMember, blankWeek } from '@/lib/factory'
import { addDays, dayIndexOf, weekKeyOf } from '@/lib/dates'
import { nutritionTargets, stepsForWeightGoal } from '@/lib/nutrition-targets'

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

  it('works out steps from a weekly weight goal', () => {
    const m = rafey('81.9', '20')
    const plan = stepsForWeightGoal(m, WEEK, 81)!
    expect(plan.kgToLose).toBe(0.9)
    expect(plan.deficitPerDay).toBe(990)
    expect(plan.stepsPerDay).toBeGreaterThan(12000)
    expect(plan.aggressive).toBe(true) // 0.9 kg is over 1% of 81.9 kg in a week
    const gentle = stepsForWeightGoal(m, WEEK, 81.4)!
    expect(gentle.stepsPerDay).toBeLessThan(plan.stepsPerDay)
    expect(gentle.aggressive).toBe(false)
  })

  it('feeds the weekly steps goal and the daily plan when no steps target is typed', async () => {
    const { resolveGoals } = await import('@/lib/goals')
    const { autoTargets } = await import('@/lib/daily')
    const m = rafey('81.9', '20')
    m.goals.weekly[WEEK] = { weight: { target: '81' } }
    const steps = resolveGoals(m, 'weekly', WEEK).find((g) => g.metric.id === 'steps')!
    expect(steps.isAutoTarget).toBe(true)
    expect(autoTargets(m, WEEK, 1).steps).toBe(Math.round(steps.target! / 7 / 500) * 500)
    m.goals.weekly[WEEK].steps = { target: '70000' }
    const typed = resolveGoals(m, 'weekly', WEEK).find((g) => g.metric.id === 'steps')!
    expect(typed.target).toBe(70000)
    // The automatic value is still known, for the “Use auto target” button.
    expect(typed.autoTargetValue).toBe(steps.target)
  })

  it('waits for a weight', () => {
    expect(nutritionTargets(blankMember('New'), WEEK)).toBeNull()
  })
})
