/** Which plates make up a weight. */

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
