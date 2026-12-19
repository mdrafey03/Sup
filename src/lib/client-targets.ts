import type { IntakeData } from './coaching-api'

/**
 * Suggested daily targets for a coaching client, from their intake. Unlike the owner's
 * own targets (which use body fat), new clients rarely know their body fat, so this uses
 * the Mifflin–St Jeor equation from weight, height, age and gender:
 *   BMR = 10·kg + 6.25·cm − 5·age + 5 (men) / −161 (women) / −78 (not given: the midpoint)
 * times an activity factor from daily steps and training days, then adjusted for the goal.
 * The coach can type over every number.
 */

export interface SuggestedTargets {
  kcal: number
  protein: number
  carbs: number
  fat: number
  fiber: number
  water: number
  steps: number
  /** One plain sentence on how the numbers were worked out. */
  basis: string
}

const num = (v: unknown) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(',', '.')) : NaN
  return Number.isFinite(n) && n > 0 ? n : null
}
const round = (n: number, step: number) => Math.round(n / step) * step

function sexOffset(gender: unknown) {
  const g = String(gender ?? '').trim().toLowerCase()
  if (/^(m|male|man|पुरुष|लड़का|आदमी)/.test(g)) return { offset: 5, label: 'male' }
  if (/^(f|female|woman|महिला|स्त्री|लड़की|औरत)/.test(g)) return { offset: -161, label: 'female' }
  return { offset: -78, label: 'gender not given' }
}

/** 1.2 sitting most of the day, up to 1.55 for 10k+ steps; more for 4+ training days. */
export function activityFactor(steps: number | null, trainingDays: number | null) {
  const s = steps ?? 5000
  let f = s < 5000 ? 1.2 : s < 7500 ? 1.375 : s < 10000 ? 1.45 : 1.55
  const d = trainingDays ?? 0
  if (d >= 4) f += 0.1
  else if (d >= 2) f += 0.05
  return Math.round(f * 1000) / 1000
}

export function suggestTargets(intake: IntakeData | null | undefined): SuggestedTargets | null {
  if (!intake) return null
  const kg = num(intake.about?.weight)
  const cm = num(intake.about?.height)
  const age = num(intake.about?.age)
  if (!kg || !cm || !age) return null
  const sex = sexOffset(intake.about?.gender)
  const bmr = 10 * kg + 6.25 * cm - 5 * age + sex.offset
  const factor = activityFactor(num(intake.lifestyle?.steps), num(intake.training?.days))
  const maintenance = bmr * factor
  const goal = String(intake.goal?.main ?? '')
  const adjust = goal === 'fat' ? -0.2 : goal === 'muscle' ? 0.1 : 0
  const kcal = round(maintenance * (1 + adjust), 50)
  const proteinPerKg = goal === 'fat' ? 2.2 : 2.0
  const protein = round(kg * proteinPerKg, 5)
  const fat = round((kcal * 0.25) / 9, 5)
  const carbs = Math.max(0, round((kcal - protein * 4 - fat * 9) / 4, 5))
  const fiber = round((kcal / 1000) * 14, 1)
  const trainingDays = num(intake.training?.days) ?? 0
  const water = Math.round(((kg * 35) / 1000 + (trainingDays > 0 ? 0.5 : 0)) * 10) / 10
  const steps = goal === 'fat' ? 10000 : 8000
  const goalText = goal === 'fat' ? '20% under maintenance for fat loss' : goal === 'muscle' ? '10% over maintenance for muscle gain' : 'at maintenance'
  const basis = `From ${kg} kg, ${cm} cm, ${age} years (${sex.label}): maintenance about ${round(maintenance, 50)} kcal (activity ×${factor}), set ${goalText}. Protein ${proteinPerKg} g per kg, fat 25% of calories, carbs the rest.`
  return { kcal, protein, carbs, fat, fiber, water, steps, basis }
}
