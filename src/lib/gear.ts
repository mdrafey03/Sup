/** What the 3D stage in Train shows for an exercise, and which plates make up a weight. */

export type Gear = 'barbell' | 'dumbbell' | 'body'

const NOT_FREE = /machine|cable|smith|leg press|hack|pec deck|pull ?down|push ?down|pushdown|pull[- ]?up|chin[- ]?up|push[- ]?up|dip|plank|crunch|raise machine|leg curl|leg extension|bodyweight|body weight|split squat|t-bar|landmine/
const DUMBBELL = /डम्बल|डंबल|dumb ?bell|\bdb\b|hammer|arnold|goblet|lateral raise|side raise|front raise|concentration|farmer|kettlebell|one[- ]arm row|single[- ]arm/
const BARBELL = /बारबेल|barbell|\bbb\b|bench press|squat|deadlift|\brdl\b|overhead press|\bohp\b|military|push press|bent[- ]?over row|pendlay|good morning|hip thrust|skull|ez[- ]?bar|clean|snatch|preacher/

export function gearFor(name: string): Gear {
  const n = name.toLowerCase()
  if (DUMBBELL.test(n)) return 'dumbbell'
  if (NOT_FREE.test(n)) return 'body'
  return BARBELL.test(n) ? 'barbell' : 'body'
}

export const BAR_KG = 20
export const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25] as const

/** The plates for one side of a 20 kg bar, heaviest first, and what the bar then weighs. */
export function platesFor(kg: number): { side: number[]; total: number } {
  let left = Math.max(0, (kg - BAR_KG) / 2)
  const side: number[] = []
  for (const p of PLATES)
    while (left >= p - 0.001 && side.length < 12) {
      side.push(p)
      left -= p
    }
  return { side, total: BAR_KG + 2 * side.reduce((a, b) => a + b, 0) }
}
