import { addDays, dayIndexOf, dateOfDay, weekKeyOf } from './dates'
import { blankExercise, blankSet, newId } from './factory'
import { exerciseKey } from './fitness-test'
import type { DayIndex, Exercise, ExerciseKind, Member, SetEntry, WeekKey } from './types'
import { STARTER_SETS, SUPERSET_MAX } from './types'

/**
 * Edits to a day's strength session. Each takes the session list (an immer draft or a
 * plain array) and changes it in place. Supersets are exercises sharing a `group`: they
 * always sit together in the list and always have the same number of sets (rounds).
 */

export type SessionBlock =
  | { type: 'single'; number: number; exercise: Exercise }
  | { type: 'superset'; number: number; group: string; exercises: Exercise[] }

/** The session as the page shows it: single exercises and supersets, numbered in order. */
export function sessionBlocks(list: Exercise[]): SessionBlock[] {
  const blocks: SessionBlock[] = []
  for (const exercise of list) {
    const last = blocks[blocks.length - 1]
    if (exercise.group && last?.type === 'superset' && last.group === exercise.group) {
      last.exercises.push(exercise)
    } else if (exercise.group) {
      blocks.push({ type: 'superset', number: blocks.length + 1, group: exercise.group, exercises: [exercise] })
    } else {
      blocks.push({ type: 'single', number: blocks.length + 1, exercise })
    }
  }
  return blocks
}

const members = (list: Exercise[], group: string) => list.filter((x) => x.group === group)

export const roundsOf = (list: Exercise[], group: string) =>
  Math.max(0, ...members(list, group).map((x) => x.sets.length))

export function addExercise(list: Exercise[]) {
  const exercise = blankExercise()
  list.push(exercise)
  return exercise
}

/** Two linked exercises, ready to fill in. */
export function addSuperset(list: Exercise[]) {
  const group = newId()
  const added = [blankExercise({ group }), blankExercise({ group })]
  list.push(...added)
  return added
}

/** Adds an exercise to a superset, after its last member, with the same number of rounds. */
export function addToSuperset(list: Exercise[], group: string) {
  if (members(list, group).length >= SUPERSET_MAX) return null
  const exercise = blankExercise({ group, sets: roundsOf(list, group) || STARTER_SETS })
  const lastIndex = list.findLastIndex((x) => x.group === group)
  list.splice(lastIndex + 1, 0, exercise)
  return exercise
}

/** Removes an exercise. A superset left with one exercise turns back into a normal one. */
export function removeExercise(list: Exercise[], id: string) {
  const at = list.findIndex((x) => x.id === id)
  if (at < 0) return
  const [removed] = list.splice(at, 1)
  if (!removed.group) return
  const rest = members(list, removed.group)
  if (rest.length === 1) delete rest[0].group
}

export function removeSuperset(list: Exercise[], group: string) {
  for (let i = list.length - 1; i >= 0; i--) if (list[i].group === group) list.splice(i, 1)
}

export function setKind(list: Exercise[], id: string, kind: ExerciseKind) {
  const exercise = list.find((x) => x.id === id)
  if (!exercise) return
  if (kind === 'cardio') exercise.kind = 'cardio'
  else delete exercise.kind
}

export function addSet(list: Exercise[], id: string) {
  list.find((x) => x.id === id)?.sets.push(blankSet())
}

/** Keeps at least one set, so an exercise never ends up with nowhere to type. */
export function removeSet(list: Exercise[], id: string, index: number) {
  const exercise = list.find((x) => x.id === id)
  if (exercise && exercise.sets.length > 1) exercise.sets.splice(index, 1)
}

/** One more round: a new set on every exercise of the superset. */
export function addRound(list: Exercise[], group: string) {
  const rounds = roundsOf(list, group)
  for (const exercise of members(list, group)) {
    while (exercise.sets.length < rounds + 1) exercise.sets.push(blankSet())
  }
}

export function removeRound(list: Exercise[], group: string, index: number) {
  if (roundsOf(list, group) <= 1) return
  for (const exercise of members(list, group)) {
    if (index < exercise.sets.length) exercise.sets.splice(index, 1)
  }
}

const filled = (set: SetEntry) => Boolean(set.w.trim() || set.r.trim() || set.d?.trim() || set.t?.trim())

/** How far back to look for the last time an exercise was done. */
const LOOKBACK_DAYS = 120

/**
 * The most recent earlier session that had this exercise with numbers in it, matched by
 * name (case and spacing ignored). Shown as "last time" and used to pre-fill a set.
 */
export function previousPerformance(member: Member, week: WeekKey, day: DayIndex, name: string) {
  const key = exerciseKey(name)
  if (!key) return null
  const start = dateOfDay(week, day)
  for (let i = 1; i <= LOOKBACK_DAYS; i++) {
    const date = addDays(start, -i)
    const found = member.weeks[weekKeyOf(date)]?.fitness[dayIndexOf(date)]?.strength.find(
      (x) => exerciseKey(x.name) === key && x.sets.some(filled),
    )
    if (found) return { date, sets: found.sets.filter(filled), kind: found.kind ?? 'strength' }
  }
  return null
}

/**
 * Ticks a set off, or un-ticks it. An empty set ticked straight away takes last time's
 * numbers, so repeating a session is one tap per set.
 */
export function toggleSetDone(list: Exercise[], id: string, index: number, previous?: SetEntry) {
  const set = list.find((x) => x.id === id)?.sets[index]
  if (!set) return false
  if (!set.done && !filled(set) && previous) {
    set.w = previous.w
    set.r = previous.r
    if (previous.d) set.d = previous.d
    if (previous.t) set.t = previous.t
  }
  set.done = !set.done
  return set.done
}

export const isFilled = filled

/** One label per set for the "last time" line: 60×10, or 0.4 km · 2 min for cardio. */
export function setLabel(set: SetEntry, kind: ExerciseKind) {
  if (kind === 'cardio') return [set.d && `${set.d} km`, set.t && `${set.t} min`].filter(Boolean).join(' · ')
  return set.w && set.r ? `${set.w}×${set.r}` : set.w ? `${set.w} kg` : `${set.r} reps`
}
