import type { DailyLogData, NutritionPlan, TrainingPlan } from './coaching-api'
import { sessionFor } from './checkin-summary'
import { num } from './metrics'

/** The client's day as four short steps, and how full the day's hourglass is. */

export type StepId = 'morning' | 'training' | 'food' | 'water'

const share = (parts: boolean[]) => (parts.length ? parts.filter(Boolean).length / parts.length : 1)

export const mealsWithOptions = (nutrition: NutritionPlan | null) => nutrition?.meals.filter((m) => m.options.some((o) => o.text.trim())) ?? []

/** How much of each step is filled in, 0 to 1. Steps the coach hasn't planned aren't shown. */
export function daySteps(log: DailyLogData, date: string, training: TrainingPlan | null, nutrition: NutritionPlan | null): { id: StepId; done: number }[] {
  const has = (v: string | undefined) => num(v) !== null
  const steps: { id: StepId; done: number }[] = [
    { id: 'morning', done: share([has(log.weight), has(log.sleep), Object.values(log.ratings ?? {}).some((v) => v !== undefined)]) },
  ]
  // A rest day has nothing to log, so it isn't a step that can be left undone.
  const session = sessionFor(training, date)
  if (session) {
    const logged = session.exercises.filter((ex) => log.training?.sets?.[ex.id]?.some((s) => s.r)).length
    const said = log.training?.done !== undefined
    steps.push({ id: 'training', done: said || !session.exercises.length ? Number(said) : logged / session.exercises.length })
  }
  const meals = mealsWithOptions(nutrition)
  if (meals.length)
    steps.push({ id: 'food', done: share(meals.map((m) => Boolean(log.food?.[m.id]?.option || log.food?.[m.id]?.other?.trim() || has(log.food?.[m.id]?.kcal)))) })
  steps.push({ id: 'water', done: share([(num(log.water) ?? 0) > 0, has(log.steps)]) })
  return steps
}

/** Fills only the empty sets with last time's numbers; anything already typed stays. */
export function fillFromLast(current: { w: string; r: string }[], last: { w: string; r: string }[], count: number) {
  return Array.from({ length: count }, (_, i) => {
    const now = current[i]
    const before = last[Math.min(i, last.length - 1)]
    return now?.w || now?.r ? now : { w: before?.w ?? '', r: before?.r ?? '' }
  })
}
