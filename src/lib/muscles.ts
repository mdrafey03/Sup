import { num } from './metrics'
import type { DayEntry } from './today-story'

/**
 * Which muscles an exercise trains, from its name, and how hard each muscle worked over a
 * stretch of days. Drives the body scan on Today: 2 = trained hard, 1 = worked, 0 = rested.
 */

export const MUSCLES = ['chest', 'frontDelts', 'sideDelts', 'rearDelts', 'lats', 'upperBack', 'biceps', 'triceps', 'forearms', 'core', 'glutes', 'quads', 'hamstrings', 'calves'] as const
export type Muscle = (typeof MUSCLES)[number]
export type MuscleLevels = Record<Muscle, 0 | 1 | 2>

/** [pattern, primary muscles, secondary muscles]. First match wins, so specific names go first. */
const RULES: [RegExp, Muscle[], Muscle[]][] = [
  [/face ?pull|rear ?delt|reverse ?fly|reverse ?pec/, ['rearDelts'], ['upperBack']],
  [/lateral|side raise|upright row/, ['sideDelts'], ['upperBack']],
  [/front raise/, ['frontDelts'], []],
  [/shoulder press|overhead press|military|ohp|arnold|push press/, ['frontDelts', 'sideDelts'], ['triceps']],
  [/shrug/, ['upperBack'], []],
  [/pull ?down|pull[- ]?up|chin[- ]?up|lat /, ['lats'], ['biceps', 'rearDelts']],
  [/row|t-bar|seal/, ['lats', 'upperBack'], ['biceps', 'rearDelts']],
  [/pullover/, ['lats'], ['chest']],
  [/rack ?pull|deadlift|rdl|good morning|hip hinge/, ['hamstrings', 'glutes'], ['upperBack', 'forearms']],
  [/bench|chest press|push[- ]?up|dip|pec deck|fly|flye|cable cross/, ['chest'], ['frontDelts', 'triceps']],
  [/leg extension/, ['quads'], []],
  [/leg curl|hamstring|nordic/, ['hamstrings'], []],
  [/curl|hammer|preacher/, ['biceps'], ['forearms']],
  [/tricep|pushdown|push down|skull|overhead extension|cable extension|kickback|close grip/, ['triceps'], []],
  [/wrist|farmer|grip|carry/, ['forearms'], []],
  [/squat|leg press|lunge|split squat|step[- ]?up|hack/, ['quads', 'glutes'], ['hamstrings']],
  [/hip thrust|glute|bridge|kickback|abduct/, ['glutes'], ['hamstrings']],
  [/calf|calves/, ['calves'], []],
  [/crunch|plank|ab |abs|core|sit[- ]?up|leg raise|knee raise|wood ?chop|russian|pallof|hollow/, ['core'], []],
]

export function musclesFor(name: string): { primary: Muscle[]; secondary: Muscle[] } {
  const n = ` ${name.toLowerCase()} `
  for (const [re, primary, secondary] of RULES) if (re.test(n)) return { primary, secondary }
  return { primary: [], secondary: [] }
}

/** Training volume per muscle (kg × reps; bodyweight sets count reps × 10). */
const PLAIN: Record<Muscle, string> = {
  chest: 'chest', frontDelts: 'front shoulders', sideDelts: 'side shoulders', rearDelts: 'rear shoulders', lats: 'lats', upperBack: 'upper back', biceps: 'biceps', triceps: 'triceps',
  forearms: 'forearms', core: 'core', glutes: 'glutes', quads: 'quads', hamstrings: 'hamstrings', calves: 'calves',
}
/** "Works chest, triceps": the muscles an exercise mainly trains, or '' when unknown. */
export function muscleText(name: string): string {
  const { primary } = musclesFor(name)
  return primary.length ? `Works ${primary.map((m) => PLAIN[m]).join(', ')}` : ''
}

export function muscleVolume(days: DayEntry[], from: string, to: string): Record<Muscle, number> {
  const out = Object.fromEntries(MUSCLES.map((m) => [m, 0])) as Record<Muscle, number>
  for (const d of days) {
    if (d.date < from || d.date > to) continue
    for (const e of d.fitness?.strength ?? []) {
      if (e.kind === 'cardio') continue
      const { primary, secondary } = musclesFor(e.name)
      let volume = 0
      for (const s of e.sets) {
        const r = num(s.r)
        if (r === null || r <= 0) continue
        const w = num(s.w)
        volume += (w !== null && w > 0 ? w : 10) * r
      }
      for (const m of primary) out[m] += volume
      for (const m of secondary) out[m] += volume * 0.5
    }
  }
  return out
}

/** Hard = at least 45% of the busiest muscle's volume; worked = anything above 8%. */
export function muscleLevels(volume: Record<Muscle, number>): MuscleLevels {
  const max = Math.max(...Object.values(volume))
  return Object.fromEntries(
    MUSCLES.map((m) => [m, max <= 0 ? 0 : volume[m] >= max * 0.45 ? 2 : volume[m] > max * 0.08 ? 1 : 0]),
  ) as MuscleLevels
}
