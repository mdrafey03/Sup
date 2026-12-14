import { addDays, dayIndexOf, toDateKey, weekKeyOf } from './dates'
import { dayCardioMinutes, num } from './metrics'
import type { FitnessDay, Member, NutritionDay } from './types'

/**
 * The elite-sport standards the app follows (see docs/elite-standard-review.md):
 * session RPE × minutes for training load (Foster), this week's load against the last
 * four weeks' average (acute:chronic), a 7-day average of morning weight, and protein
 * spread across meals (ISSN: about 0.25 g/kg, 20 g or more, every 3–4 hours).
 */

const dayOf = (member: Member, date: Date): FitnessDay | undefined => member.weeks[weekKeyOf(date)]?.fitness[dayIndexOf(date)]

/** Minutes trained: what was typed, else the cardio logged. */
export function sessionMinutes(f: FitnessDay | undefined): number | null {
  const typed = num(f?.minutes)
  if (typed !== null && typed > 0) return typed
  const cardio = dayCardioMinutes(f)
  return cardio > 0 ? cardio : null
}

/** Session RPE (0–10, the "Workout intensity" rating) × minutes, in arbitrary units. */
export function sessionLoad(f: FitnessDay | undefined): number | null {
  const rpe = f?.checkIn?.ratings.intensity
  const minutes = sessionMinutes(f)
  if (rpe === undefined || minutes === null) return null
  return Math.round(rpe * minutes)
}

export type LoadZone = 'building' | 'low' | 'sweet' | 'rising' | 'spike'

export const LOAD_ZONE: Record<LoadZone, { label: string; advice: string; tone: 'good' | 'warn' | 'bad' | 'neutral' }> = {
  building: { label: 'Building history', advice: 'Rate intensity and log minutes for 3 weeks to see your load ratio.', tone: 'neutral' },
  low: { label: 'Under-loading', advice: 'Training less than usual. Fine for a deload; otherwise build back up.', tone: 'warn' },
  sweet: { label: 'Sweet spot', advice: 'Load is in line with what your body is used to.', tone: 'good' },
  rising: { label: 'Rising fast', advice: 'Load is climbing. Keep sleep and protein high and watch soreness.', tone: 'warn' },
  spike: { label: 'Spike', advice: 'Well above your usual load. Ease off to cut injury risk.', tone: 'bad' },
}

export interface LoadSummary {
  /** Load each day for the last 28 days, oldest first. */
  days: { date: Date; load: number | null }[]
  acute: number
  /** Average weekly load over 28 days. */
  chronic: number
  ratio: number | null
  zone: LoadZone
  /** Days in the window with a load recorded. */
  logged: number
}

export function loadSummary(member: Member, today = new Date()): LoadSummary {
  const days = Array.from({ length: 28 }, (_, i) => {
    const date = addDays(today, i - 27)
    return { date, load: sessionLoad(dayOf(member, date)) }
  })
  const sum = (list: typeof days) => list.reduce((a, d) => a + (d.load ?? 0), 0)
  const acute = sum(days.slice(-7))
  const chronic = Math.round(sum(days) / 4)
  const logged = days.filter((d) => d.load !== null).length
  // A ratio needs a real base: at least 8 sessions spread over the 4 weeks.
  const firstLogged = days.findIndex((d) => d.load !== null)
  const enough = logged >= 8 && firstLogged !== -1 && firstLogged <= 13 && chronic > 0
  const ratio = enough ? Math.round((acute / chronic) * 100) / 100 : null
  const zone: LoadZone = ratio === null ? 'building' : ratio < 0.8 ? 'low' : ratio <= 1.3 ? 'sweet' : ratio <= 1.5 ? 'rising' : 'spike'
  return { days, acute, chronic, ratio, zone, logged }
}

export interface WeightTrend {
  /** Average of the last 7 days' morning weights. */
  avg: number | null
  /** Average of the 7 days before that. */
  prevAvg: number | null
  change: number | null
  /** Morning weighs in the last 7 days. */
  count: number
  latest: number | null
  /** Today's weight against the 7-day average, %: more than 1 % down may mean dehydration. */
  todayVsAvg: number | null
}

const round1 = (n: number) => Math.round(n * 10) / 10
const mean = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null)

export function weightTrend(member: Member, today = new Date()): WeightTrend {
  const weighs = (from: number, to: number) =>
    Array.from({ length: to - from }, (_, i) => num(dayOf(member, addDays(today, -(from + i)))?.weight)).filter((v): v is number => v !== null && v > 0)
  const last = weighs(0, 7)
  const prev = weighs(7, 14)
  const avg = mean(last)
  const prevAvg = mean(prev)
  const latest = num(dayOf(member, today)?.weight)
  return {
    avg: avg === null ? null : round1(avg),
    prevAvg: prevAvg === null ? null : round1(prevAvg),
    change: avg !== null && prevAvg !== null ? round1(avg - prevAvg) : null,
    count: last.length,
    latest,
    todayVsAvg: latest !== null && avg !== null && last.length >= 3 ? round1(((latest - avg) / avg) * 100) : null,
  }
}

/** The same 7-day average, for a week of the report (its last day as "today"). */
export const weekWeightTrend = (member: Member, weekKey: string) => weightTrend(member, addDays(new Date(`${weekKey}T12:00:00`), 6))

export interface ProteinSpread {
  /** Grams per meal that counts as a proper protein feed. */
  threshold: number
  meals: { id: string; protein: number; hit: boolean }[]
  hits: number
}

/** Meals with a proper protein feed: about 0.25 g per kg, at least 20 g. */
export function proteinSpread(day: NutritionDay | undefined, weightKg: number | null): ProteinSpread {
  const threshold = Math.max(20, Math.round(0.25 * (weightKg ?? 80)))
  const meals = Object.entries(day?.meals ?? {})
    .map(([id, items]) => ({ id, protein: Math.round((items ?? []).reduce((a, f) => a + (num(f.pro) ?? 0), 0)) }))
    .filter((m) => m.protein > 0)
    .map((m) => ({ ...m, hit: m.protein >= threshold }))
  return { threshold, meals, hits: meals.filter((m) => m.hit).length }
}

/** For tests and debugging: the date key of each day in the load window. */
export const loadWindowKeys = (today = new Date()) => Array.from({ length: 28 }, (_, i) => toDateKey(addDays(today, i - 27)))
