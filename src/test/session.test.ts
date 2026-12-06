import { describe, expect, it } from 'vitest'
import { blankExercise } from '@/lib/factory'
import { dayCardioMinutes, dayDistance, daySupersets } from '@/lib/metrics'
import {
  addExercise,
  addRound,
  addSet,
  addSuperset,
  addToSuperset,
  removeExercise,
  removeRound,
  removeSet,
  roundsOf,
  sessionBlocks,
  setKind,
} from '@/lib/session'
import type { Exercise, FitnessDay } from '@/lib/types'
import { STARTER_SETS, SUPERSET_MAX } from '@/lib/types'

describe('strength session', () => {
  it('starts exercises with three sets and grows without a limit', () => {
    const list: Exercise[] = []
    const ex = addExercise(list)
    expect(ex.sets).toHaveLength(STARTER_SETS)
    for (let i = 0; i < 9; i++) addSet(list, ex.id)
    expect(list[0].sets).toHaveLength(12)
  })

  it('never removes the last set', () => {
    const list = [blankExercise({ sets: 1 })]
    removeSet(list, list[0].id, 0)
    expect(list[0].sets).toHaveLength(1)
  })

  it('links a superset and keeps it together in the list', () => {
    const list: Exercise[] = []
    addExercise(list)
    const [a] = addSuperset(list)
    addExercise(list)
    addToSuperset(list, a.group!)
    expect(list.map((x) => Boolean(x.group))).toEqual([false, true, true, true, false])
    const blocks = sessionBlocks(list)
    expect(blocks.map((b) => b.type)).toEqual(['single', 'superset', 'single'])
    expect(blocks[1].type === 'superset' && blocks[1].exercises).toHaveLength(3)
    expect(blocks.map((b) => b.number)).toEqual([1, 2, 3])
  })

  it('caps a superset at the maximum size', () => {
    const list: Exercise[] = []
    const [a] = addSuperset(list)
    while (addToSuperset(list, a.group!));
    expect(list).toHaveLength(SUPERSET_MAX)
  })

  it('adds and removes rounds on every linked exercise at once', () => {
    const list: Exercise[] = []
    const [a, b] = addSuperset(list)
    addRound(list, a.group!)
    expect(list.map((x) => x.sets.length)).toEqual([STARTER_SETS + 1, STARTER_SETS + 1])
    list[1].sets[0].r = 'keep'
    list[1].sets[1].r = 'drop'
    removeRound(list, a.group!, 1)
    expect(roundsOf(list, a.group!)).toBe(STARTER_SETS)
    expect(list.find((x) => x.id === b.id)!.sets[0].r).toBe('keep')
    expect(list.some((x) => x.sets.some((s) => s.r === 'drop'))).toBe(false)
  })

  it('a new superset member gets the same number of rounds', () => {
    const list: Exercise[] = []
    const [a] = addSuperset(list)
    addRound(list, a.group!)
    addRound(list, a.group!)
    expect(addToSuperset(list, a.group!)!.sets).toHaveLength(STARTER_SETS + 2)
  })

  it('turns a superset of one back into a normal exercise', () => {
    const list: Exercise[] = []
    const [a, b] = addSuperset(list)
    removeExercise(list, a.id)
    expect(list).toHaveLength(1)
    expect(list[0].id).toBe(b.id)
    expect(list[0].group).toBeUndefined()
  })

  it('counts cardio done inside the strength session', () => {
    const list: Exercise[] = []
    const [, run] = addSuperset(list)
    setKind(list, run.id, 'cardio')
    list[1].sets[0] = { w: '', r: '', d: '0.5', t: '3' }
    list[1].sets[1] = { w: '', r: '', d: '0.5', t: '3.5' }
    const day: FitnessDay = {
      type: '',
      burn: '',
      steps: '',
      notes: '',
      strength: list,
      cardio: [{ id: 'c', activity: 'Walk', duration: '20', distance: '2', calories: '', hr: '' }],
    }
    expect(dayCardioMinutes(day)).toBe(26.5)
    expect(dayDistance(day)).toBe(3)
    expect(daySupersets(day)).toBe(1)
  })
})

describe('logging from last time', () => {
  it('finds the last session with the same exercise, ignoring case', async () => {
    const { blankMember, blankWeek, blankFitnessDay } = await import('@/lib/factory')
    const { previousPerformance, toggleSetDone } = await import('@/lib/session')
    const member = blankMember('T')
    member.weeks['2026-11-23'] = blankWeek()
    member.weeks['2026-11-23'].fitness[3] = {
      ...blankFitnessDay(),
      strength: [{ id: 'a', name: 'Bench Press', sets: [{ w: '60', r: '10' }, { w: '', r: '' }] }],
    }
    const prev = previousPerformance(member, '2026-11-30', 1, '  bench press ')
    expect(prev?.sets).toEqual([{ w: '60', r: '10' }])

    const today: Exercise[] = [{ id: 'b', name: 'Bench press', sets: [{ w: '', r: '' }] }]
    expect(toggleSetDone(today, 'b', 0, prev!.sets[0])).toBe(true)
    expect(today[0].sets[0]).toMatchObject({ w: '60', r: '10', done: true })
    expect(toggleSetDone(today, 'b', 0)).toBe(false)
    expect(today[0].sets[0].w).toBe('60')
  })
})
