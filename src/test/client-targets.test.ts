import { describe, expect, it } from 'vitest'
import { activityFactor, suggestTargets } from '@/lib/client-targets'

describe('client target calculator', () => {
  it('works out a fat-loss client from their intake (Mifflin–St Jeor)', () => {
    // 80 kg, 178 cm, 28 y, male: BMR = 800 + 1112.5 − 140 + 5 = 1777.5
    // 8,000 steps (1.45) + 4 training days (+0.1) = 1.55 → maintenance ≈ 2755 → −20% ≈ 2204 → 2200
    const t = suggestTargets({ about: { weight: '80', height: '178', age: '28', gender: 'Male' }, lifestyle: { steps: '8000' }, training: { days: '4' }, goal: { main: 'fat' } })!
    expect(t.kcal).toBe(2200)
    expect(t.protein).toBe(175) // 2.2 g/kg
    expect(t.fat).toBe(60) // 25% of 2200 / 9 ≈ 61 → 60
    expect(t.carbs).toBe(240) // (2200 − 700 − 540) / 4 = 240
    expect(t.fiber).toBe(31)
    expect(t.water).toBe(3.3)
    expect(t.steps).toBe(10000)
    expect(t.basis).toMatch(/80 kg, 178 cm, 28 years \(male\).*20% under maintenance/)
  })

  it('adds 10% for muscle gain and uses the female equation', () => {
    // 58 kg, 162 cm, 25 y, female: 580 + 1012.5 − 125 − 161 = 1306.5; 4,000 steps 1.2 + 3 days 0.05 = 1.25 → 1633 → +10% → 1796 → 1800
    const t = suggestTargets({ about: { weight: '58', height: '162', age: '25', gender: 'महिला' }, lifestyle: { steps: '4000' }, training: { days: '3' }, goal: { main: 'muscle' } })!
    expect(t.kcal).toBe(1800)
    expect(t.protein).toBe(115) // 2.0 g/kg
    expect(t.steps).toBe(8000)
  })

  it('needs weight, height and age', () => {
    expect(suggestTargets({ about: { weight: '80', height: '178' } })).toBeNull()
    expect(suggestTargets(null)).toBeNull()
  })

  it('steps and training days set the activity factor', () => {
    expect(activityFactor(3000, 0)).toBe(1.2)
    expect(activityFactor(12000, 5)).toBe(1.65)
    expect(activityFactor(null, null)).toBe(1.375)
  })
})
