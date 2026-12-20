import type { NutritionPlan, Stage, TrainingPlan } from '../protocol'
import { addDaysIso, dayScore, parseDay, sessionFor, type LogEntry } from './summary'

/**
 * One card on the coach's client board: colour, numbers, check-in status and flags,
 * worked out from the client's file, logs, check-ins and plans. Pure, so it is tested
 * on its own and the server and app agree.
 */

export type BoardStatus = 'green' | 'amber' | 'red' | 'grey'
export type FlagKey = 'erase' | 'doctor' | 'renewal' | 'load' | 'weight' | 'sleep' | 'strain' | 'questions' | 'note'

export interface BoardFlag {
  key: FlagKey
  text: string
}

export interface BoardInput {
  fileId: string
  name: string
  phone: string
  stage: Stage
  hasAccount: boolean
  consentGiven: boolean
  doctorFlag: boolean
  paidUntil: string | null
  checkinDay: number
  monthlyAnchor: string | null
  /** Set when the client asked for their data to be deleted. */
  deleteRequestedAt?: number | null
  /** From the intake: fat / muscle / strength / fitness / event. */
  goal: string | null
  /** Last 35 days of logs. */
  logs: LogEntry[]
  checkins: { kind: 'weekly' | 'monthly'; periodStart: string; reviewed: boolean; questions: string }[]
  training: TrainingPlan | null
  nutrition: NutritionPlan | null
}

export interface BoardRow {
  fileId: string
  name: string
  phone: string
  stage: Stage
  status: BoardStatus
  lastLog: string | null
  todayScore: number | null
  avgScore7: number | null
  streak: number
  weightAvg7: number | null
  /** Change of the 7-day weight average against the 7 days before. */
  weightTrend: number | null
  sessionsDone: number
  sessionsPlanned: number
  checkin: 'due' | 'overdue' | 'review' | null
  flags: BoardFlag[]
}

const num = (v: unknown) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(',', '.')) : NaN
  return Number.isFinite(n) && n > 0 ? n : null
}
const mean = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null)
const r1 = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10)
const daysBetween = (a: string, b: string) => Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86_400_000)

/** The weekly/monthly check-in that falls on or before today, and its period. */
function latestDue(today: string, checkinDay: number, anchor: string | null) {
  const back = (parseDay(today).getDay() - checkinDay + 7) % 7
  const dueOn = addDaysIso(today, -back)
  if (anchor) {
    const weeks = Math.round(daysBetween(anchor, dueOn) / 7)
    if (weeks >= 4 && weeks % 4 === 0) return { kind: 'monthly' as const, periodStart: addDaysIso(dueOn, -27), dueOn }
  }
  return { kind: 'weekly' as const, periodStart: addDaysIso(dueOn, -6), dueOn }
}

export function boardRow(input: BoardInput, today: string): BoardRow {
  const byDate = new Map(input.logs.map((l) => [l.date, l.data]))
  const dates = [...byDate.keys()].sort()
  const lastLog = dates.at(-1) ?? null
  const window = (from: number, to: number) => input.logs.filter((l) => l.date >= addDaysIso(today, -to) && l.date <= addDaysIso(today, -from))
  const week = window(0, 6)

  // Colour: active clients only; quiet = nothing logged today or yesterday.
  const active = input.hasAccount && input.consentGiven && (input.stage === 'active' || input.stage === 'fitness_test')
  const status: BoardStatus = !active ? 'grey' : byDate.has(today) ? 'green' : lastLog === addDaysIso(today, -1) ? 'amber' : 'red'

  let streak = 0
  for (let d = byDate.has(today) ? today : addDaysIso(today, -1); byDate.has(d); d = addDaysIso(d, -1)) streak++

  const scores = week.map((l) => dayScore(l.data, l.date, input.training, input.nutrition)).filter((n): n is number => n !== null)
  const todayScore = byDate.has(today) ? dayScore(byDate.get(today), today, input.training, input.nutrition) : null

  const weights = (list: LogEntry[]) => list.map((l) => num(l.data.weight)).filter((n): n is number => n !== null)
  const w0 = mean(weights(week))
  const w1 = mean(weights(window(7, 13)))
  const w2 = mean(weights(window(14, 20)))

  let sessionsPlanned = 0
  let sessionsDone = 0
  for (let i = 0; i < 7; i++) {
    const d = addDaysIso(today, -i)
    if (!sessionFor(input.training, d)) continue
    sessionsPlanned++
    const log = byDate.get(d)
    if (log && (log.training?.done === true || Object.values(log.training?.sets ?? {}).flat().some((s) => s.r))) sessionsDone++
  }

  /* ----- Check-in status ----- */
  const anchor = input.monthlyAnchor ?? input.training?.startDate ?? null
  const due = latestDue(today, input.checkinDay, anchor)
  const sent = input.checkins.some((c) => c.kind === due.kind && c.periodStart === due.periodStart)
  const waiting = input.checkins.some((c) => !c.reviewed)
  const checkin: BoardRow['checkin'] = waiting ? 'review' : !active || sent ? null : daysBetween(due.dueOn, today) <= 2 ? 'due' : 'overdue'

  /* ----- Flags ----- */
  const flags: BoardFlag[] = []
  if (input.deleteRequestedAt) flags.push({ key: 'erase', text: 'Asked to delete their data' })
  if (input.doctorFlag) flags.push({ key: 'doctor', text: 'Doctor clearance needed' })
  if (input.paidUntil) {
    const left = daysBetween(today, input.paidUntil)
    if (left < 0) flags.push({ key: 'renewal', text: `Renewal overdue (paid until ${input.paidUntil})` })
    else if (left <= 5) flags.push({ key: 'renewal', text: `Renewal due ${input.paidUntil}` })
  }
  const load = (list: LogEntry[]) =>
    list.reduce((s, l) => {
      const m = num(l.data.training?.minutes)
      const rpe = l.data.training?.intensity
      return m && rpe !== undefined ? s + m * rpe : s
    }, 0)
  const acute = load(week)
  const chronic = load(window(0, 27)) / 4
  const history = dates.length ? daysBetween(dates[0], today) : 0
  if (history >= 14 && chronic > 0 && acute / chronic > 1.5) flags.push({ key: 'load', text: `Training load spike (×${(acute / chronic).toFixed(1)} their usual week)` })
  if (w0 !== null && w1 !== null && w2 !== null) {
    const up = w0 > w1 && w1 > w2
    const down = w0 < w1 && w1 < w2
    if ((input.goal === 'fat' && up) || (input.goal === 'muscle' && down)) flags.push({ key: 'weight', text: `Weight going the wrong way 2 weeks running (${r1(w2)} → ${r1(w0)} kg)` })
  }
  const sleeps = week.map((l) => num(l.data.sleep)).filter((n): n is number => n !== null)
  if (sleeps.length >= 3 && (mean(sleeps) ?? 9) < 6) flags.push({ key: 'sleep', text: `Sleeping ${r1(mean(sleeps))} h on average` })
  const strainDays = week.filter((l) => (l.data.ratings?.soreness ?? 0) >= 8 || (l.data.ratings?.stress ?? 0) >= 8).length
  if (strainDays >= 2) flags.push({ key: 'strain', text: `High soreness or stress on ${strainDays} days` })
  if (input.checkins.some((c) => !c.reviewed && c.questions.trim())) flags.push({ key: 'questions', text: 'Has questions for you' })
  const note = byDate.get(today)?.note?.trim()
  if (note) flags.push({ key: 'note', text: `Note today: “${note.slice(0, 80)}”` })

  return {
    fileId: input.fileId,
    name: input.name,
    phone: input.phone,
    stage: input.stage,
    status,
    lastLog,
    todayScore,
    avgScore7: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    streak,
    weightAvg7: r1(w0),
    weightTrend: w0 !== null && w1 !== null ? r1(w0 - w1) : null,
    sessionsDone,
    sessionsPlanned,
    checkin,
    flags,
  }
}

const STATUS_RANK: Record<BoardStatus, number> = { red: 0, amber: 2, green: 3, grey: 4 }

/** Who needs you first: quiet, then check-ins to review/overdue, then most flags. */
export function sortBoard(rows: BoardRow[]) {
  const rank = (r: BoardRow) => (r.status === 'red' ? 0 : r.checkin === 'review' || r.checkin === 'overdue' ? 1 : STATUS_RANK[r.status])
  return [...rows].sort((a, b) => rank(a) - rank(b) || b.flags.length - a.flags.length || a.name.localeCompare(b.name))
}
