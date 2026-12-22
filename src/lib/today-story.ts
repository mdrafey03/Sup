import { addDays, dateOfDay, fromDateKey, toDateKey } from './dates'
import { num } from './metrics'
import type { DayIndex, Exercise, FitnessDay, Member, NutritionDay, WeekKey } from './types'
import { DAY_INDEXES } from './types'

/**
 * The Today screen's story, worked out from the member's own logs: the cover line
 * ("Pull day, Rafey."), the one-sentence comparison with last time, lift history at the
 * same reps, recovery and sleep trends, and the road from the starting body fat to the goal.
 * Pure functions only, so every number here is tested.
 */

export interface DayEntry {
  date: string
  week: WeekKey
  day: DayIndex
  fitness?: FitnessDay
  nutrition?: NutritionDay
}

export interface TopSet {
  w: number
  r: number
}

export interface LiftPoint extends TopSet {
  date: string
  /** Hours slept the night before. */
  sleep: number | null
}

export interface LiftRow {
  name: string
  top: TopSet
  /** Earlier sessions at the same reps (oldest first), then today's set; at most 6. */
  history: LiftPoint[]
  /** kg against the last time at the same reps; null when there is nothing to compare. */
  change: number | null
}

/** Every logged day, oldest first. */
export function allDays(member: Member): DayEntry[] {
  const out: DayEntry[] = []
  for (const [week, data] of Object.entries(member.weeks)) {
    for (const day of DAY_INDEXES) {
      const fitness = data.fitness[day]
      const nutrition = data.nutrition[day]
      if (!fitness && !nutrition) continue
      out.push({ date: toDateKey(dateOfDay(week, day)), week, day, fitness, nutrition })
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

const isStrength = (e: Exercise) => e.kind !== 'cardio'
const key = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ')

/** Heaviest set with reps done; ties go to more reps. */
export function topSet(e: Exercise): TopSet | null {
  let best: TopSet | null = null
  for (const s of e.sets) {
    const w = num(s.w)
    const r = num(s.r)
    if (w === null || r === null || w <= 0 || r <= 0) continue
    if (!best || w > best.w || (w === best.w && r > best.r)) best = { w, r }
  }
  return best
}

/** Heaviest weight lifted for exactly this many reps, if any. */
export function weightAtReps(e: Exercise, reps: number): number | null {
  let best: number | null = null
  for (const s of e.sets) {
    const w = num(s.w)
    if (w === null || w <= 0 || num(s.r) !== reps) continue
    best = best === null ? w : Math.max(best, w)
  }
  return best
}

export const hasSession = (d: DayEntry) => (d.fitness?.strength ?? []).some((e) => isStrength(e) && topSet(e) !== null)

/** The latest day on or before `today` with a strength session logged. */
export function latestSession(days: DayEntry[], today: string): DayEntry | null {
  for (let i = days.length - 1; i >= 0; i--) if (days[i].date <= today && hasSession(days[i])) return days[i]
  return null
}

/** Each exercise in the session, with its history at the same reps. */
export function liftRows(days: DayEntry[], session: DayEntry): LiftRow[] {
  const rows: LiftRow[] = []
  const seen = new Set<string>()
  for (const e of session.fitness?.strength ?? []) {
    const top = isStrength(e) ? topSet(e) : null
    if (!top || seen.has(key(e.name))) continue
    seen.add(key(e.name))
    const earlier: LiftPoint[] = []
    for (const d of days) {
      if (d.date >= session.date) break
      for (const x of d.fitness?.strength ?? []) {
        if (!isStrength(x) || key(x.name) !== key(e.name)) continue
        const w = weightAtReps(x, top.r)
        if (w !== null) earlier.push({ date: d.date, w, r: top.r, sleep: num(d.fitness?.sleep) })
      }
    }
    const history = [...earlier.slice(-5), { date: session.date, w: top.w, r: top.r, sleep: num(session.fitness?.sleep) }]
    const prev = earlier.at(-1)
    rows.push({ name: e.name.trim(), top, history, change: prev ? Math.round((top.w - prev.w) * 10) / 10 : null })
  }
  return rows
}

/** The lift worth a headline: the biggest gain, else the first lift of the session. */
export function headlineLift(rows: LiftRow[]): LiftRow | null {
  const gains = rows.filter((r) => (r.change ?? 0) > 0).sort((a, b) => (b.change ?? 0) - (a.change ?? 0))
  return gains[0] ?? rows[0] ?? null
}

/** "pull" → "Pull day"; "Rest" → "Rest day"; "Leg day" stays. */
export function dayTitle(type: string | undefined): string | null {
  const t = (type ?? '').trim()
  if (!t) return null
  const cased = t.charAt(0).toUpperCase() + t.slice(1)
  return /\bday$/i.test(cased) ? cased : `${cased} day`
}

export interface CoverStory {
  /** e.g. "Pull day" (the comma and name are added by the screen). */
  title: string
  /** Whether `session` is today's own session. */
  isToday: boolean
  session: DayEntry | null
  lift: LiftRow | null
  sleep: number | null
  recovery: number | null
}

/**
 * Today's cover line. A session logged today names the day; otherwise today's planned
 * session does; otherwise the greeting. The sentence always describes the latest session.
 */
export function coverStory(days: DayEntry[], today: string, greeting: string): CoverStory {
  const session = latestSession(days, today)
  const todayEntry = days.find((d) => d.date === today)
  const isToday = session?.date === today
  const title =
    (isToday ? dayTitle(session?.fitness?.type) : null) ??
    dayTitle(todayEntry?.fitness?.plan?.session) ??
    (isToday ? 'Training day' : greeting)
  const rows = session ? liftRows(days, session) : []
  return {
    title,
    isToday,
    session,
    lift: headlineLift(rows),
    sleep: num(session?.fitness?.sleep),
    recovery: num(session?.fitness?.recovery),
  }
}

/** The last `n` days' values of a fitness field, oldest first; missing days are null. */
export function lastDays(days: DayEntry[], today: string, n: number, field: 'sleep' | 'recovery' | 'steps'): (number | null)[] {
  const byDate = new Map(days.map((d) => [d.date, d]))
  const out: (number | null)[] = []
  for (let i = n - 1; i >= 0; i--) {
    const date = toDateKey(addDays(fromDateKey(today), -i))
    out.push(num(byDate.get(date)?.fitness?.[field]))
  }
  return out
}

export const average = (values: (number | null)[]) => {
  const v = values.filter((x): x is number => x !== null)
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
}

export interface BodyFatRoad {
  /** Weekly measurements, oldest first. */
  points: { date: string; bf: number }[]
  start: number
  current: number
  goal: number
  /** Days since the first measurement, counting that day as day 1. */
  day: number
  /** When the goal is reached at the recent pace, or null if not heading there. */
  forecast: string | null
}

/** The goal: the latest weekly or monthly body-fat target set, else 12%. */
export function bodyFatGoal(member: Member): number {
  const sets = [...Object.entries(member.goals.weekly), ...Object.entries(member.goals.monthly)].sort((a, b) => a[0].localeCompare(b[0]))
  for (let i = sets.length - 1; i >= 0; i--) {
    const t = num(sets[i][1].bf?.target)
    if (t !== null && t > 0) return t
  }
  return 12
}

export function bodyFatRoad(member: Member, today: string): BodyFatRoad | null {
  const points = Object.entries(member.weeks)
    .map(([week, data]) => ({ date: week, bf: num(data.physique.bf) }))
    .filter((p): p is { date: string; bf: number } => p.bf !== null && p.bf > 0 && p.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date))
  if (points.length === 0) return null
  const goal = bodyFatGoal(member)
  const start = points[0].bf
  const current = points.at(-1)!.bf
  const dayMs = 86_400_000
  const day = Math.floor((fromDateKey(today).getTime() - fromDateKey(points[0].date).getTime()) / dayMs) + 1

  // Least-squares pace over the last 8 measurements, in % per day.
  const recent = points.slice(-8)
  let forecast: string | null = null
  if (recent.length >= 3 && current > goal) {
    const xs = recent.map((p) => fromDateKey(p.date).getTime() / dayMs)
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length
    const my = recent.reduce((a, p) => a + p.bf, 0) / recent.length
    let sxy = 0
    let sxx = 0
    recent.forEach((p, i) => {
      sxy += (xs[i] - mx) * (p.bf - my)
      sxx += (xs[i] - mx) ** 2
    })
    const slope = sxx ? sxy / sxx : 0
    if (slope < 0) {
      const daysToGoal = (current - goal) / -slope
      if (daysToGoal < 730) forecast = toDateKey(addDays(fromDateKey(points.at(-1)!.date), Math.round(daysToGoal)))
    }
  }
  return { points, start, current, goal, day: Math.max(1, day), forecast }
}

/** Where `current` sits between start and goal, 0–1. */
export const roadProgress = (r: BodyFatRoad) => (r.start <= r.goal ? 1 : Math.min(1, Math.max(0, (r.start - r.current) / (r.start - r.goal))))
