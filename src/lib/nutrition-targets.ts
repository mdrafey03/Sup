import { addDays, dayIndexOf, fromDateKey, weekKeyOf } from './dates'
import { num, valueAsOf } from './metrics'
import type { Member, WeekKey } from './types'

/**
 * Nutrition targets worked out from the latest logged weight (and body fat when known),
 * so they follow the person down as they lean out. Typed targets always win; these fill
 * every gap.
 *
 * - Maintenance (TDEE): the average of WHOOP's measured daily calories over the last two
 *   weeks when there are enough days; otherwise BMR × 1.55 (training about five days a
 *   week). BMR is Katch–McArdle (370 + 21.6 × lean kg) with body fat, or 22 kcal per kg.
 * - Calories to eat: 20 % under maintenance, inside the 15–25 % range that keeps muscle
 *   while losing about 0.5–1 % of body weight a week.
 * - Protein 2.3 g per kg (ISSN, for a cut); fat 25 % of calories; carbs the rest;
 *   fiber 14 g per 1,000 kcal.
 * - Calories to burn: at least maintenance, so the deficit comes from eating less, not
 *   from moving less.
 */

export const DEFICIT = 0.2
export const PROTEIN_G_PER_KG = 2.3
const FAT_SHARE = 0.25
const ACTIVITY = 1.55
const WHOOP_DAYS_NEEDED = 5

export interface NutritionTargets {
  weight: number
  bodyFat: number | null
  bmr: number
  maintenance: number
  /** Where maintenance came from. */
  source: 'whoop' | 'estimate'
  calories: number
  protein: number
  fat: number
  carbs: number
  fiber: number
  burn: number
}

const round = (n: number, step: number) => Math.round(n / step) * step

/** Average of WHOOP's whole-day calories over the 14 days before `asOf`. */
function measuredMaintenance(member: Member, asOf: Date, bmr: number) {
  if (!member.whoop) return null
  const values: number[] = []
  for (let i = 1; i <= 14; i++) {
    const date = addDays(asOf, -i)
    const burn = num(member.weeks[weekKeyOf(date)]?.fitness[dayIndexOf(date)]?.burn)
    // WHOOP's figure is the whole day, resting included, so it is never below BMR.
    if (burn !== null && burn >= bmr * 0.9) values.push(burn)
  }
  return values.length >= WHOOP_DAYS_NEEDED ? values.reduce((a, b) => a + b, 0) / values.length : null
}

/** Today's targets for the person, as of the given week. Null until a weight is known. */
export function nutritionTargets(member: Member, week: WeekKey, asOf = new Date(Math.min(Date.now(), addDays(fromDateKey(week), 7).getTime()))): NutritionTargets | null {
  const weight = valueAsOf(member, 'weight', week) ?? num(member.weight)
  if (!weight) return null
  const bodyFat = valueAsOf(member, 'bf', week) ?? num(member.bf)
  const lean = bodyFat !== null ? weight * (1 - bodyFat / 100) : null
  const bmr = lean !== null ? 370 + 21.6 * lean : weight * 22
  const whoop = measuredMaintenance(member, asOf, bmr)
  const maintenance = whoop ?? bmr * ACTIVITY
  const calories = round(maintenance * (1 - DEFICIT), 50)
  const protein = round(weight * PROTEIN_G_PER_KG, 5)
  const fat = round((calories * FAT_SHARE) / 9, 5)
  const carbs = Math.max(0, round((calories - protein * 4 - fat * 9) / 4, 5))
  return {
    weight,
    bodyFat,
    bmr: Math.round(bmr),
    maintenance: Math.round(maintenance),
    source: whoop !== null ? 'whoop' : 'estimate',
    calories,
    protein,
    fat,
    carbs,
    fiber: round((calories / 1000) * 14, 1),
    burn: round(maintenance, 50),
  }
}

/** Energy in a kilogram of body fat, the standard working figure. */
export const KCAL_PER_KG = 7700
/** Steps a day assumed already in everyday life (and in measured maintenance). */
export const BASE_STEPS = 8000
const MAX_STEPS = 20000
/** Walking burns about 0.45 kcal per kg of body weight per 1,000 steps. */
const KCAL_PER_STEP_PER_KG = 0.00045

export interface StepsPlan {
  /** Steps a day to reach the weight goal, after the food deficit does its part. */
  stepsPerDay: number
  kgToLose: number
  days: number
  /** Deficit needed per day, kcal. */
  deficitPerDay: number
  /** Of that, what eating 20 % under maintenance covers. */
  fromFood: number
  /** And what the extra steps cover. */
  fromSteps: number
  /** Faster than about 1 % of body weight a week, which risks muscle. */
  aggressive: boolean
  /** The goal needs more than the 20,000-step cap: the cap is used and the gap shown. */
  shortfallPerDay: number
}

/**
 * Steps from a weight goal: the deficit the goal needs, minus what the eating target
 * already creates, covered by walking on top of an 8,000-step day.
 */
export function stepsForWeightGoal(member: Member, week: WeekKey, targetKg: number, days = 7): StepsPlan | null {
  const t = nutritionTargets(member, week)
  if (!t || targetKg >= t.weight) return null
  const kgToLose = Math.round((t.weight - targetKg) * 10) / 10
  const deficitPerDay = Math.round((kgToLose * KCAL_PER_KG) / days)
  const fromFood = Math.max(0, t.maintenance - t.calories)
  const needed = Math.max(0, deficitPerDay - fromFood)
  const perStep = KCAL_PER_STEP_PER_KG * t.weight
  const raw = BASE_STEPS + needed / perStep
  const stepsPerDay = Math.min(MAX_STEPS, Math.round(raw / 500) * 500)
  const fromSteps = Math.round((stepsPerDay - BASE_STEPS) * perStep)
  return {
    stepsPerDay,
    kgToLose,
    days,
    deficitPerDay,
    fromFood,
    fromSteps,
    aggressive: kgToLose / (days / 7) > t.weight * 0.01,
    // Only when the cap bites; rounding to 500 steps can leave a few kcal either way.
    shortfallPerDay: raw > MAX_STEPS ? Math.round(needed - fromSteps) : 0,
  }
}

/** One line explaining the numbers, for tooltips and the Goals page. */
export function targetsExplainer(t: NutritionTargets) {
  return `From ${t.weight} kg${t.bodyFat !== null ? ` at ${t.bodyFat}% body fat` : ''}: maintenance ${t.maintenance.toLocaleString('en-IN')} kcal (${
    t.source === 'whoop' ? 'measured by WHOOP' : 'estimated'
  }), eat 20% under it, protein ${PROTEIN_G_PER_KG} g per kg.`
}
