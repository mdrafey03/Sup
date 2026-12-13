import { DAY_LONG, dateOfDay, formatDate } from './dates'
import { dayCardioMinutes, dayDistance, dayExercises, dayMacros, daySupersets, dayWorkingSets, formatNumber, hasTraining, num, valueAsOf } from './metrics'
import type { CheckInRating, DayIndex, FitnessDay, Member, WeekKey } from './types'
import { CHECKIN_RATINGS } from './types'

/**
 * The daily post-training check-in: what the logs and WHOOP already know, what the
 * person rates on the trainer's 0–10 guide, and one "body score" that sums up how
 * recovered they are going into tomorrow.
 */

export type Band = 'none' | 'low' | 'moderate' | 'high' | 'very high'

/** The trainer's guide, plus 0 for none: 1–3 low, 4–6 moderate, 7–8 high, 9–10 very high. */
export function ratingBand(n: number): Band {
  if (n <= 0) return 'none'
  if (n <= 3) return 'low'
  if (n <= 6) return 'moderate'
  if (n <= 8) return 'high'
  return 'very high'
}

/** Water to aim for: 35 ml per kg of body weight, plus half a litre on training days. */
export function hydrationTarget(weightKg: number | null, trained: boolean) {
  const base = ((weightKg ?? 70) * 35) / 1000
  return Math.round((base + (trained ? 0.5 : 0)) * 10) / 10
}

export interface DaySnapshot {
  date: Date
  label: string
  trained: boolean
  focus: string
  exercises: number
  sets: number
  supersets: number
  cardioMinutes: number
  distance: number
  burn: number | null
  steps: number | null
  sleep: number | null
  rhr: number | null
  hrv: number | null
  recovery: number | null
  protein: number
  calories: number
  weight: number | null
}

/** Everything the app already knows about the day, so the check-in never asks twice. */
export function daySnapshot(member: Member, week: WeekKey, day: DayIndex): DaySnapshot {
  const w = member.weeks[week]
  const f: FitnessDay | undefined = w?.fitness[day]
  const macros = dayMacros(w?.nutrition[day])
  return {
    date: dateOfDay(week, day),
    label: `${DAY_LONG[day - 1]}, ${formatDate(dateOfDay(week, day))}`,
    trained: hasTraining(f),
    focus: f?.type ?? '',
    exercises: dayExercises(f),
    sets: dayWorkingSets(f),
    supersets: daySupersets(f),
    cardioMinutes: dayCardioMinutes(f),
    distance: dayDistance(f),
    burn: num(f?.burn),
    steps: num(f?.steps),
    sleep: num(f?.sleep) || null,
    rhr: num(f?.rhr) || null,
    hrv: num(f?.hrv) || null,
    recovery: num(f?.recovery),
    protein: macros.pro,
    calories: macros.cal,
    weight: valueAsOf(member, 'weight', week),
  }
}

export interface BodyScore {
  /** 0–100, or null until there's enough to say anything. */
  score: number | null
  label: string
  /** What went into it, for the "how is this worked out" line. */
  parts: { label: string; value: number; weight: number }[]
  /** Plain next steps. */
  advice: string[]
  hydrationTarget: number
  /** Training load in words, from intensity, calories and steps. */
  load: string
}

const clamp = (n: number) => Math.max(0, Math.min(100, n))

/**
 * Weighted blend of what's known: WHOOP recovery 30 %, sleep 20 %, hydration 10 % and
 * how the person feels 40 % (energy up is good; soreness, fatigue, stress and
 * discomfort up are not). Parts with no data are left out and the rest re-weighted.
 */
export function bodyScore(snap: DaySnapshot, ratings: Partial<Record<CheckInRating, number>>, water: number | null): BodyScore {
  const target = hydrationTarget(snap.weight, snap.trained)
  const parts: BodyScore['parts'] = []
  if (snap.recovery !== null) parts.push({ label: 'Recovery', value: clamp(snap.recovery), weight: 30 })
  if (snap.sleep !== null) parts.push({ label: 'Sleep', value: clamp((snap.sleep / 8) * 100), weight: 20 })
  if (water !== null) parts.push({ label: 'Hydration', value: clamp((water / target) * 100), weight: 10 })
  const feel = CHECKIN_RATINGS.filter((r) => r.key !== 'intensity' && ratings[r.key] !== undefined).map((r) => {
    const n = ratings[r.key]!
    // 0–10 maps straight onto 0–100: no soreness at all is a full 100.
    return r.goodHigh ? n * 10 : (10 - n) * 10
  })
  if (feel.length) parts.push({ label: 'How you feel', value: clamp(feel.reduce((a, b) => a + b, 0) / feel.length), weight: 40 })

  const totalWeight = parts.reduce((a, p) => a + p.weight, 0)
  const score = parts.length >= 2 ? Math.round(parts.reduce((a, p) => a + p.value * p.weight, 0) / totalWeight) : null

  const advice: string[] = []
  if (water !== null && water < target * 0.8) advice.push(`Drink about ${formatNumber(Math.round((target - water) * 10) / 10)} L more water (target ${target} L).`)
  if ((ratings.soreness ?? 0) >= 7) advice.push('High soreness: mobility work, stretching or a lighter session tomorrow.')
  if ((ratings.discomfort ?? 0) >= 7) advice.push('Pain or discomfort is high: tell your trainer which area, and avoid loading it.')
  if ((ratings.stress ?? 0) >= 7) advice.push('Stress is high: wind down early and protect your sleep tonight.')
  if (snap.sleep !== null && snap.sleep < 7) advice.push(`Slept ${snap.sleep} h: aim for 7–8 h tonight.`)
  if (snap.recovery !== null && snap.recovery < 34) advice.push('WHOOP recovery is low: keep tomorrow easy.')
  if (snap.trained && snap.protein > 0 && snap.weight && snap.protein < snap.weight * 1.6) {
    advice.push(`Protein is ${Math.round(snap.protein)} g: add some before bed to support repair.`)
  }

  const label =
    score === null ? 'Add a few answers' : score >= 75 ? 'Recovered well' : score >= 55 ? 'Holding up' : score >= 40 ? 'Run down' : 'Needs rest'
  if (score !== null && score >= 75 && !advice.length) advice.push('All good. Ready to train hard tomorrow.')
  if (score !== null && score < 40) advice.push('Consider a rest or recovery day tomorrow.')

  // Load: intensity first; calories and steps back it up when intensity isn't rated.
  const intensity = ratings.intensity
  const load =
    intensity !== undefined
      ? `${ratingBand(intensity)} (${intensity}/10)`
      : snap.burn !== null && snap.burn > 0
        ? snap.burn > 3000
          ? 'high (by calories)'
          : snap.burn > 2200
            ? 'moderate (by calories)'
            : 'low (by calories)'
        : snap.trained
          ? 'not rated'
          : 'rest day'

  return { score, label, parts, advice, hydrationTarget: target, load }
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** The message sent to the trainer: short lines, readable in WhatsApp. */
export function reportText(
  member: Member,
  snap: DaySnapshot,
  ratings: Partial<Record<CheckInRating, number>>,
  water: number | null,
  notes: string,
  /** The day's goals result, placed right after the body score. */
  goals: string[] = [],
) {
  const body = bodyScore(snap, ratings, water)
  const lines: string[] = []
  lines.push(`*Daily fitness check-in · ${member.name || 'Client'}*`)
  lines.push(snap.label)
  lines.push('')
  if (body.score !== null) lines.push(`Body score: *${body.score}/100*, ${body.label.toLowerCase()}`)
  lines.push('')
  if (goals.length) lines.push(...goals, '')
  lines.push('*Training*')
  if (snap.trained) {
    lines.push(
      `${snap.focus ? `${snap.focus}: ` : ''}${plural(snap.exercises, 'exercise')}, ${plural(snap.sets, 'set')}${snap.supersets ? `, ${plural(snap.supersets, 'superset')}` : ''}`,
    )
    if (snap.cardioMinutes) lines.push(`Cardio: ${formatNumber(snap.cardioMinutes)} min${snap.distance ? `, ${formatNumber(snap.distance)} km` : ''}`)
  } else {
    lines.push('Rest day')
  }
  lines.push(`Workout intensity: ${ratings.intensity !== undefined ? `${ratings.intensity}/10 (${ratingBand(ratings.intensity)})` : 'not rated'}`)
  if (snap.burn !== null) lines.push(`Calories burned: ${formatNumber(snap.burn, 0)} kcal`)
  if (snap.steps !== null) lines.push(`Steps: ${formatNumber(snap.steps, 0)}`)
  lines.push('')
  lines.push('*Recovery*')
  lines.push(`Sleep: ${snap.sleep !== null ? `${snap.sleep} h` : 'not logged'}`)
  if (snap.recovery !== null) lines.push(`WHOOP recovery: ${snap.recovery}%`)
  if (snap.rhr !== null) lines.push(`Resting HR: ${snap.rhr} bpm${snap.hrv !== null ? ` · HRV ${snap.hrv} ms` : ''}`)
  lines.push(`Hydration: ${water !== null ? `${formatNumber(water)} L of ${body.hydrationTarget} L` : 'not logged'}`)
  lines.push('')
  lines.push('*How I feel* (0 none, 1–3 low, 4–6 moderate, 7–8 high, 9–10 very high)')
  for (const r of CHECKIN_RATINGS) {
    if (r.key === 'intensity') continue
    const n = ratings[r.key]
    lines.push(`${r.label}: ${n !== undefined ? `${n}/10 (${ratingBand(n)})` : '–'}`)
  }
  if (notes.trim()) {
    lines.push('')
    lines.push(`*Notes:* ${notes.trim()}`)
  }
  if (body.advice.length) {
    lines.push('')
    lines.push('*For tomorrow*')
    for (const a of body.advice) lines.push(`• ${a}`)
  }
  lines.push('')
  lines.push('Sent from Fit Track')
  return lines.join('\n')
}

/** Opens WhatsApp with the report ready to send, to the trainer when a number is saved. */
export function whatsappLink(text: string, phone?: string) {
  const digits = phone?.replace(/\D/g, '') ?? ''
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}
