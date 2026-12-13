import { addDays, dayIndexOf, fromDateKey, toDateKey, weekKeyOf } from './dates'
import { resolveGoals } from './goals'
import { dayMacros, daySteps, hasTraining, num, physiqueTimeline } from './metrics'
import { nutritionTargets } from './nutrition-targets'
import { DEFAULT_TARGETS } from './report'
import type { Member, WeekKey } from './types'

/**
 * Turns raw logs into the three numbers the Today screen leads with (Train, Fuel, Body),
 * each with a plain-word trend against the person's own recent baseline and one line
 * saying what to do next. Comparisons are always against yourself, never other people.
 */

/** Protein per kg when no automatic target can be worked out yet (matches the cut setting). */
export const PROTEIN_PER_KG = 2.3
/** The body-fat goal of this hub's owner, used when no goal is set on the Goals page. */
export const DEFAULT_BF_GOAL = 12

export type TrendWord = 'above usual' | 'steady' | 'below usual' | 'new'

/** 7-day average against 28-day average: within ±10 % reads as steady. */
export function trendWord(recent: number | null, baseline: number | null): TrendWord {
  if (recent === null || baseline === null || baseline === 0) return 'new'
  const ratio = recent / baseline
  if (ratio > 1.1) return 'above usual'
  if (ratio < 0.9) return 'below usual'
  return 'steady'
}

function lastDays(today: Date, n: number) {
  return Array.from({ length: n }, (_, i) => addDays(today, -i))
}

/** Average of a daily value over the days that have one. */
function averageOver(member: Member, dates: Date[], read: (member: Member, date: Date) => number | null) {
  const values = dates.map((d) => read(member, d)).filter((v): v is number => v !== null && v > 0)
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
}

const stepsOn = (member: Member, date: Date) => {
  const v = daySteps(member.weeks[weekKeyOf(date)]?.fitness[dayIndexOf(date)])
  return v || null
}

const kcalOn = (member: Member, date: Date) => {
  const v = dayMacros(member.weeks[weekKeyOf(date)]?.nutrition[dayIndexOf(date)]).cal
  return v || null
}

export interface HeroMetric {
  /** 0–100 for the ring. */
  pct: number | null
  value: string
  unit: string
  caption: string
  trend: TrendWord
  action: string
}

export function trainHero(member: Member, today = new Date()): HeroMetric {
  const week = member.weeks[weekKeyOf(today)]
  const day = week?.fitness[dayIndexOf(today)]
  const steps = daySteps(day)
  const goal = resolveGoals(member, 'weekly', weekKeyOf(today)).find((g) => g.metric.id === 'steps')?.target
  const target = goal ? goal / 7 : DEFAULT_TARGETS.stepsPerDay
  const trained = hasTraining(day)
  const exercises = day?.strength.filter((x) => x.name.trim()).length ?? 0
  const left = Math.max(0, Math.round(target - steps))
  return {
    pct: Math.min(100, (steps / target) * 100),
    value: steps.toLocaleString('en-IN'),
    unit: 'steps',
    caption: `of ${Math.round(target).toLocaleString('en-IN')} today`,
    trend: trendWord(averageOver(member, lastDays(today, 7), stepsOn), averageOver(member, lastDays(today, 28), stepsOn)),
    action: trained
      ? `Session logged · ${exercises} ${exercises === 1 ? 'exercise' : 'exercises'}${left ? ` · ${left.toLocaleString('en-IN')} steps to go` : ''}`
      : left
        ? `No session yet · ${left.toLocaleString('en-IN')} steps to go`
        : 'Step target hit. Log your session when you train.',
  }
}

/** Latest weight in kg, from the body log or the profile. */
function latestWeight(member: Member) {
  const timeline = physiqueTimeline(member)
  for (let i = timeline.length - 1; i >= 0; i--) {
    const w = num(timeline[i].physique.weight)
    if (w !== null) return w
  }
  return num(member.weight)
}

export function fuelHero(member: Member, today = new Date()): HeroMetric & { protein: number; proteinTarget: number | null } {
  const macros = dayMacros(member.weeks[weekKeyOf(today)]?.nutrition[dayIndexOf(today)])
  const weight = latestWeight(member)
  // Same automatic targets as Goals and Fuel: they follow the latest logged weight.
  const auto = nutritionTargets(member, weekKeyOf(today), today)
  const proteinTarget = auto?.protein ?? (weight ? Math.round(weight * PROTEIN_PER_KG) : null)
  const intakeGoal = resolveGoals(member, 'weekly', weekKeyOf(today)).find((g) => g.metric.id === 'intake')?.target
  const kcalTarget = intakeGoal ? intakeGoal / 7 : null
  const proteinLeft = proteinTarget ? Math.max(0, Math.round(proteinTarget - macros.pro)) : null
  return {
    pct: proteinTarget ? Math.min(100, (macros.pro / proteinTarget) * 100) : null,
    value: Math.round(macros.pro).toString(),
    unit: 'g protein',
    caption: proteinTarget ? `of ${proteinTarget} g · ${Math.round(macros.cal).toLocaleString('en-IN')} kcal eaten` : `${Math.round(macros.cal).toLocaleString('en-IN')} kcal eaten`,
    trend: trendWord(averageOver(member, lastDays(today, 7), kcalOn), averageOver(member, lastDays(today, 28), kcalOn)),
    action:
      macros.cal === 0
        ? 'Nothing logged yet today. Start with your first meal.'
        : proteinLeft
          ? `${proteinLeft} g protein to go${kcalTarget ? ` · ${Math.max(0, Math.round(kcalTarget - macros.cal)).toLocaleString('en-IN')} kcal left` : ''}`
          : 'Protein target hit.',
    protein: macros.pro,
    proteinTarget,
  }
}

export interface Projection {
  /** Change per week, negative when falling. */
  perWeek: number
  /** When the goal would be reached at this pace; null if moving away or flat. */
  eta: Date | null
}

/**
 * Least-squares pace over the last eight measurements. Weekly data is noisy, so a line
 * through several points says more than the last two readings.
 */
export function projectTo(points: { week: WeekKey; value: number }[], goal: number): Projection | null {
  const recent = points.slice(-8)
  if (recent.length < 3) return null
  const x = recent.map((p) => (fromDateKey(p.week).getTime() - fromDateKey(recent[0].week).getTime()) / (7 * 86_400_000))
  const y = recent.map((p) => p.value)
  const mx = x.reduce((a, b) => a + b, 0) / x.length
  const my = y.reduce((a, b) => a + b, 0) / y.length
  const sxx = x.reduce((a, xi) => a + (xi - mx) ** 2, 0)
  if (sxx === 0) return null
  const slope = x.reduce((a, xi, i) => a + (xi - mx) * (y[i] - my), 0) / sxx
  const last = y[y.length - 1]
  const towards = (goal - last) * slope > 0
  if (!towards || Math.abs(slope) < 0.01) return { perWeek: slope, eta: null }
  const weeks = (goal - last) / slope
  return { perWeek: slope, eta: addDays(fromDateKey(recent[recent.length - 1].week), Math.round(weeks * 7)) }
}

export function bodySeries(member: Member, field: 'weight' | 'bf') {
  return physiqueTimeline(member)
    .map(({ key, physique }) => ({ week: key, value: num(physique[field]) }))
    .filter((p): p is { week: WeekKey; value: number } => p.value !== null)
}

/** The body-fat goal from the Goals page (latest month or week that sets one), else the default. */
export function bodyFatGoal(member: Member) {
  const sets = [...Object.entries(member.goals.monthly), ...Object.entries(member.goals.weekly)]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([, set]) => num(set.bf?.target))
    .find((v) => v !== null)
  return sets ?? DEFAULT_BF_GOAL
}

export function bodyHero(member: Member): HeroMetric & { goal: number; projection: Projection | null; start: number | null } {
  const series = bodySeries(member, 'bf')
  const goal = bodyFatGoal(member)
  const start = series[0]?.value ?? num(member.bf)
  const current = series[series.length - 1]?.value ?? num(member.bf)
  const projection = projectTo(series, goal)
  const fourWeeksAgo = series.filter((p) => p.week <= toDateKey(addDays(new Date(), -28))).at(-1)?.value ?? null
  const pct =
    start !== null && current !== null && start !== goal ? Math.max(0, Math.min(100, ((start - current) / (start - goal)) * 100)) : null
  const change4 = current !== null && fourWeeksAgo !== null ? Math.round((current - fourWeeksAgo) * 10) / 10 : null
  const fmtMonth = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' })
  return {
    pct,
    value: current === null ? '—' : String(Math.round(current * 10) / 10),
    unit: '% body fat',
    caption: `goal ${goal}%${start !== null ? ` · started at ${start}%` : ''}`,
    trend: change4 === null ? 'new' : change4 < -0.2 ? 'below usual' : change4 > 0.2 ? 'above usual' : 'steady',
    action:
      current === null
        ? 'Log body fat in Body log to start your journey line.'
        : current <= goal
          ? 'Goal reached. Set the next target on Goals.'
          : projection?.eta
            ? `On pace for ${goal}% around ${fmtMonth.format(projection.eta)}`
            : series.length < 3
              ? 'Three weekly readings unlock your projected finish date.'
              : 'Trend is flat or rising. Review fuel and training this week.',
    goal,
    projection,
    start,
  }
}

const sleepOn = (member: Member, date: Date) => num(member.weeks[weekKeyOf(date)]?.fitness[dayIndexOf(date)]?.sleep) || null
const rhrOn = (member: Member, date: Date) => num(member.weeks[weekKeyOf(date)]?.fitness[dayIndexOf(date)]?.rhr) || null

export interface Recovery {
  sleep: number | null
  rhr: number | null
  sleep7: number | null
  rhr7: number | null
  sleepTrend: TrendWord
  rhrTrend: TrendWord
  /** WHOOP recovery score this morning, 0–100, when a band is linked. */
  recoveryScore: number | null
  /** WHOOP heart-rate variability this morning, ms. */
  hrv: number | null
  /** One line on how recovered you look against your own usual. */
  note: string
}

/**
 * Last night's sleep and this morning's resting heart rate against your own 7- and
 * 28-day averages. A resting heart rate above your usual, with short sleep, is the
 * classic sign to train lighter today.
 */
export function recovery(member: Member, today = new Date()): Recovery {
  const sleep = sleepOn(member, today)
  const rhr = rhrOn(member, today)
  const sleep7 = averageOver(member, lastDays(today, 7), sleepOn)
  const rhr7 = averageOver(member, lastDays(today, 7), rhrOn)
  const sleep28 = averageOver(member, lastDays(today, 28), sleepOn)
  const rhr28 = averageOver(member, lastDays(today, 28), rhrOn)
  // Heart rate moves in small steps, so 3 % either side already counts.
  const rhrTrend: TrendWord =
    rhr === null || rhr28 === null ? 'new' : rhr > rhr28 * 1.03 ? 'above usual' : rhr < rhr28 * 0.97 ? 'below usual' : 'steady'
  const sleepTrend = trendWord(sleep, sleep28)
  const todayFitness = member.weeks[weekKeyOf(today)]?.fitness[dayIndexOf(today)]
  const recoveryScore = num(todayFitness?.recovery)
  const hrv = num(todayFitness?.hrv)
  const note =
    sleep === null && rhr === null
      ? 'Log last night’s sleep and this morning’s resting heart rate.'
      : recoveryScore !== null && recoveryScore < 34
        ? 'Low recovery today: train light and prioritise sleep.'
        : recoveryScore !== null && recoveryScore >= 67 && rhrTrend !== 'above usual'
          ? 'High recovery: a good day to push hard.'
          : rhrTrend === 'above usual' && (sleep ?? 8) < 7
        ? 'Heart rate up and sleep short: keep today lighter.'
        : rhrTrend === 'above usual'
          ? 'Resting heart rate above your usual: watch recovery today.'
          : (sleep ?? 8) < 6.5
            ? 'Short night: prioritise sleep tonight.'
            : 'Recovered well against your usual. Good day to push.'
  return {
    sleep,
    rhr,
    sleep7: sleep7 === null ? null : Math.round(sleep7 * 10) / 10,
    rhr7: rhr7 === null ? null : Math.round(rhr7),
    sleepTrend,
    rhrTrend,
    recoveryScore,
    hrv,
    note,
  }
}
