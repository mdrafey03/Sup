import { datesInMonth, dayIndexOf, toDateKey, weekKeyOf } from './dates'
import { prChange } from './fitness-test'
import { periodDates, type ResolvedGoal } from './goals'
import { hasActivity, hasFoodLogged, num } from './metrics'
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

/* ---------- Progress: the month, day by day ---------- */

export interface MonthDay {
  date: string
  strength: boolean
  cardio: boolean
  /** No training, but the day was logged. A day with nothing logged is left blank, never called recovery. */
  recovery: boolean
  future: boolean
}

export function monthDays(member: Member, month: string, today: string): MonthDay[] {
  return datesInMonth(month).map((d) => {
    const date = toDateKey(d)
    const week = member.weeks[weekKeyOf(d)]
    const fit = week?.fitness[dayIndexOf(d)]
    const strength = Boolean(fit?.strength.some((x) => x.name.trim() && x.kind !== 'cardio'))
    const cardio = Boolean(fit?.strength.some((x) => x.name.trim() && x.kind === 'cardio') || fit?.cardio.some((x) => x.activity.trim() || num(x.duration)))
    const logged = hasActivity(fit) || num(fit?.sleep) !== null || num(fit?.recovery) !== null || num(fit?.weight) !== null || hasFoodLogged(week?.nutrition[dayIndexOf(d)])
    // Today isn't a recovery day until it's over: the session may still come.
    return { date, strength, cardio, recovery: !strength && !cardio && logged && date < today, future: date > today }
  })
}

/** The first month with anything in it, so the calendar doesn't page back into nothing. */
export const firstMonth = (member: Member, today: string) => {
  const first = Object.keys(member.weeks).sort()[0]
  return first && first < today ? first.slice(0, 7) : today.slice(0, 7)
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
