import { hydrationTarget } from './checkin'
import { newId } from './factory'
import { resolveGoals } from './goals'
import { dayMacros, hasTraining, num, valueAsOf } from './metrics'
import { nutritionTargets } from './nutrition-targets'
import { DEFAULT_TARGETS } from './report'
import type { DailyHabit, DailyPlan, DailyTargetKey, DailyTemplate, DayIndex, Member, WeekKey } from './types'
import { DAILY_TARGETS } from './types'

/**
 * Daily goals. Set in the morning (sent to the trainer), checked at night against what
 * the logs and WHOOP recorded, and reported together with the check-in in one message.
 * Numbers are measured, never ticked; only habits are ticked by hand.
 */

/**
 * Default habits: process goals elite athletes control every day (a 2022 meta-analysis
 * found process goals move performance far more than outcome goals). Sunlight sets the
 * body clock for sleep; daily mobility is the soft-tissue habit of TB12 and Neeraj
 * Chopra; no added sugar is Virat Kohli's rule, and alcohol blunts muscle repair;
 * screens off before bed protects sleep (LeBron James). Posing practice is this
 * hub's own: the model side of the work. Every item can be renamed or removed.
 */
export const DEFAULT_HABITS = [
  'Morning sunlight 10 min',
  'Mobility / stretching 10 min',
  'No added sugar, no alcohol',
  'Screens off 45 min before bed',
  'Posing / expression practice 10 min',
]

/**
 * Targets that follow the latest logged weight every day, unless a number is typed:
 * protein, carbs, calories in and out (see nutrition-targets) and water (35 ml/kg plus
 * half a litre on training days). Steps too, when the week has a weight goal: they're
 * worked out from it (see stepsForWeightGoal).
 */
export const AUTO_TARGET_KEYS: DailyTargetKey[] = ['steps', 'protein', 'carbs', 'calories', 'burn', 'water']

export function autoTargets(member: Member, week: WeekKey, day: DayIndex): Partial<Record<DailyTargetKey, number>> {
  const t = nutritionTargets(member, week)
  const weight = valueAsOf(member, 'weight', week) ?? num(member.weight)
  const trained = hasTraining(member.weeks[week]?.fitness[day])
  const out: Partial<Record<DailyTargetKey, number>> = {}
  if (weight) out.water = hydrationTarget(weight, trained || !/^rest/i.test(member.weeks[week]?.fitness[day]?.plan?.session ?? ''))
  if (t) Object.assign(out, { protein: t.protein, carbs: t.carbs, calories: t.calories, burn: t.burn })
  // Daily steps always come from the week: its steps target (typed, or set by the weight
  // goal) spread over seven days, else 10,000.
  const steps = resolveGoals(member, 'weekly', week).find((g) => g.metric.id === 'steps')
  out.steps = steps?.target ? Math.round(steps.target / 7 / 500) * 500 : DEFAULT_TARGETS.stepsPerDay
  return out
}

/** The target in force: the typed number, or the automatic one. */
export function effectiveTarget(plan: DailyPlan, auto: Partial<Record<DailyTargetKey, number>>, key: DailyTargetKey) {
  const typed = num(plan.targets[key])
  return typed ?? auto[key] ?? null
}

/** Sensible starting targets. Nutrition and water are left out: they're automatic. */
export function defaultTemplate(_member: Member, _week: WeekKey): DailyTemplate {
  // Steps aren't stored: they follow the week's steps goal every day (see autoTargets).
  return { targets: { sleep: '8' }, habits: DEFAULT_HABITS }
}

/** A fresh plan for a day, from the person's standing template. */
export function planFromTemplate(template: DailyTemplate): DailyPlan {
  return {
    targets: { ...template.targets },
    habits: template.habits.map((label): DailyHabit => ({ id: newId(), label })),
  }
}

export type GoalStatus = 'hit' | 'close' | 'missed' | 'open'

export interface GoalRow {
  key: DailyTargetKey | 'session'
  label: string
  unit: string
  target: string
  actual: string
  /** Share of the target reached; for a limit, how far under it stayed. */
  pct: number | null
  status: GoalStatus
  /** Worked out by the app (weight, weight goal), not typed. */
  auto: boolean
  /** How far from the target, in words: "4 g under", "450 kcal over", "on target". */
  gap: string | null
  /** Over a limit, or under a target: the direction that matters for the trainer. */
  gapTone: 'good' | 'bad' | 'neutral'
  /** For a limit (calories, carbs): staying under is the aim. */
  limit: boolean
}

export interface DayReview {
  rows: GoalRow[]
  /** What the automatic targets were worked out from, for the report's footnote. */
  basis: string | null
  habits: DailyHabit[]
  /** Numeric goals hit and habits done, out of everything set. */
  done: number
  total: number
  /** 0–100 across everything set, for the card's ring. */
  score: number | null
}

const fmt = (n: number, unit: string) => {
  const v = unit === 'L' || unit === 'h' ? Math.round(n * 10) / 10 : Math.round(n)
  return `${v.toLocaleString('en-IN')}${unit ? (unit === 'L' || unit === 'h' ? ` ${unit}` : ` ${unit}`) : ''}`
}

/** What the day actually recorded for each target. */
export function actualFor(member: Member, week: WeekKey, day: DayIndex, key: DailyTargetKey): number | null {
  const f = member.weeks[week]?.fitness[day]
  const macros = dayMacros(member.weeks[week]?.nutrition[day])
  switch (key) {
    case 'steps':
      return num(f?.steps)
    case 'water':
      return num(f?.checkIn?.water)
    case 'protein':
      return macros.pro || null
    case 'calories':
      return macros.cal || null
    case 'carbs':
      return macros.carb || null
    case 'burn':
      return num(f?.burn)
    case 'sleep':
      return num(f?.sleep) || null
  }
}

/** Checks the plan against the day. `final` is false during the day: unmet goals stay "open". */
export function reviewDay(member: Member, week: WeekKey, day: DayIndex, plan: DailyPlan, final: boolean): DayReview {
  const rows: GoalRow[] = []
  const auto = autoTargets(member, week, day)
  for (const t of DAILY_TARGETS) {
    const target = effectiveTarget(plan, auto, t.key)
    if (!target) continue
    const actual = actualFor(member, week, day, t.key)
    let pct: number | null = null
    let status: GoalStatus = 'open'
    if (actual !== null) {
      pct = Math.round((actual / target) * 100)
      if (t.limit) status = actual <= target ? 'hit' : actual <= target * 1.1 ? 'close' : 'missed'
      else status = pct >= 100 ? 'hit' : pct >= 85 ? 'close' : final ? 'missed' : 'open'
    } else if (final) {
      status = 'missed'
    }
    const diff = actual === null ? null : actual - target
    const small = (n: number) => Math.abs(n) < (t.unit === 'L' || t.unit === 'h' ? 0.05 : 0.5)
    const gap =
      diff === null ? null : small(diff) ? 'on target' : `${fmt(Math.abs(diff), t.unit)} ${diff > 0 ? 'over' : 'under'}`
    const gapTone: GoalRow['gapTone'] =
      diff === null || small(diff) ? 'neutral' : t.limit ? (diff > 0 ? 'bad' : 'good') : diff > 0 ? 'good' : 'bad'
    rows.push({
      key: t.key,
      label: t.label,
      unit: t.unit,
      target: `${t.limit ? '≤ ' : ''}${fmt(target, t.unit)}`,
      actual: actual === null ? '—' : fmt(actual, t.unit),
      pct,
      status,
      auto: num(plan.targets[t.key]) === null && auto[t.key] !== undefined,
      gap,
      gapTone,
      limit: t.limit,
    })
  }
  const session = plan.session?.trim()
  if (session) {
    const trained = hasTraining(member.weeks[week]?.fitness[day])
    const rest = /^rest/i.test(session)
    const status: GoalStatus = rest ? (trained ? 'close' : 'hit') : trained ? 'hit' : final ? 'missed' : 'open'
    rows.push({
      key: 'session',
      label: 'Session',
      unit: '',
      target: session,
      actual: trained ? member.weeks[week]?.fitness[day]?.type || 'Trained' : rest ? 'Rested' : 'Not logged',
      pct: null,
      status,
      auto: false,
      gap: null,
      gapTone: 'neutral',
      limit: false,
    })
  }
  const habits = plan.habits.filter((h) => h.label.trim())
  const done = rows.filter((r) => r.status === 'hit').length + habits.filter((h) => h.done).length
  const total = rows.length + habits.length
  const basis = rows.some((r) => r.auto) ? autoBasis(member, week) : null
  return { rows, basis, habits, done, total, score: total ? Math.round((done / total) * 100) : null }
}

/**
 * One sentence on where the automatic targets came from, so the trainer knows they
 * weren't typed: the latest weight, this week's weight goal, and the maintenance figure.
 */
export function autoBasis(member: Member, week: WeekKey) {
  const t = nutritionTargets(member, week)
  if (!t) return null
  const goal = num(member.goals.weekly[week]?.weight?.target)
  const parts = [
    `latest weight ${t.weight} kg${t.bodyFat !== null ? ` (${t.bodyFat}% body fat)` : ''}`,
    goal !== null ? `this week's goal of ${goal} kg` : null,
    `maintenance ${t.maintenance.toLocaleString('en-IN')} kcal (${t.source === 'whoop' ? 'measured by WHOOP' : 'estimated'})`,
  ].filter(Boolean)
  return `Auto targets are worked out from ${parts.join(', ')}: eat 20% under maintenance, protein 2.3 g per kg${
    goal !== null ? ', steps to close the gap to the weight goal' : ''
  }.`
}

export const STATUS_MARK: Record<GoalStatus, string> = { hit: '✅', close: '🟡', missed: '❌', open: '⏳' }

const RULE = '━━━━━━━━━━━━━━━━━━'
const section = (icon: string, title: string) => ['', RULE, `${icon} *${title.toUpperCase()}*`]
const TARGET_ICON: Record<string, string> = {
  steps: '👣',
  water: '💧',
  protein: '🍗',
  carbs: '🌾',
  calories: '🍽️',
  burn: '🔥',
  sleep: '😴',
  session: '🏋️',
}

/** The morning message: today's commitments, laid out with WhatsApp formatting. */
export function planText(member: Member, date: string, plan: DailyPlan, review: DayReview) {
  const lines = ["🌅 *TODAY'S GOALS*", `*${member.name || 'Client'}* · _${date}_`, RULE]
  if (plan.focus?.trim()) lines.push(`🎯 *Focus:* _${plan.focus.trim()}_`)
  if (review.rows.length) {
    lines.push(...section('📊', 'Targets'))
    for (const r of review.rows) lines.push(`${TARGET_ICON[r.key] ?? '•'} ${r.label}: *${r.target}*${r.auto ? ' _✦ auto_' : ''}`)
  }
  if (review.habits.length) {
    lines.push(...section('✅', 'Habits'))
    for (const h of review.habits) lines.push(`⬜ ${h.label}`)
  }
  if (review.basis) lines.push('', `_✦ ${review.basis}_`)
  lines.push('', '_Full report tonight · Fit Track_')
  return lines.join('\n')
}

/** The goals part of the night report: each target with what happened, then habits. */
export function goalsLines(review: DayReview) {
  if (!review.total) return []
  const lines = [...section('🎯', `Goals vs actual · ${review.done}/${review.total} hit`)]
  for (const r of review.rows) {
    const arrow = r.gapTone === 'good' ? '↑' : r.gapTone === 'bad' ? '↓' : '•'
    const gap = r.gap ? ` ${arrow} _${r.gap}_` : ''
    lines.push(`${STATUS_MARK[r.status]} *${r.label}* ${r.actual} _(goal ${r.target}${r.auto ? ' ✦auto' : ''})_${gap}`)
  }
  if (review.habits.length) {
    lines.push('', '*Habits*')
    for (const h of review.habits) lines.push(`${h.done ? '☑️' : '⬜'} ${h.done ? h.label : `~${h.label}~`}`)
  }
  if (review.basis) lines.push('', `_✦ ${review.basis}_`)
  return lines
}
