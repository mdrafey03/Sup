import { describe, expect, it } from 'vitest'
import { isPlainNumber } from '@/components/motion/motion'

describe('which stat values roll', () => {
  it('rolls plain numbers, grouped or decimal', () => {
    for (const v of ['0', '12486', '12,486', '1,12,486', '71.8', '-0.4']) expect(isPlainNumber(v)).toBe(true)
  })
  it('leaves counts, ranges and labels still', () => {
    for (const v of ['3/7', '—', '2 / 2', 'Week 52', '7h 20m', '', '12,48', '1.2.3']) expect(isPlainNumber(v)).toBe(false)
  })
})
