import { describe, expect, it } from 'vitest'
import { comingMoments, DEFAULT_MOMENTS, hourOf, monthDays, spanLabel } from '@/lib/alive'
import { daySteps, fillFromLast } from '@/lib/client-steps'
import type { NutritionPlan, TrainingPlan } from '@/lib/coaching-api'
import { foodKinds } from '@/lib/foods'
import { blankFitnessDay, blankWeek } from '@/lib/factory'
import { platesFor } from '@/lib/gear'
import { moveFor } from '@/lib/moves'
import type { Member } from '@/lib/types'

describe('food on the thali', () => {
  it('finds each dish once, in order', () => {
    expect(foodKinds('2 roti, dal, sabzi, curd')).toEqual(['roti', 'dal', 'sabzi', 'curd'])
    expect(foodKinds('Poha with peanuts, 2 eggs')).toEqual(['rice', 'nuts', 'eggs'])
    expect(foodKinds('2 रोटी, दाल, सब्ज़ी, दही')).toEqual(['roti', 'dal', 'sabzi', 'curd'])
  })
  it('covers the bowl for a food it does not know', () => {
    expect(foodKinds('Something homemade')).toEqual(['covered'])
    expect(foodKinds('')).toEqual([])
  })
})

describe('plates on the bar', () => {
  it('loads each side, heaviest first', () => {
    expect(platesFor(100)).toEqual({ side: [25, 15], total: 100 })
    expect(platesFor(62.5)).toEqual({ side: [20, 1.25], total: 62.5 })
  })
  it('shows the bare bar, and the nearest weight below when plates cannot make it', () => {
    expect(platesFor(20)).toEqual({ side: [], total: 20 })
    expect(platesFor(61)).toEqual({ side: [20], total: 60 })
  })
})

describe('the figure', () => {
  const shows = (name: string) => Object.values(moveFor(name) ?? {}).join(' ')
  it.each([
    ['Barbell bench press', 'bench barbell'],
    ['Dumbbell chest press', 'bench dumbbell'],
    ['Incline dumbbell press', 'incline dumbbell'],
    ['Machine chest press', 'chestpress none'],
    ['Dumbbell fly', 'benchfly dumbbell'],
    ['Seated dumbbell press', 'seatedpress dumbbell'],
    ['Smith machine squat', 'squat barbell'],
    ['Front squat', 'frontsquat barbell'],
    ['Bodyweight squat', 'squat none'],
    ['Bulgarian split squat', 'lunge dumbbell'],
    ['Romanian deadlift', 'hinge barbell'],
    ['Kettlebell swing', 'hinge dumbbell'],
    ['Lat pulldown', 'pulldown cable'],
    ['Leg curl', 'legcurl none'],
    ['Barbell curl', 'curl barbell'],
    ['Walking lunge', 'lunge dumbbell'],
    ['Treadmill run', 'run none'],
    ['Brisk walk', 'walk none'],
    ['डम्बल बेंच प्रेस', 'bench dumbbell'],
  ])('does %s', (name, want) => expect(shows(name)).toBe(want))
  it('never guesses: an exercise it cannot show properly is left to the muscle view', () => {
    for (const name of ['Pallof press', 'Lying leg curl', 'Hamstring stretch', 'Bird dog', 'My own thing', '']) expect(moveFor(name)).toBeNull()
  })
})

describe('the month in Progress', () => {
  const member = { weeks: {} } as unknown as Member
  const week = (member.weeks['2026-12-14'] = blankWeek())
  week.fitness[1] = { ...blankFitnessDay(), strength: [{ id: 'a', name: 'Back squat', sets: [] }] }
  week.fitness[2] = { ...blankFitnessDay(), cardio: [{ id: 'b', activity: 'Running', duration: '30', distance: '', calories: '', hr: '' }] }
  week.fitness[3] = { ...blankFitnessDay(), sleep: '8' }
  week.fitness[4] = { ...blankFitnessDay(), steps: '9000' }
  const on = (date: string, today = '2026-12-17') => monthDays(member, '2026-12', today).find((d) => d.date === date)
  it('tells strength, cardio and recovery apart', () => {
    expect(on('2026-12-14')).toMatchObject({ strength: true, cardio: false, recovery: false })
    expect(on('2026-12-15')).toMatchObject({ strength: false, cardio: true, recovery: false })
    expect(on('2026-12-16')).toMatchObject({ strength: false, cardio: false, recovery: true })
  })
  it('does not call today, the future or an unlogged day recovery', () => {
    expect(on('2026-12-17')?.recovery).toBe(false)
    expect(on('2026-12-17', '2026-12-18')?.recovery).toBe(true)
    expect(on('2026-12-10')?.recovery).toBe(false)
    expect(on('2026-12-20')).toMatchObject({ future: true, recovery: false })
  })
})

describe('the moment clock', () => {
  it('counts down to the next moment, over midnight too', () => {
    expect(comingMoments(DEFAULT_MOMENTS, new Date(2026, 0, 5, 16, 45))[0]).toEqual({ key: 'train', label: 'Training', minutes: 75 })
    expect(comingMoments(DEFAULT_MOMENTS, new Date(2026, 0, 5, 23, 30))[0]).toEqual({ key: 'wake', label: 'Wake', minutes: 420 })
  })
  it('moves on once training is done', () => {
    expect(comingMoments(DEFAULT_MOMENTS, new Date(2026, 0, 5, 16, 45), true).map((m) => m.key)).toEqual(['dinner', 'sleep', 'wake'])
  })
  it('falls back when a time is cleared', () => {
    expect(hourOf('')).toBeNull()
    expect(comingMoments({ ...DEFAULT_MOMENTS, train: '' }, new Date(2026, 0, 5, 17, 0))[0].key).toBe('train')
    expect(spanLabel(75)).toBe('1 h 15 min')
    expect(spanLabel(120)).toBe('2 h')
  })
})

describe("the client's day", () => {
  const rest = { rest: true, name: '', warmup: '', cardio: '', exercises: [] }
  const push = { ...rest, rest: false, name: 'Push', exercises: ['a', 'b'].map((id) => ({ id, name: id, sets: '3', reps: '8', rest: '', effort: '', note: '', video: '' })) }
  const training = { startDate: '2026-01-05', days: { mon: push, tue: rest, wed: rest, thu: rest, fri: rest, sat: rest, sun: rest }, progression: '', note: '' } as unknown as TrainingPlan
  const nutrition = { targets: {}, meals: [{ id: 'm1', name: 'Lunch', options: [{ id: 'o1', text: 'Dal', kcal: '', protein: '' }] }] } as unknown as NutritionPlan

  it('fills step by step', () => {
    const at = (log: Parameters<typeof daySteps>[0]) => Object.fromEntries(daySteps(log, '2026-01-05', training, nutrition).map((s) => [s.id, s.done]))
    expect(at({})).toEqual({ morning: 0, training: 0, food: 0, water: 0 })
    expect(at({ training: { sets: { a: [{ w: '40', r: '8' }] } } }).training).toBe(0.5)
    expect(at({ training: { done: true }, food: { m1: { option: 'o1' } }, water: '2', steps: '8000', weight: '78', sleep: '7', ratings: { energy: 7 } })).toEqual({ morning: 1, training: 1, food: 1, water: 1 })
  })
  it('does not ask for training on a rest day', () => {
    expect(daySteps({}, '2026-01-06', training, null).map((s) => s.id)).toEqual(['morning', 'water'])
  })
  it('fills only empty sets from last time', () => {
    expect(fillFromLast([{ w: '45', r: '6' }], [{ w: '40', r: '8' }, { w: '40', r: '7' }], 3)).toEqual([
      { w: '45', r: '6' },
      { w: '40', r: '7' },
      { w: '40', r: '7' },
    ])
  })
})
