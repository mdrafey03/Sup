import { describe, expect, it } from 'vitest'
import { comingMoments, DEFAULT_MOMENTS, hourOf, monthDays, spanLabel } from '@/lib/alive'
import { daySteps, fillFromLast } from '@/lib/client-steps'
import type { NutritionPlan, TrainingPlan } from '@/lib/coaching-api'
import { EXERCISE_NAMES } from '@/lib/exercise-names'
import { EXERCISES } from '@/lib/exercises'
import { FOOD_PHOTOS, served } from '@/lib/foods'
import { blankFitnessDay, blankWeek } from '@/lib/factory'
import { platesFor } from '@/lib/gear'
import { moveFor } from '@/lib/moves'
import type { Member } from '@/lib/types'

/** File names in public/, without reading them. */
const inPublic = (found: Record<string, unknown>) => new Set(Object.keys(found).map((p) => p.split('/').pop()))
const clips = inPublic(import.meta.glob('/public/moves/*.mp4', { query: '?url' }))
const photosThere = inPublic(import.meta.glob('/public/food/*.webp', { query: '?url' }))

describe('food on the thali', () => {
  const photos = (...text: string[]) => served(...text).map((s) => s.photo)
  it.each([
    ['2 roti, dal, sabzi, curd', ['roti', 'dal', 'sabzi', 'curd']],
    ['Protein, egg, oats', ['shake', 'boiled', 'oats']],
    ['Whey protein shake + 3 egg omelette', ['shake', 'omelette']],
    ['Oats with milk and banana', ['oats', 'milk', 'banana']],
    ['Poha with peanuts, 2 eggs', ['poha', 'peanuts', 'boiled']],
    ['Fried eggs, 2 toast, black coffee', ['fried', 'toast', 'other']],
    ['Dal rice', ['dal', 'rice']],
    ['Rajma chawal, salad', ['beans', 'rice', 'salad']],
    ['Chicken biryani', ['biryani']],
    ['Paneer paratha, dahi', ['paratha', 'curd']],
    ['Protein bar', ['other']],
    ['Pineapple, 2 apples', ['fruit', 'apple']],
    ['2 रोटी, दाल, सब्ज़ी, दही', ['roti', 'dal', 'sabzi', 'curd']],
  ])('%s', (text, want) => expect(photos(text)).toEqual(want))
  it('drops nothing: a food with no photo is served by name', () => {
    expect(served('Something homemade, dal')).toEqual([
      { photo: 'other', name: 'Something homemade', drink: false },
      { photo: 'dal', name: 'dal', drink: false },
    ])
    expect(photos('')).toEqual([])
  })
  it('has every photo it can ask for', () => {
    for (const p of ['thali', ...FOOD_PHOTOS]) expect(photosThere.has(`${p}.webp`), p).toBe(true)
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

describe('the exercise shown', () => {
  it('has a moving picture for every exercise in the list', () => {
    for (const name of EXERCISES) expect(clips.has(`${moveFor(name)?.id}.mp4`), name).toBe(true)
  })
  it('has a file for every exercise it knows', () => {
    for (const line of EXERCISE_NAMES.split('\n')) {
      const name = line.split('|')[0]
      const id = moveFor(name)?.id
      expect(id && clips.has(`${id}.mp4`), name).toBe(true)
    }
  })
  it.each([
    ['Rack pull', 'barbell-rack-pull'],
    ['rackpull', 'barbell-rack-pull'],
    ['Push press', 'barbell-push-press'],
    ['Crunches', 'crunch'],
    ['Side plank', 'side-plank'],
    ['Standing db press', 'dumbbell-shoulder-press'],
    ['Seated cable fly', 'cable-standing-chest-fly'],
    ['Low to high cable fly', 'cable-low-to-high-fly'],
    ['Incline Bench Press (Dumbbell)', 'dumbbell-incline-bench-press'],
    ['Tricep push downs', 'cable-triceps-pushdown'],
    ['dumbell curl', 'dumbbell-curl'],
    ['Treadmill 20 min', 'treadmill-running'],
    ['डम्बल बेंच प्रेस', 'dumbbell-bench-press'],
    ['Recovery', 'childs-pose'],
  ])('%s', (name, id) => expect(moveFor(name)?.id).toBe(id))
  it('never guesses', () => {
    for (const name of ['My own thing', 'press', 'Chest', 'Cricket', 'Warm up', 'Toe touches', '']) expect(moveFor(name), name).toBeNull()
  })
  it('works out plates only for a standard bar', () => {
    expect(moveFor('Back squat')?.bar).toBe(true)
    for (const name of ['Smith machine squat', 'Dumbbell row', 'T-bar row', 'Leg press']) expect(moveFor(name)?.bar, name).toBe(false)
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
