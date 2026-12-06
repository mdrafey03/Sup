import { addDays, dayIndexOf, datesInMonth, datesInWeek, fromDateKey, monthKeyOfWeek, toDateKey, weekKeyOf } from './dates'
import { prChange } from './fitness-test'
import { resolveGoals, type ResolvedGoal } from './goals'
import {
  dayBurn,
  dayCardioMinutes,
  dayDistance,
  dayExercises,
  dayMacros,
  dayRhr,
  daySleep,
  daySteps,
  daySupersets,
  dayWorkingSets,
  formatNumber,
  hasFoodLogged,
  hasSupplementDose,
  hasTraining,
  num,
  valueAsOf,
  valueBefore,
  withUnit,
} from './metrics'
import type { FitnessTest, GoalPeriod, Member, WeekKey } from './types'

/**
 * Everything the weekly and monthly reports say, worked out from the logs. Targets come
 * from the Goals page where they are set; a few sensible defaults fill the gaps, and the
 * report says when it used one.
 */

export const DEFAULT_TARGETS = {
  stepsPerDay: 10_000,
  /** Training days per 7 days. */
  trainingPerWeek: 5,
  /** Hours of sleep a night. */
  sleepHours: 7,
}

export type Rating = 'star' | 'good' | 'fair' | 'work' | 'none'

export const RATING_LABEL: Record<Rating, string> = {
  star: 'Star',
  good: 'On track',
  fair: 'Getting there',
  work: 'Needs work',
  none: 'No data',
}

/**
 * ≥ 95 % of target is a star, under 50 % needs work. For a limit (calories eaten),
 * staying at or under the target is the win and going far over it is the miss.
 */
export function rate(pct: number | null, limit = false): Rating {
  if (pct === null || !Number.isFinite(pct)) return 'none'
  if (limit) {
    if (pct <= 100) return 'star'
    if (pct <= 110) return 'good'
    if (pct <= 125) return 'fair'
    return 'work'
  }
  if (pct >= 95) return 'star'
  if (pct >= 75) return 'good'
  if (pct >= 50) return 'fair'
  return 'work'
}

export interface PeriodTotals {
  /** Days of the period up to today: what has actually been lived so far. */
  daysElapsed: number
  daysTotal: number
  steps: number
  burn: number
  intake: number
  protein: number
  carbs: number
  fat: number
  fiber: number
  trainingDays: number
  foodDays: number
  supplementDays: number
  cardioMinutes: number
  distance: number
  exercises: number
  workingSets: number
  supersets: number
  /** Nights with sleep logged, and their average hours. */
  sleepNights: number
  sleepAvg: number | null
  /** Mornings with resting heart rate logged, and their average bpm. */
  rhrDays: number
  rhrAvg: number | null
  /** Per calendar day, for charts. */
  daily: {
    date: Date
    label: string
    steps: number
    burn: number
    intake: number
    protein: number
    carbs: number
    fat: number
    fiber: number
    cardio: number
    trained: boolean
    sleep: number | null
    rhr: number | null
  }[]
}

export function periodDatesOf(period: GoalPeriod, key: string) {
  return period === 'weekly' ? datesInWeek(key) : datesInMonth(key)
}

export function periodTotals(member: Member, dates: Date[], today = new Date()): PeriodTotals {
  const todayKey = toDateKey(today)
  const elapsed = dates.filter((d) => toDateKey(d) <= todayKey)
  const totals: PeriodTotals = {
    daysElapsed: elapsed.length || dates.length,
    daysTotal: dates.length,
    steps: 0,
    burn: 0,
    intake: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    fiber: 0,
    trainingDays: 0,
    foodDays: 0,
    supplementDays: 0,
    cardioMinutes: 0,
    distance: 0,
    exercises: 0,
    workingSets: 0,
    supersets: 0,
    sleepNights: 0,
    sleepAvg: null,
    rhrDays: 0,
    rhrAvg: null,
    daily: [],
  }
  for (const date of dates) {
    const week = member.weeks[weekKeyOf(date)]
    const day = dayIndexOf(date)
    const fitness = week?.fitness[day]
    const nutrition = week?.nutrition[day]
    const macros = dayMacros(nutrition)
    const row = {
      date,
      label: String(date.getDate()),
      steps: daySteps(fitness),
      burn: dayBurn(fitness),
      intake: macros.cal,
      protein: macros.pro,
      carbs: macros.carb,
      fat: macros.fat,
      fiber: macros.fiber,
      cardio: dayCardioMinutes(fitness),
      trained: hasTraining(fitness),
      sleep: daySleep(fitness),
      rhr: dayRhr(fitness),
    }
    totals.daily.push(row)
    totals.steps += row.steps
    totals.burn += row.burn
    totals.intake += row.intake
    totals.protein += row.protein
    totals.carbs += row.carbs
    totals.fat += row.fat
    totals.fiber += row.fiber
    totals.cardioMinutes += row.cardio
    totals.distance += dayDistance(fitness)
    totals.exercises += dayExercises(fitness)
    totals.workingSets += dayWorkingSets(fitness)
    totals.supersets += daySupersets(fitness)
    if (row.trained) totals.trainingDays++
    if (hasFoodLogged(nutrition)) totals.foodDays++
    if (hasSupplementDose(nutrition)) totals.supplementDays++
  }
  const sleeps = totals.daily.map((d) => d.sleep).filter((v): v is number => v !== null)
  const rhrs = totals.daily.map((d) => d.rhr).filter((v): v is number => v !== null)
  totals.sleepNights = sleeps.length
  totals.sleepAvg = sleeps.length ? Math.round((sleeps.reduce((a, b) => a + b, 0) / sleeps.length) * 10) / 10 : null
  totals.rhrDays = rhrs.length
  totals.rhrAvg = rhrs.length ? Math.round(rhrs.reduce((a, b) => a + b, 0) / rhrs.length) : null
  return totals
}

export interface ScoreItem {
  id: string
  label: string
  /** What was done, ready to show. */
  actual: string
  /** What was aimed for, ready to show. */
  target: string
  pct: number | null
  rating: Rating
  /** Where the target came from, when it was not set on the Goals page. */
  note?: string
}

const pctOf = (actual: number, target: number) => (target > 0 ? (actual / target) * 100 : null)

/**
 * The report card. Totals goals are scaled to the days lived so far, so a report opened
 * midweek judges the days that have happened, not the ones still to come.
 */
export function scorecard(member: Member, period: GoalPeriod, key: string, today = new Date()): ScoreItem[] {
  const dates = periodDatesOf(period, key)
  const t = periodTotals(member, dates, today)
  const share = t.daysElapsed / t.daysTotal
  const goals = resolveGoals(member, period, key)
  const goal = (id: ResolvedGoal['metric']['id']) => goals.find((g) => g.metric.id === id)!
  const items: ScoreItem[] = []
  const soFar = t.daysElapsed < t.daysTotal ? ` (first ${t.daysElapsed} of ${t.daysTotal} days)` : ''

  // Steps: the Goals target if there is one, otherwise 10,000 a day.
  const stepsGoal = goal('steps').target
  const stepsTarget = stepsGoal !== null ? stepsGoal * share : DEFAULT_TARGETS.stepsPerDay * t.daysElapsed
  const stepsPct = pctOf(t.steps, stepsTarget)
  items.push({
    id: 'steps',
    label: 'Steps',
    actual: formatNumber(t.steps, 0),
    target: formatNumber(Math.round(stepsTarget), 0),
    pct: stepsPct,
    rating: rate(stepsPct),
    note: stepsGoal === null ? `Default: ${formatNumber(DEFAULT_TARGETS.stepsPerDay, 0)} a day${soFar}` : soFar.trim() || undefined,
  })

  const trainingTarget = Math.max(1, Math.round((DEFAULT_TARGETS.trainingPerWeek * t.daysElapsed) / 7))
  const trainingPct = pctOf(t.trainingDays, trainingTarget)
  items.push({
    id: 'training',
    label: 'Training days',
    actual: `${t.trainingDays} days`,
    target: `${trainingTarget} days`,
    pct: trainingPct,
    rating: rate(trainingPct),
    note: `Default: ${DEFAULT_TARGETS.trainingPerWeek} sessions a week`,
  })

  const burnGoal = goal('burn').target
  if (burnGoal !== null) {
    const target = burnGoal * share
    const pct = pctOf(t.burn, target)
    items.push({ id: 'burn', label: 'Calories burned', actual: withUnit(t.burn, 'kcal'), target: withUnit(Math.round(target), 'kcal'), pct, rating: rate(pct) })
  }

  const intakeGoal = goal('intake').target
  if (intakeGoal !== null && t.foodDays > 0) {
    // Judged on the days food was logged, so an unlogged day does not look like a perfect one.
    const target = (intakeGoal / t.daysTotal) * t.foodDays
    const pct = pctOf(t.intake, target)
    items.push({
      id: 'intake',
      label: 'Calories eaten',
      actual: withUnit(Math.round(t.intake), 'kcal'),
      target: `≤ ${withUnit(Math.round(target), 'kcal')}`,
      pct,
      rating: rate(pct, true),
      note: `Over the ${t.foodDays} logged days`,
    })
  }

  for (const id of ['weight', 'bf'] as const) {
    const g = goal(id)
    if (g.target === null) continue
    items.push({
      id,
      label: g.metric.label,
      actual: withUnit(g.achieved, g.metric.unit),
      target: withUnit(g.target, g.metric.unit),
      pct: g.progress.achievedPct,
      rating: rate(g.progress.achievedPct),
      note: g.start !== null ? `Started at ${withUnit(g.start, g.metric.unit)}` : undefined,
    })
  }

  if (t.sleepAvg !== null) {
    const pct = pctOf(t.sleepAvg, DEFAULT_TARGETS.sleepHours)
    items.push({
      id: 'sleep',
      label: 'Sleep',
      actual: `${formatNumber(t.sleepAvg)} h a night`,
      target: `${DEFAULT_TARGETS.sleepHours} h a night`,
      pct,
      rating: rate(pct),
      note: `Average of ${t.sleepNights} logged ${t.sleepNights === 1 ? 'night' : 'nights'}`,
    })
  }

  const foodPct = pctOf(t.foodDays, t.daysElapsed)
  items.push({
    id: 'food',
    label: 'Food logged',
    actual: `${t.foodDays} days`,
    target: `${t.daysElapsed} days`,
    pct: foodPct,
    rating: rate(foodPct),
  })

  if (member.supplements.some((c) => !c.archived && c.name.trim())) {
    const pct = pctOf(t.supplementDays, t.daysElapsed)
    items.push({
      id: 'supplements',
      label: 'Supplements taken',
      actual: `${t.supplementDays} days`,
      target: `${t.daysElapsed} days`,
      pct,
      rating: rate(pct),
    })
  }

  return items
}

/** Fitness tests dated inside the period, oldest first. */
export const testsInPeriod = (member: Member, dates: Date[]) => {
  const first = toDateKey(dates[0])
  const last = toDateKey(dates[dates.length - 1])
  return member.fitnessTests.filter((t) => t.date >= first && t.date <= last).sort((a, b) => a.date.localeCompare(b.date))
}

/** Strength PRs that beat the previous best. */
export function personalRecords(tests: FitnessTest[]) {
  return tests.flatMap((test) =>
    test.strength.flatMap((e) => {
      const change = prChange(e.pr, e.prevPr)
      return e.name.trim() && change !== null && change > 0 ? [{ name: e.name.trim(), pr: e.pr, change, date: test.date }] : []
    }),
  )
}

export interface BodyChange {
  field: 'weight' | 'bf'
  label: string
  unit: string
  start: number | null
  end: number | null
  change: number | null
}

/** Weight and body fat from just before the period to its end. */
export function bodyChanges(member: Member, dates: Date[]): BodyChange[] {
  const first = weekKeyOf(dates[0])
  const last = weekKeyOf(dates[dates.length - 1])
  return (
    [
      ['weight', 'Weight', 'kg'],
      ['bf', 'Body fat', '%'],
    ] as const
  ).map(([field, label, unit]) => {
    // Before the period if known, otherwise the first measurement taken inside it.
    const firstInside = Object.keys(member.weeks)
      .filter((k) => k >= first && k <= last)
      .sort()
      .map((k) => num(member.weeks[k].physique[field]))
      .find((v) => v !== null)
    const start = valueBefore(member, field, first) ?? firstInside ?? null
    const end = valueAsOf(member, field, last)
    return { field, label, unit, start, end, change: start !== null && end !== null ? Math.round((end - start) * 10) / 10 : null }
  })
}

export interface Highlights {
  wentWell: string[]
  toImprove: string[]
}

/** Plain-language summary for the top of the report. */
export function highlights(items: ScoreItem[], body: BodyChange[], prs: ReturnType<typeof personalRecords>): Highlights {
  const wentWell: string[] = []
  const toImprove: string[] = []
  for (const item of items) {
    const pct = item.pct === null ? '' : ` (${formatNumber(Math.round(item.pct), 0)}% of target)`
    if (item.rating === 'star') wentWell.push(`${item.label}: ${item.actual}${pct}`)
    else if (item.rating === 'good') wentWell.push(`${item.label} on track: ${item.actual}${pct}`)
    else if (item.rating === 'fair') toImprove.push(`${item.label}: ${item.actual} of ${item.target}${pct}`)
    else if (item.rating === 'work') toImprove.push(`${item.label} needs work: ${item.actual} of ${item.target}${pct}`)
  }
  for (const b of body) {
    if (b.change === null || b.change === 0) continue
    const text = `${b.label} ${b.change < 0 ? 'down' : 'up'} ${withUnit(Math.abs(b.change), b.unit)} (${withUnit(b.start, b.unit)} → ${withUnit(b.end, b.unit)})`
    // Fat loss is the goal: losing body fat is always a win; weight is reported as it moved.
    if (b.field === 'bf') (b.change < 0 ? wentWell : toImprove).push(text)
    else wentWell.push(text)
  }
  for (const pr of prs) wentWell.push(`New PR: ${pr.name} ${pr.pr} (+${formatNumber(pr.change)})`)
  return { wentWell, toImprove }
}

/** Monday keys of the weeks that touch a month, in order. */
export function weeksOfMonth(month: string): WeekKey[] {
  return [...new Set(datesInMonth(month).map((d) => weekKeyOf(d)))]
}

/** Instagram over the weeks that belong to a month (by their Thursday). */
export function instagramForMonth(member: Member, month: string) {
  const weeks = Object.keys(member.weeks)
    .filter((k) => monthKeyOfWeek(k) === month)
    .sort()
  const values = (key: 'followers' | 'views' | 'reach' | 'visits' | 'reels' | 'stories') =>
    weeks.map((k) => num(member.weeks[k].instagram[key])).filter((v): v is number => v !== null)
  const followers = values('followers')
  const sum = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) : null)
  return {
    weeks: weeks.length,
    followersStart: followers[0] ?? null,
    followersEnd: followers[followers.length - 1] ?? null,
    views: sum(values('views')),
    viewers: sum(values('reach')),
    visits: sum(values('visits')),
    reels: sum(values('reels')),
    stories: sum(values('stories')),
  }
}

/** The week's last day, as a date key. */
export const weekEndKey = (week: WeekKey) => toDateKey(addDays(fromDateKey(week), 6))
