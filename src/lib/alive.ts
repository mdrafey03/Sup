import { addDays, dayIndexOf, fromDateKey, mondayOf, toDateKey, weekKeyOf } from './dates'
import { prChange } from './fitness-test'
import { periodDates, type ResolvedGoal } from './goals'
import { hasTraining, num } from './metrics'
import type { FitnessTest, GoalPeriod, InstagramKey, Member, WeekKey } from './types'

/** The small live facts shown around the app: the day's moments, pace, bests and changes. */

/* ---------- The moment clock ---------- */

export const MOMENTS = [
  { key: 'wake', label: 'Wake', time: '06:30' },
  { key: 'train', label: 'Training', time: '18:00' },
  { key: 'dinner', label: 'Dinner', time: '20:30' },
  { key: 'sleep', label: 'Sleep', time: '23:00' },
] as const
export type MomentKey = (typeof MOMENTS)[number]['key']
export type MomentTimes = Record<MomentKey, string>

export const DEFAULT_MOMENTS = Object.fromEntries(MOMENTS.map((m) => [m.key, m.time])) as MomentTimes

/** "18:30" → 18.5; null when it isn't a time. */
export function hourOf(time: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time)
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null
  return Number(m[1]) + Number(m[2]) / 60
}

export interface ComingMoment {
  key: MomentKey
  label: string
  /** Minutes from now; a time already past today counts to tomorrow. */
  minutes: number
}

/** The day's moments from now on, soonest first. Training drops out once it's done. */
export function comingMoments(times: MomentTimes, now: Date, trained = false): ComingMoment[] {
  const at = now.getHours() * 60 + now.getMinutes()
  return MOMENTS.filter((m) => !(trained && m.key === 'train'))
    .map(({ key, label, time }) => {
      const minutes = Math.round((hourOf(times[key]) ?? hourOf(time)!) * 60) - at
      return { key, label, minutes: minutes > 0 ? minutes : minutes + 1440 }
    })
    .sort((a, b) => a.minutes - b.minutes)
}

export const spanLabel = (minutes: number) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`)

/* ---------- Progress: every training day, week by week ---------- */

export interface CalendarDay {
  date: string
  state: 'trained' | 'rest' | 'future'
}

/** The last `weeks` weeks as columns of seven days, oldest first. */
export function trainingCalendar(member: Member, today: string, weeks: number): CalendarDay[][] {
  const thisMonday = mondayOf(fromDateKey(today))
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const day = addDays(thisMonday, (w - weeks + 1) * 7 + d)
      const date = toDateKey(day)
      const trained = hasTraining(member.weeks[weekKeyOf(day)]?.fitness[dayIndexOf(day)])
      return { date, state: date > today ? ('future' as const) : trained ? ('trained' as const) : ('rest' as const) }
    }),
  )
}

/* ---------- Goals: what's needed from here ---------- */

/** For a total still being chased in the running week or month: the amount per day left, today included. */
export function paceLeft(goal: ResolvedGoal, period: GoalPeriod, key: string, today: string): { perDay: number; days: number } | null {
  if (goal.metric.kind !== 'total' || goal.metric.limit || !goal.target) return null
  const left = goal.target - (goal.achieved ?? 0)
  const dates = periodDates(period, key).map(toDateKey)
  if (left <= 0 || !dates.includes(today)) return null
  const days = dates.filter((d) => d >= today).length
  return { perDay: Math.ceil(left / days), days }
}

/* ---------- Fitness test, Instagram ---------- */

/** Lifts in this test that beat the record they came in with. */
export const newBests = (test: FitnessTest) => test.strength.filter((e) => e.name.trim() && (prChange(e.pr, e.prevPr) ?? 0) > 0).map((e) => e.name.trim())

/** This week's number against the last earlier week that has one. */
export function sinceLast(member: Member, week: WeekKey, field: InstagramKey): { now: number; change: number | null } | null {
  const now = num(member.weeks[week]?.instagram[field])
  if (now === null) return null
  const before = Object.keys(member.weeks)
    .filter((k) => k < week)
    .sort()
    .reverse()
    .map((k) => num(member.weeks[k].instagram[field]))
    .find((n) => n !== null)
  return { now, change: before === undefined || before === null ? null : now - before }
}
