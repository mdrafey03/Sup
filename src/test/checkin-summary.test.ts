import { describe, expect, it } from 'vitest'
import { checkinDue, dayIntake, dayScore, summarize, type LogEntry } from '@/lib/checkin-summary'
import type { NutritionPlan, TrainingPlan } from '@/lib/coaching-api'

const ex = { id: 'sq', name: 'Squat', sets: '3', reps: '8', rest: '', effort: '', note: '', video: '' }
const rest = { name: '', rest: true, warmup: '', exercises: [], cardio: '' }
const train = { name: 'Lower', rest: false, warmup: '', exercises: [ex], cardio: '' }
// 2027-01-04 is a Monday.
const TRAINING: TrainingPlan = { startDate: '2027-01-04', weeks: '8', progression: '', note: '', days: { mon: train, tue: rest, wed: train, thu: rest, fri: train, sat: rest, sun: rest } }
const NUTRITION: NutritionPlan = {
  targets: { kcal: '2000', protein: '150', carbs: '', fat: '', fiber: '', water: '3', steps: '10000' },
  basis: '',
  meals: [
    { id: 'b', name: 'Breakfast', options: [{ id: 'b1', text: 'Oats', kcal: '500', protein: '40' }] },
    { id: 'l', name: 'Lunch', options: [{ id: 'l1', text: 'Dal rice', kcal: '700', protein: '35' }] },
  ],
  supplements: [],
  guidelines: '',
  note: '',
}

describe('daily score and intake', () => {
  it('adds up ticked options and typed extras', () => {
    expect(dayIntake({ food: { b: { option: 'b1' }, l: { other: 'Chicken roll', kcal: '650', protein: '45' } } }, NUTRITION)).toEqual({ kcal: 1150, protein: 85 })
  })

  it('scores training, meals, steps and water on a training day', () => {
    // Training done (1) + 2/2 meals (1) + 5000/10000 steps (0.5) + 3/3 water (1) = 87.5 → 88
    expect(dayScore({ training: { done: true }, food: { b: { option: 'b1' }, l: { option: 'l1' } }, steps: '5000', water: '3' }, '2027-01-04', TRAINING, NUTRITION)).toBe(88)
    // Rest day: no training part.
    expect(dayScore({ steps: '10000', water: '3' }, '2027-01-05', TRAINING, NUTRITION)).toBe(67)
  })
})

describe('when check-ins are due', () => {
  it('weekly on the chosen day, for 3 days', () => {
    expect(checkinDue('2027-01-10', 0, null)).toEqual({ kind: 'weekly', periodStart: '2027-01-04', dueOn: '2027-01-10' })
    expect(checkinDue('2027-01-12', 0, null)?.dueOn).toBe('2027-01-10')
    expect(checkinDue('2027-01-14', 0, null)).toBeNull()
  })

  it('every 4th week the monthly one replaces the weekly', () => {
    // Anchor Sun 3 Jan: 31 Jan is 4 weeks later → monthly covering 4–31 Jan.
    expect(checkinDue('2027-01-31', 0, '2027-01-03')).toEqual({ kind: 'monthly', periodStart: '2027-01-04', dueOn: '2027-01-31' })
    expect(checkinDue('2027-01-24', 0, '2027-01-03')?.kind).toBe('weekly')
  })
})

describe('check-in summary', () => {
  it('works out sessions, averages, weight change, food days and load', () => {
    const logs: LogEntry[] = [
      // the week before: weight 71
      ...['2026-12-28', '2026-12-29', '2026-12-30'].map((date) => ({ date, data: { weight: '71' } })),
      { date: '2027-01-04', data: { weight: '70.4', training: { done: true, minutes: '60', intensity: 7 }, steps: '9000', sleep: '7', food: { b: { option: 'b1' }, l: { option: 'l1' }, x: { other: 'Paneer', kcal: '800', protein: '70' } } } },
      { date: '2027-01-06', data: { weight: '70.2', training: { sets: { sq: [{ w: '40', r: '8' }] }, minutes: '50', intensity: 8 }, steps: '11000', sleep: '6' } },
      { date: '2027-01-08', data: { weight: '70', steps: '7000', sleep: '8' } },
    ]
    const s = summarize(logs, '2027-01-04', '2027-01-10', TRAINING, NUTRITION)
    expect(s).toMatchObject({
      daysLogged: 3,
      sessionsDone: 2,
      sessionsPlanned: 3,
      avgSteps: 9000,
      avgSleep: 7,
      avgWeight: 70.2,
      weightChange: -0.8,
      kcalDays: 1, // 2000 eaten on the 4th
      proteinDays: 1, // 145 g on the 4th ≥ 90% of 150
      load: 820,
    })
  })
})
