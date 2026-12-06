import { addDays, shiftWeek } from './dates'
import { num } from './metrics'
import { DEFAULT_TARGETS, periodTotals, rate, scorecard, type Rating, type ScoreItem } from './report'
import type { HubDoc, Member, PhysiqueKey, WeekKey } from './types'
import { PHYSIQUE_FIELDS } from './types'

/**
 * Coach mode: every member of the hub is a client. Compliance is how much of the basics a
 * client actually did over a rolling window: training days against the weekly target, and
 * the share of days with food logged and (when they have a stack) supplements taken.
 */

export const COACH_WINDOWS = [7, 30, 90] as const
export type CoachWindow = (typeof COACH_WINDOWS)[number]

/** A fall of this share of the previous period's compliance raises a flag. */
export const DROP_FLAG = 0.2

export interface ComplianceParts {
  training: number
  food: number
  /** Null when the client has no supplement stack, so it does not count against them. */
  supplements: number | null
}

export interface Compliance {
  /** 0–100, the mean of the parts. */
  score: number
  parts: ComplianceParts
  trainingDays: number
  trainingTarget: number
  foodDays: number
  supplementDays: number
  /** True when nothing at all was logged in the window. */
  empty: boolean
}

/** The `days` calendar days ending on `end` (inclusive), oldest first. */
export const windowDates = (days: number, end: Date) =>
  Array.from({ length: days }, (_, i) => addDays(end, i - days + 1))

const capped = (actual: number, target: number) => (target > 0 ? Math.min(100, (actual / target) * 100) : 0)

const hasStack = (member: Member) => member.supplements.some((c) => !c.archived && c.name.trim())

export function compliance(member: Member, days: number, end: Date): Compliance {
  const dates = windowDates(days, end)
  // `end` is "today" for the window, so every day in it counts as lived.
  const t = periodTotals(member, dates, end)
  const trainingTarget = Math.max(1, Math.round((DEFAULT_TARGETS.trainingPerWeek * days) / 7))
  const parts: ComplianceParts = {
    training: capped(t.trainingDays, trainingTarget),
    food: capped(t.foodDays, days),
    supplements: hasStack(member) ? capped(t.supplementDays, days) : null,
  }
  const counted = [parts.training, parts.food, ...(parts.supplements === null ? [] : [parts.supplements])]
  const score = Math.round(counted.reduce((a, b) => a + b, 0) / counted.length)
  return {
    score,
    parts,
    trainingDays: t.trainingDays,
    trainingTarget,
    foodDays: t.foodDays,
    supplementDays: t.supplementDays,
    empty: t.trainingDays === 0 && t.foodDays === 0 && t.supplementDays === 0,
  }
}

export interface ClientRow {
  member: Member
  current: Compliance
  previous: Compliance
  /** Relative change against the previous period, e.g. -0.25 for a quarter lower. Null with no previous data. */
  change: number | null
  /** Compliance fell by DROP_FLAG or more against the previous period. */
  flagged: boolean
  rating: Rating
  /** 1 = best compliance. Ties share a rank. */
  rank: number
}

export function clientRow(member: Member, days: number, today: Date): Omit<ClientRow, 'rank'> {
  const current = compliance(member, days, today)
  const previous = compliance(member, days, addDays(today, -days))
  const change = previous.score > 0 ? (current.score - previous.score) / previous.score : null
  return {
    member,
    current,
    previous,
    change,
    flagged: change !== null && change <= -DROP_FLAG,
    rating: current.empty ? 'none' : rate(current.score),
  }
}

/** Every client, best compliance first; ties keep alphabetical order. */
export function rankClients(doc: HubDoc, days: number, today = new Date()): ClientRow[] {
  const rows = Object.values(doc.members)
    .map((m) => clientRow(m, days, today))
    .sort((a, b) => b.current.score - a.current.score || a.member.name.localeCompare(b.member.name))
  let rank = 0
  return rows.map((row, i) => {
    if (i === 0 || row.current.score !== rows[i - 1].current.score) rank = i + 1
    return { ...row, rank }
  })
}

/* ---------- Weekly check-in ---------- */

export interface CheckInMeasure {
  key: PhysiqueKey
  label: string
  unit: string
  last: number | null
  current: number | null
  change: number | null
}

export interface CheckIn {
  week: WeekKey
  previousWeek: WeekKey
  measures: CheckInMeasure[]
  photos: { last?: string; current?: string }
  scores: { last: ScoreItem[]; current: ScoreItem[] }
}

/** This week against the one before, for one client: numbers, front photo and scorecard. */
export function checkIn(member: Member, week: WeekKey, today = new Date()): CheckIn {
  const previousWeek = shiftWeek(week, -1)
  const now = member.weeks[week]
  const before = member.weeks[previousWeek]
  const measures = PHYSIQUE_FIELDS.filter((f) => !('text' in f && f.text)).map((f) => {
    const last = num(before?.physique[f.key])
    const current = num(now?.physique[f.key])
    return {
      key: f.key,
      label: f.label,
      unit: f.unit,
      last,
      current,
      change: last !== null && current !== null ? Math.round((current - last) * 10) / 10 : null,
    }
  })
  return {
    week,
    previousWeek,
    measures,
    photos: { last: before?.photos.front?.id, current: now?.photos.front?.id },
    scores: { last: scorecard(member, 'weekly', previousWeek, today), current: scorecard(member, 'weekly', week, today) },
  }
}
