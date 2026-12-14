import { describe, expect, it } from 'vitest'
import { bodyScore, hydrationTarget, ratingBand, reportText, whatsappLink, type DaySnapshot } from '@/lib/checkin'
import { blankMember } from '@/lib/factory'

const snap = (over: Partial<DaySnapshot> = {}): DaySnapshot => ({
  date: new Date(2026, 11, 7),
  label: 'Monday, 7 Dec 2026',
  trained: true,
  focus: 'Push',
  exercises: 5,
  sets: 16,
  supersets: 1,
  cardioMinutes: 6,
  distance: 1.2,
  burn: 2900,
  steps: 11000,
  sleep: 7.5,
  rhr: 56,
  hrv: 70,
  recovery: 72,
  protein: 150,
  calories: 2300,
  weight: 78,
  minutes: null,
  morningWeight: null,
  weightAvg: null,
  proteinHits: 0,
  proteinMeals: 0,
  proteinThreshold: 20,
  ...over,
})

describe('daily check-in', () => {
  it('uses the trainer’s rating guide, with 0 for none', () => {
    expect([0, 1, 3, 4, 6, 7, 8, 9, 10].map(ratingBand)).toEqual([
      'none',
      'low',
      'low',
      'moderate',
      'moderate',
      'high',
      'high',
      'very high',
      'very high',
    ])
  })

  it('treats no pain at all as a perfect score for that part', () => {
    const none = bodyScore(snap({ recovery: null, sleep: null }), { soreness: 0, discomfort: 0, stress: 0, fatigue: 0, energy: 10 }, 3.2)
    expect(none.parts.find((p) => p.label === 'How you feel')?.value).toBe(100)
  })

  it('sets water from body weight, more on training days', () => {
    expect(hydrationTarget(78, false)).toBe(2.7)
    expect(hydrationTarget(78, true)).toBe(3.2)
  })

  it('scores a well-recovered day highly', () => {
    const s = bodyScore(snap(), { energy: 8, soreness: 3, fatigue: 3, stress: 2, discomfort: 1 }, 3.2)
    expect(s.score).toBeGreaterThanOrEqual(75)
    expect(s.label).toBe('Recovered well')
  })

  it('flags a run-down day with clear advice', () => {
    const s = bodyScore(snap({ recovery: 25, sleep: 5.5 }), { energy: 2, soreness: 9, fatigue: 9, stress: 8, discomfort: 7 }, 1.5)
    expect(s.score).toBeLessThan(40)
    expect(s.advice.join(' ')).toMatch(/water/)
    expect(s.advice.join(' ')).toMatch(/soreness/i)
    expect(s.advice.join(' ')).toMatch(/rest or recovery day/)
  })

  it('needs at least two inputs before giving a score', () => {
    expect(bodyScore(snap({ recovery: null, sleep: null }), {}, null).score).toBeNull()
  })

  it('writes a WhatsApp-ready report to the trainer’s number', () => {
    const text = reportText(blankMember('Rafey'), snap(), { intensity: 8, energy: 7 }, 3, 'Left shoulder tight', [], '9/12')
    expect(text).toMatch(/📋 \*DAILY REPORT\*/)
    expect(text).toMatch(/Intensity \*8\/10\* _high_/)
    expect(text).toMatch(/Water \*3 \/ 3.2 L\*/)
    expect(text).toMatch(/Goals hit: \*9\/12\*/)
    expect(text).toMatch(/^> 📝 Left shoulder tight$/m)
    expect(whatsappLink('hi there', '+91 98765 43210')).toBe('https://wa.me/919876543210?text=hi%20there')
  })
})

describe('elite additions to the daily report', () => {
  it('shows session minutes and load (intensity × minutes)', () => {
    const text = reportText(blankMember('Rafey'), snap({ minutes: 60 }), { intensity: 8 }, null, '')
    expect(text).toMatch(/Intensity \*8\/10\* _high_ · \*60 min\* · load \*480\*/)
    expect(bodyScore(snap({ minutes: 60 }), { intensity: 8 }, null).load).toBe('high (8/10) · 60 min · load 480')
  })

  it('adds morning weight with the 7-day average, and the protein spread', () => {
    const text = reportText(blankMember('Rafey'), snap({ morningWeight: 81.9, weightAvg: 82.2, proteinMeals: 4, proteinHits: 3, proteinThreshold: 20 }), {}, null, '')
    expect(text).toMatch(/Morning weight \*81\.9 kg\* · 7-day avg _82\.2 kg_/)
    expect(text).toMatch(/Protein spread \*3 of 4 meals\* with 20 g\+/)
    expect(bodyScore(snap({ proteinMeals: 4, proteinHits: 2 }), {}, null).advice.join(' ')).toMatch(/Spread protein: 2 of 4 meals/)
  })
})
