import type { DailyLogData, NutritionPlan, TrainingPlan } from '../protocol'

/**
 * The numbers the app works out from a client's logs, so they never type them twice:
 * the daily score, when check-ins are due, and the weekly/monthly summaries attached to
 * check-ins. Pure functions, tested on their own.
 */

export interface LogEntry {
  date: string
  data: DailyLogData
}

const DAY = 86_400_000
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const

export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const parseDay = (s: string) => new Date(`${s}T12:00:00`)
export const addDaysIso = (s: string, n: number) => isoDay(new Date(parseDay(s).getTime() + n * DAY))
const num = (v: unknown) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(',', '.')) : NaN
  return Number.isFinite(n) && n > 0 ? n : null
}
const avg = (list: number[]) => (list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10 : null)

/** The plan's session for a date, or null on a rest day / no plan. */
export function sessionFor(plan: TrainingPlan | null | undefined, date: string) {
  const key = WEEKDAYS[parseDay(date).getDay()]
  const day = plan?.days?.[key as keyof TrainingPlan['days']]
  return day && !day.rest && day.exercises.length > 0 ? day : null
}

/** Calories and protein eaten: ticked plan options plus anything typed in. */
export function dayIntake(log: DailyLogData, plan: NutritionPlan | null | undefined) {
  let kcal = 0
  let protein = 0
  let known = false
  for (const [mealId, entry] of Object.entries(log.food ?? {})) {
    const meal = plan?.meals.find((m) => m.id === mealId)
    const option = meal?.options.find((o) => o.id === entry.option)
    const k = num(option?.kcal) ?? 0
    const p = num(option?.protein) ?? 0
    const ok = num(entry.kcal) ?? 0
    const op = num(entry.protein) ?? 0
    if (k || p || ok || op) known = true
    kcal += k + ok
    protein += p + op
  }
  return known ? { kcal: Math.round(kcal), protein: Math.round(protein) } : null
}

/**
 * How much of the plan the day followed, 0–100: training (on training days), meals
 * logged against the plan, steps and water against their targets. Parts with no target
 * are left out; null when nothing can be judged yet.
 */
export function dayScore(log: DailyLogData | undefined, date: string, training: TrainingPlan | null | undefined, nutrition: NutritionPlan | null | undefined) {
  if (!log) return null
  const parts: number[] = []
  if (sessionFor(training, date)) {
    const sets = Object.values(log.training?.sets ?? {}).flat().filter((s) => s.r)
    parts.push(log.training?.done === true || sets.length > 0 ? 1 : 0)
  }
  const meals = nutrition?.meals.filter((m) => m.options.some((o) => o.text.trim())) ?? []
  if (meals.length) {
    const logged = meals.filter((m) => log.food?.[m.id]?.option || log.food?.[m.id]?.other?.trim()).length
    parts.push(logged / meals.length)
  }
  const stepsTarget = num(nutrition?.targets.steps)
  if (stepsTarget) parts.push(Math.min(1, (num(log.steps) ?? 0) / stepsTarget))
  const waterTarget = num(nutrition?.targets.water)
  if (waterTarget) parts.push(Math.min(1, (num(log.water) ?? 0) / waterTarget))
  return parts.length ? Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100) : null
}

export interface DueState {
  kind: 'weekly' | 'monthly'
  /** First day of the period the check-in covers. */
  periodStart: string
  /** The day it is due. */
  dueOn: string
}

/**
 * Which check-in is due this week: weekly on the chosen weekday, and every 4th week the
 * monthly one instead (counted from the anchor). Due from that day for 3 days.
 */
export function checkinDue(today: string, checkinDay: number, anchor: string | null): DueState | null {
  const t = parseDay(today)
  for (let back = 0; back < 3; back++) {
    const d = new Date(t.getTime() - back * DAY)
    if (d.getDay() !== checkinDay) continue
    const dueOn = isoDay(d)
    if (anchor) {
      const weeks = Math.round((parseDay(dueOn).getTime() - parseDay(anchor).getTime()) / (7 * DAY))
      if (weeks >= 4 && weeks % 4 === 0) return { kind: 'monthly', periodStart: addDaysIso(dueOn, -27), dueOn }
    }
    return { kind: 'weekly', periodStart: addDaysIso(dueOn, -6), dueOn }
  }
  return null
}

export type Summary = Record<string, string | number | null>

/**
 * The numbers attached to a check-in, for the period [from, to]: sessions done against
 * planned, average steps/sleep/score, average weight and its change against the same
 * length of time before, days on calories and protein, and total training load.
 */
export function summarize(logs: LogEntry[], from: string, to: string, training: TrainingPlan | null | undefined, nutrition: NutritionPlan | null | undefined): Summary {
  const inRange = logs.filter((l) => l.date >= from && l.date <= to)
  const days = Math.round((parseDay(to).getTime() - parseDay(from).getTime()) / DAY) + 1
  const prevFrom = addDaysIso(from, -days)
  const prevTo = addDaysIso(from, -1)
  const before = logs.filter((l) => l.date >= prevFrom && l.date <= prevTo)

  let planned = 0
  let done = 0
  for (let i = 0; i < days; i++) {
    const date = addDaysIso(from, i)
    if (!sessionFor(training, date)) continue
    planned++
    const log = inRange.find((l) => l.date === date)?.data
    if (log && (log.training?.done === true || Object.values(log.training?.sets ?? {}).flat().some((s) => s.r))) done++
  }

  const weights = (list: LogEntry[]) => list.map((l) => num(l.data.weight)).filter((n): n is number => n !== null)
  const avgWeight = avg(weights(inRange))
  const prevWeight = avg(weights(before))
  const kcalTarget = num(nutrition?.targets.kcal)
  const proteinTarget = num(nutrition?.targets.protein)
  let kcalDays = 0
  let proteinDays = 0
  for (const l of inRange) {
    const eaten = dayIntake(l.data, nutrition)
    if (!eaten) continue
    if (kcalTarget && Math.abs(eaten.kcal - kcalTarget) <= kcalTarget * 0.1) kcalDays++
    if (proteinTarget && eaten.protein >= proteinTarget * 0.9) proteinDays++
  }
  const load = inRange.reduce((sum, l) => {
    const minutes = num(l.data.training?.minutes)
    const rpe = l.data.training?.intensity
    return minutes && rpe !== undefined ? sum + Math.round(minutes * rpe) : sum
  }, 0)
  const scores = inRange.map((l) => dayScore(l.data, l.date, training, nutrition)).filter((n): n is number => n !== null)

  return {
    daysLogged: inRange.length,
    sessionsDone: done,
    sessionsPlanned: planned,
    avgSteps: ((a) => (a === null ? null : Math.round(a)))(avg(inRange.map((l) => num(l.data.steps)).filter((n): n is number => n !== null))),
    avgSleep: avg(inRange.map((l) => num(l.data.sleep)).filter((n): n is number => n !== null)),
    avgWeight,
    weightChange: avgWeight !== null && prevWeight !== null ? Math.round((avgWeight - prevWeight) * 10) / 10 : null,
    kcalDays,
    proteinDays,
    load,
    avgScore: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
  }
}
